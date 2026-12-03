// Perfis de acesso: criar e mudar permissões, na transação do comEmpresa.
import { ErroDominio, PERMISSOES, type Permissao } from '@gestorcell/core';
import type { Transacao } from '../db/acesso.ts';
import { motivoParaNaoEditarPerfil, permissoesAcimaDe, type DadosPerfil } from './regras.ts';

export interface Eu { empresaId: string; usuarioId: string; permissoes: readonly string[] }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function meuPerfil(tx: Transacao, eu: Eu): Promise<string> {
  const [u] = await tx<{ perfilId: string }[]>`select perfil_id as "perfilId" from usuario where id = ${eu.usuarioId}`;
  return u?.perfilId ?? '';
}

function conferirAcima(eu: Eu, d: DadosPerfil) {
  const acima = permissoesAcimaDe(eu.permissoes, d.permissoes);
  if (acima.length) {
    const nomes = acima.map((p) => PERMISSOES[p as Permissao] ?? p).join(', ');
    throw new ErroDominio('PERFIL_ACIMA', `Você não pode dar o que não tem: ${nomes}.`);
  }
}

async function conferirNome(tx: Transacao, nome: string, outroQue?: string) {
  const [rep] = await tx<{ id: string }[]>`select id from perfil where lower(nome) = lower(${nome}) and id is distinct from ${outroQue ?? null}::uuid`;
  if (rep) throw new ErroDominio('PERFIL_REPETIDO', `Já existe um perfil "${nome}". Use outro nome.`);
}

async function auditar(tx: Transacao, eu: Eu, acao: string, id: string, dados: Record<string, unknown>) {
  await tx`insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
           values (${eu.empresaId}, ${eu.usuarioId}, ${acao}, 'perfil', ${id}, ${tx.json(dados as never)})`;
}

export async function criarPerfil(tx: Transacao, d: DadosPerfil, eu: Eu): Promise<string> {
  conferirAcima(eu, d);
  await conferirNome(tx, d.nome);
  const [p] = await tx<{ id: string }[]>`
    insert into perfil (empresa_id, nome, permissoes) values (${eu.empresaId}, ${d.nome}, ${d.permissoes}::text[]) returning id`;
  if (!p) throw new ErroDominio('PERFIL_NAO_CRIADO', 'Não foi possível criar o perfil. Tente de novo.');
  await auditar(tx, eu, 'criar', p.id, { nome: d.nome, permissoes: d.permissoes });
  return p.id;
}

export async function editarPerfil(tx: Transacao, id: string, d: DadosPerfil, eu: Eu): Promise<void> {
  if (!UUID.test(id)) throw new ErroDominio('PERFIL_NAO_ENCONTRADO', 'Perfil não encontrado.');
  const [atual] = await tx<{ id: string; nome: string; permissoes: string[] }[]>`select id, nome, permissoes from perfil where id = ${id} for update`;
  if (!atual) throw new ErroDominio('PERFIL_NAO_ENCONTRADO', 'Perfil não encontrado.');
  const motivo = motivoParaNaoEditarPerfil({ permissoes: eu.permissoes, perfilId: await meuPerfil(tx, eu) }, atual);
  if (motivo) throw new ErroDominio('SEM_PERMISSAO', motivo);
  conferirAcima(eu, d);
  await conferirNome(tx, d.nome, id);
  await tx`update perfil set nome = ${d.nome}, permissoes = ${d.permissoes}::text[] where id = ${id}`;
  await auditar(tx, eu, 'editar', id, { antes: { nome: atual.nome, permissoes: atual.permissoes }, depois: { nome: d.nome, permissoes: d.permissoes } });
}

/** Perfil que eu uso (para a tela saber qual não pode ser editado). */
export async function perfilQueUso(tx: Transacao, eu: Eu): Promise<string> {
  return meuPerfil(tx, eu);
}
