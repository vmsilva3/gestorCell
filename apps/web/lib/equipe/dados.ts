// Equipe: leitura e ações na transação do comEmpresa. O envio do convite e o
// bloqueio do login ficam atrás de um Convidador (Supabase Auth em produção,
// um falso nos testes), para o banco e o Auth andarem juntos.
import { ErroDominio, type BaseComissao } from '@gestorcell/core';
import type { Transacao } from '../db/acesso.ts';
import { motivoParaNaoGerenciar, podeAtribuirPerfil, type DadosConvite, type Eu } from './regras.ts';

export interface SituacaoAuth { confirmadoEm: string | null; ultimoAcesso: string | null }

export interface Convidador {
  /** Cria o login e manda o e-mail de convite. Devolve o id do login. */
  convidar(email: string, nome: string, voltarPara: string): Promise<{ authId: string }>;
  /** Manda de novo o convite; se já foi aceito, manda o link de criar senha. */
  reenviar(email: string, voltarPara: string): Promise<void>;
  /** Apaga um login recém-criado (desfaz o convite se o banco falhar). */
  remover(authId: string): Promise<void>;
  bloquear(authId: string, bloqueado: boolean): Promise<void>;
  situacoes(authIds: readonly string[]): Promise<Map<string, SituacaoAuth>>;
}

export interface Membro {
  id: string;
  nome: string;
  email: string;
  ativo: boolean;
  authId: string | null;
  perfilId: string;
  perfilNome: string;
  permissoesDoPerfil: string[];
  comissaoVendaBps: number;
  comissaoServicoBps: number;
}

export interface Perfil { id: string; nome: string; permissoes: string[] }

export interface QuemSou extends Eu { empresaId: string }

export async function listarEquipe(tx: Transacao): Promise<{ membros: Membro[]; perfis: Perfil[]; comissaoBase: BaseComissao }> {
  const membros = await tx<Membro[]>`
    select u.id, u.nome, u.email, u.ativo, u.auth_id as "authId", p.id as "perfilId", p.nome as "perfilNome",
           p.permissoes as "permissoesDoPerfil",
           u.comissao_venda_bps as "comissaoVendaBps", u.comissao_servico_bps as "comissaoServicoBps"
      from usuario u join perfil p on p.empresa_id = u.empresa_id and p.id = u.perfil_id
     order by u.ativo desc, lower(u.nome)`;
  const perfis = await tx<Perfil[]>`select id, nome, permissoes from perfil order by cardinality(permissoes) desc, nome`;
  const [e] = await tx<{ base: BaseComissao }[]>`select comissao_base as base from empresa`;
  return { membros: [...membros], perfis: [...perfis], comissaoBase: e?.base ?? 'lucro' };
}

async function perfilPermitido(tx: Transacao, perfilId: string, eu: QuemSou): Promise<Perfil> {
  const [p] = await tx<Perfil[]>`select id, nome, permissoes from perfil where id = ${perfilId}`;
  if (!p) throw new ErroDominio('PERFIL_NAO_ENCONTRADO', 'Escolha um perfil da lista.');
  if (!podeAtribuirPerfil(eu.permissoes, p.permissoes)) {
    throw new ErroDominio('PERFIL_ACIMA', `Você não pode dar o perfil ${p.nome}: ele tem permissões que você não tem.`);
  }
  return p;
}

async function membroGerenciavel(tx: Transacao, id: string, eu: QuemSou): Promise<Membro> {
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!UUID.test(id)) throw new ErroDominio('USUARIO_NAO_ENCONTRADO', 'Pessoa não encontrada.');
  const [m] = await tx<Membro[]>`
    select u.id, u.nome, u.email, u.ativo, u.auth_id as "authId", p.id as "perfilId", p.nome as "perfilNome",
           p.permissoes as "permissoesDoPerfil",
           u.comissao_venda_bps as "comissaoVendaBps", u.comissao_servico_bps as "comissaoServicoBps"
      from usuario u join perfil p on p.empresa_id = u.empresa_id and p.id = u.perfil_id
     where u.id = ${id} for update of u`;
  if (!m) throw new ErroDominio('USUARIO_NAO_ENCONTRADO', 'Pessoa não encontrada.');
  const motivo = motivoParaNaoGerenciar(eu, { usuarioId: m.id, permissoesDoPerfil: m.permissoesDoPerfil });
  if (motivo) throw new ErroDominio('SEM_PERMISSAO', motivo);
  return m;
}

