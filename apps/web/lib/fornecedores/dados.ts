// Fornecedores (de aparelhos e de contas) e a pessoa da conta, na transação do comEmpresa.
import { ErroDominio, type TipoLancamento } from '@gestorcell/core';
import type { Transacao } from '../db/acesso.ts';
import type { ItemLista } from '../listas/dados.ts';
import { limparNome, rotularPessoas, type OpcaoPessoa } from './regras.ts';

/** 'aparelhos' é a lista da entrada; 'contas', a das contas a pagar. Um cadastro pode estar nas duas. */
export const LISTAS_FORNECEDOR = ['aparelhos', 'contas'] as const;
export type ListaFornecedor = (typeof LISTAS_FORNECEDOR)[number];

export const ROTULO_FORNECEDOR: Readonly<Record<ListaFornecedor, { titulo: string; ajuda: string }>> = {
  aparelhos: { titulo: 'Fornecedores de aparelhos', ajuda: 'Aparecem na entrada de aparelhos.' },
  contas: { titulo: 'Fornecedores de contas', ajuda: 'Aparecem nas contas a pagar: energia, aluguel, internet.' },
};

export const ehListaFornecedor = (v: unknown): v is ListaFornecedor => (LISTAS_FORNECEDOR as readonly unknown[]).includes(v);

const UUID = /^[0-9a-f-]{36}$/i;
export interface PessoaInformada { id: string; nome: string }
export type OpcoesPessoa = Record<TipoLancamento, OpcaoPessoa[]>;

export async function lerFornecedores(tx: Transacao): Promise<Record<ListaFornecedor, ItemLista[]>> {
  const aparelhos = await tx<ItemLista[]>`
    select id, nome, fornecedor_ativo as ativo from pessoa where eh_fornecedor order by lower(nome), id`;
  const contas = await tx<ItemLista[]>`
    select id, nome, fornecedor_conta_ativo as ativo from pessoa where eh_fornecedor_conta order by lower(nome), id`;
  return { aparelhos: [...aparelhos], contas: [...contas] };
}

/**
 * Mesmo nome já cadastrado como fornecedor (de qualquer lista): reaproveita em
 * vez de duplicar, põe na lista pedida e reativa. Senão, cria.
 */
export async function acharOuCriarFornecedor(tx: Transacao, lista: ListaFornecedor, nome: string, empresaId: string): Promise<string> {
  const n = limparNome(nome);
  if (n.length < 2 || n.length > 160) throw new ErroDominio('FORNECEDOR_NOME', 'Digite o nome do fornecedor (2 a 160 letras).');
  const aparelhos = lista === 'aparelhos';
  const [existente] = await tx<{ id: string }[]>`
    select id from pessoa where (eh_fornecedor or eh_fornecedor_conta) and lower(nome) = lower(${n})
     order by case when ${aparelhos} then eh_fornecedor else eh_fornecedor_conta end desc, criado_em limit 1`;
  if (existente) {
    if (aparelhos) await tx`update pessoa set eh_fornecedor = true, fornecedor_ativo = true where id = ${existente.id}`;
    else await tx`update pessoa set eh_fornecedor_conta = true, fornecedor_conta_ativo = true where id = ${existente.id}`;
    return existente.id;
  }
  const [criado] = await tx<{ id: string }[]>`
    insert into pessoa (empresa_id, nome, eh_fornecedor, eh_fornecedor_conta) values (${empresaId}, ${n}, ${aparelhos}, ${!aparelhos}) returning id`;
  return criado!.id;
}

export async function definirAtivoFornecedor(tx: Transacao, lista: ListaFornecedor, id: string, ativo: boolean): Promise<void> {
  const mudou = !UUID.test(id) ? null
    : lista === 'aparelhos'
      ? await tx`update pessoa set fornecedor_ativo = ${ativo} where id = ${id} and eh_fornecedor returning id`
      : await tx`update pessoa set fornecedor_conta_ativo = ${ativo} where id = ${id} and eh_fornecedor_conta returning id`;
  if (!mudou?.length) throw new ErroDominio('FORNECEDOR_NAO_ENCONTRADO', 'Fornecedor não encontrado. Atualize a página.');
}

/** O que a tela "Nova conta" sugere: fornecedores de contas (a pagar) e clientes (a receber). */
export async function opcoesDePessoa(tx: Transacao): Promise<OpcoesPessoa> {
  const fornecedores = await tx<{ id: string; nome: string; whatsapp: string | null }[]>`
    select id, nome, null as whatsapp from pessoa where eh_fornecedor_conta and fornecedor_conta_ativo order by lower(nome), id`;
  // Um corte antes de rotular pode fazer um homônimo parecer único.
  const clientes = await tx<{ id: string; nome: string; whatsapp: string | null }[]>`
    select id, nome, right(whatsapp, 4) as whatsapp from pessoa where eh_cliente order by lower(nome), id`;
  return { pagar: rotularPessoas([...fornecedores]), receber: rotularPessoas([...clientes]) };
}

/**
 * De quem é a conta: a escolhida na lista ou o nome digitado (que, sendo novo,
 * entra no cadastro). Sem nome, a conta fica sem pessoa.
 */
export async function pessoaDaConta(tx: Transacao, tipo: TipoLancamento, p: PessoaInformada | null, empresaId: string): Promise<string | null> {
  const nome = limparNome(p?.nome ?? '');
  if (!nome) return null;
  const pagar = tipo === 'pagar';
  if (p && UUID.test(p.id)) {
    const [escolhida] = pagar
      ? await tx<{ id: string }[]>`select id from pessoa where id = ${p.id} and eh_fornecedor_conta`
      : await tx<{ id: string }[]>`select id from pessoa where id = ${p.id} and eh_cliente`;
    if (escolhida) return escolhida.id;
  }
  if (pagar) return acharOuCriarFornecedor(tx, 'contas', nome, empresaId);
  if (nome.length < 2 || nome.length > 160) throw new ErroDominio('CLIENTE_NOME', 'Digite o nome do cliente (2 a 160 letras).');
  const iguais = await tx<{ id: string }[]>`select id from pessoa where eh_cliente and lower(nome) = lower(${nome}) limit 2`;
  if (iguais.length > 1) throw new ErroDominio('CLIENTE_REPETIDO', `Há mais de um cliente chamado "${nome}". Escolha um na lista.`);
  if (iguais[0]) return iguais[0].id;
  const [criado] = await tx<{ id: string }[]>`
    insert into pessoa (empresa_id, nome, eh_cliente) values (${empresaId}, ${nome}, true) returning id`;
  return criado!.id;
}
