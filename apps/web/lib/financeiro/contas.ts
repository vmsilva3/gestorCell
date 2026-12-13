// Contas onde o dinheiro fica (caixa, bancos, maquininha), na transação do comEmpresa.
import { ErroDominio, type Centavos } from '@gestorcell/core';
import type { Transacao } from '../db/acesso.ts';

const UUID = /^[0-9a-f-]{36}$/i;

export type TipoConta = 'caixa' | 'banco' | 'maquininha';
export const ROTULO_TIPO_CONTA: Readonly<Record<TipoConta, string>> = { caixa: 'Caixa / cofre', banco: 'Banco', maquininha: 'Conta da maquininha' };

export interface ContaFinanceira { id: string; nome: string; tipo: TipoConta; ativa: boolean; saldo: Centavos; padraoDinheiro: boolean; padraoPix: boolean }

export async function listarContasFinanceiras(tx: Transacao, soAtivas = false): Promise<ContaFinanceira[]> {
  const linhas = await tx<ContaFinanceira[]>`
    select c.id, c.nome, c.tipo, c.ativa,
           coalesce((select sum(m.valor) from conta_movimento m where m.empresa_id = c.empresa_id and m.conta_id = c.id), 0)::bigint::int as saldo,
           (e.conta_dinheiro_id = c.id) as "padraoDinheiro", (e.conta_pix_id = c.id) as "padraoPix"
      from conta_financeira c join empresa e on e.id = c.empresa_id
     where ${!soAtivas} or c.ativa
     order by c.ativa desc, c.criado_em`;
  return [...linhas];
}

export async function contaPadraoDaBaixa(tx: Transacao): Promise<string | null> {
  const [e] = await tx<{ id: string | null }[]>`select conta_pix_id as id from empresa`;
  return e?.id ?? null;
}

export interface MovimentoConta { data: string; descricao: string; valor: Centavos; origem: string; quem: string | null }

export async function extratoDaConta(tx: Transacao, id: string): Promise<{ conta: ContaFinanceira; movimentos: MovimentoConta[] } | null> {
  if (!UUID.test(id)) return null;
  const conta = (await listarContasFinanceiras(tx)).find((c) => c.id === id);
  if (!conta) return null;
  const movimentos = await tx<MovimentoConta[]>`
    select to_char(m.data, 'DD/MM/YYYY') as data, m.descricao, m.valor::int as valor, m.origem, u.nome as quem
      from conta_movimento m left join usuario u on u.empresa_id = m.empresa_id and u.id = m.usuario_id
     where m.conta_id = ${id} order by m.data desc, m.id desc limit 300`;
  return { conta, movimentos: [...movimentos] };
}

export async function criarContaFinanceira(tx: Transacao, nome: string, tipo: TipoConta, saldo: Centavos): Promise<void> {
  const n = nome.replace(/\s+/g, ' ').trim();
  if (n.length < 2 || n.length > 60) throw new ErroDominio('CONTA_NOME', 'Dê um nome à conta (2 a 60 letras).');
  await tx`select criar_conta_financeira(${n}, ${tipo}, ${saldo})`;
}

export async function transferir(tx: Transacao, de: string, para: string, valor: Centavos, data: string, descricao: string): Promise<void> {
  if (!UUID.test(de) || !UUID.test(para)) throw new ErroDominio('CONTA_NAO_ENCONTRADA', 'Escolha as duas contas.');
  await tx`select transferir_entre_contas(${de}, ${para}, ${valor}, ${data}::date, ${descricao || null})`;
}

export async function definirContasPadrao(tx: Transacao, dinheiro: string, pix: string): Promise<void> {
  if (!UUID.test(dinheiro) || !UUID.test(pix)) throw new ErroDominio('CONTA_NAO_ENCONTRADA', 'Escolha as contas do dinheiro e do Pix.');
  const ativas = await tx<{ id: string }[]>`select id from conta_financeira where ativa and id = any(${[dinheiro, pix]}::uuid[])`;
  if (new Set(ativas.map((a) => a.id)).size !== new Set([dinheiro, pix]).size) throw new ErroDominio('CONTA_NAO_ENCONTRADA', 'Escolha contas ativas.');
  await tx`update empresa set conta_dinheiro_id = ${dinheiro}, conta_pix_id = ${pix}`;
}

export async function mudarAtivaConta(tx: Transacao, id: string, ativa: boolean): Promise<void> {
  if (!UUID.test(id)) throw new ErroDominio('CONTA_NAO_ENCONTRADA', 'Conta não encontrada.');
  if (!ativa) {
    const [e] = await tx<{ usada: boolean }[]>`select (conta_dinheiro_id = ${id} or conta_pix_id = ${id}) as usada from empresa`;
    if (e?.usada) throw new ErroDominio('CONTA_PADRAO', 'Esta conta recebe o dinheiro ou o Pix do caixa. Troque a conta padrão antes de desativar.');
  }
  await tx`update conta_financeira set ativa = ${ativa} where id = ${id}`;
}

export async function ajustarSaldo(tx: Transacao, conta: string, valor: Centavos, data: string, motivo: string): Promise<void> {
  if (!UUID.test(conta)) throw new ErroDominio('CONTA_NAO_ENCONTRADA', 'Escolha a conta.');
  await tx`select ajustar_saldo_conta(${conta}, ${valor}, ${data}::date, ${motivo})`;
}
