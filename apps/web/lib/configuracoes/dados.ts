// Leitura e gravação das Configurações, na transação do comEmpresa.
import type { Transacao } from '../db/acesso.ts';
import type { ChaveNumeracao, DadosLoja } from './regras.ts';

export interface Configuracoes {
  empresa: DadosLoja;
  numeracao: Record<ChaveNumeracao, number>;
  perfis: { id: string; nome: string; permissoes: string[]; usuarios: number }[];
}

export interface Quem { empresaId: string; usuarioId: string }

export async function lerConfiguracoes(tx: Transacao): Promise<Configuracoes> {
  const [empresa] = await tx<DadosLoja[]>`select nome, cnpj from empresa`;
  const contadores = await tx<{ chave: ChaveNumeracao; proximo: number }[]>`select chave, proximo from contador`;
  const perfis = await tx<Configuracoes['perfis']>`
    select p.id, p.nome, p.permissoes, (select count(*)::int from usuario u where u.perfil_id = p.id and u.ativo) as usuarios
      from perfil p order by cardinality(p.permissoes) desc, p.nome`;
  const numeracao: Record<ChaveNumeracao, number> = { venda: 1, os: 1, entrada: 1 };
  for (const c of contadores) numeracao[c.chave] = c.proximo;
  return { empresa: empresa ?? { nome: '', cnpj: null }, numeracao, perfis: [...perfis] };
}

export async function salvarDadosLoja(tx: Transacao, d: DadosLoja, q: Quem): Promise<void> {
  const [antes] = await tx<DadosLoja[]>`select nome, cnpj from empresa for update`;
  await tx`update empresa set nome = ${d.nome}, cnpj = ${d.cnpj} where id = ${q.empresaId}`;
  await tx`insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
           values (${q.empresaId}, ${q.usuarioId}, 'alterar', 'empresa', ${q.empresaId},
                   ${tx.json({ antes: antes ?? null, depois: d } as never)})`;
}

export async function definirNumeracao(tx: Transacao, chave: ChaveNumeracao, inicio: number, q: Quem): Promise<void> {
  await tx`select definir_numeracao(${chave}, ${inicio})`;
  await tx`insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
           values (${q.empresaId}, ${q.usuarioId}, 'definir_numeracao', 'contador', ${chave}, ${tx.json({ inicio } as never)})`;
}