async function auditar(tx: Transacao, eu: QuemSou, acao: string, id: string, dados: Record<string, unknown>) {
  await tx`insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
           values (${eu.empresaId}, ${eu.usuarioId}, ${acao}, 'usuario', ${id}, ${tx.json(dados as never)})`;
}

/**
 * Convida: grava a pessoa, cria o login com convite e liga os dois. Se o
 * convite falhar, a transação desfaz a gravação; se o banco falhar depois
 * do convite, o login criado é apagado.
 */
export async function convidar(tx: Transacao, d: DadosConvite, eu: QuemSou, c: Convidador, voltarPara: string): Promise<string> {
  const perfil = await perfilPermitido(tx, d.perfilId, eu);
  const email = d.email.trim().toLowerCase();
  const [repetido] = await tx<{ id: string }[]>`select id from usuario where lower(email) = ${email}`;
  if (repetido) throw new ErroDominio('EMAIL_NA_EQUIPE', 'Esta pessoa já está na equipe.');
  const [novo] = await tx<{ id: string }[]>`
    insert into usuario (empresa_id, perfil_id, nome, email) values (${eu.empresaId}, ${perfil.id}, ${d.nome}, ${email}) returning id`;
  if (!novo) throw new Error('usuário não foi gravado');
  const { authId } = await c.convidar(email, d.nome, voltarPara);
  try {
    await tx`update usuario set auth_id = ${authId} where id = ${novo.id}`;
    await auditar(tx, eu, 'convidar', novo.id, { email, perfil: perfil.nome });
  } catch (e) {
    await c.remover(authId).catch(() => {});
    throw e;
  }
  return novo.id;
}

export async function reenviarConvite(tx: Transacao, id: string, eu: QuemSou, c: Convidador, voltarPara: string): Promise<void> {
  const m = await membroGerenciavel(tx, id, eu);
  if (!m.ativo) throw new ErroDominio('USUARIO_DESATIVADO', 'Reative a pessoa antes de reenviar o convite.');
  await c.reenviar(m.email, voltarPara);
  await auditar(tx, eu, 'reenviar_convite', m.id, { email: m.email });
}

export async function mudarPerfil(tx: Transacao, id: string, perfilId: string, eu: QuemSou): Promise<void> {
  const m = await membroGerenciavel(tx, id, eu);
  const perfil = await perfilPermitido(tx, perfilId, eu);
  if (m.perfilId === perfil.id) return;
  await tx`update usuario set perfil_id = ${perfil.id} where id = ${m.id}`;
  await auditar(tx, eu, 'mudar_perfil', m.id, { de: m.perfilNome, para: perfil.nome });
}

/** Desativar tira o acesso no banco e bloqueia o login; reativar desfaz os dois. */
export async function definirAtivo(tx: Transacao, id: string, ativo: boolean, eu: QuemSou, c: Convidador): Promise<void> {
  const m = await membroGerenciavel(tx, id, eu);
  if (m.ativo === ativo) return;
  await tx`update usuario set ativo = ${ativo} where id = ${m.id}`;
  await auditar(tx, eu, ativo ? 'reativar' : 'desativar', m.id, { email: m.email });
  if (m.authId) await c.bloquear(m.authId, !ativo);
}

/** Percentual de comissão de alguém da equipe (nunca o próprio: ver motivoParaNaoGerenciar). */
export async function definirComissao(tx: Transacao, id: string, vendaBps: number, servicoBps: number, eu: QuemSou): Promise<void> {
  const m = await membroGerenciavel(tx, id, eu);
  if (m.comissaoVendaBps === vendaBps && m.comissaoServicoBps === servicoBps) return;
  await tx`update usuario set comissao_venda_bps = ${vendaBps}, comissao_servico_bps = ${servicoBps} where id = ${m.id}`;
  await auditar(tx, eu, 'mudar_comissao', m.id, {
    de: { venda: m.comissaoVendaBps, servico: m.comissaoServicoBps }, para: { venda: vendaBps, servico: servicoBps },
  });
}

/** Comissão da venda sobre o total ou sobre o lucro, para a loja toda. Vale para as próximas vendas. */
export async function definirBaseComissao(tx: Transacao, base: BaseComissao, eu: QuemSou): Promise<void> {
  if (base !== 'total' && base !== 'lucro') throw new ErroDominio('BASE_COMISSAO', 'Escolha se a comissão é sobre o total ou sobre o lucro.');
  await tx`update empresa set comissao_base = ${base} where id = ${eu.empresaId}`;
  await tx`insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
           values (${eu.empresaId}, ${eu.usuarioId}, 'mudar_base_comissao', 'empresa', ${eu.empresaId}, ${tx.json({ base } as never)})`;
}
