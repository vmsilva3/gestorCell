// Dados de exemplo: a loja nova vem com aparelhos, acessórios, clientes e um
// fornecedor fictícios (exemplo = true) para ver o sistema funcionando.
// Apagar é uma função do banco (apagar_dados_exemplo, migrações 0016, 0019 e 0052).
import { digitoLuhn, ErroDominio } from '@gestorcell/core';
import type { Transacao } from '../db/acesso.ts';
import { lojaPrincipal, movimentar, type Quem } from '../produtos/dados.ts';

/** IMEI de teste: prefixo 00 não existe em aparelho de verdade, então nunca colide com o estoque real. */
export function imeiDeExemplo(n: number): string {
  const catorze = `001000${String(n).padStart(8, '0')}`;
  return catorze + digitoLuhn(catorze);
}

export const APARELHOS_EXEMPLO = [
  { modelo: 'iphone-13-128-estelar', condicao: 'seminovo', bateria: 88, custo: 210000, preco: 279900, status: 'disponivel' },
  { modelo: 'iphone-14-128-meia-noite', condicao: 'seminovo', bateria: 91, custo: 290000, preco: 369900, status: 'disponivel' },
  { modelo: 'iphone-15-pro-256-titanio-natural', condicao: 'lacrado', bateria: 100, custo: 640000, preco: 749900, status: 'disponivel' },
  { modelo: 'iphone-12-64-branco', condicao: 'usado', bateria: 79, custo: 120000, preco: 169900, status: 'em_revisao' },
] as const;

export const PRODUTOS_EXEMPLO = [
  { nome: 'Capinha iPhone 13 (exemplo)', categoria: 'acessorio', preco: 4990, minimo: 5, quantidade: 12, custo: 1000 },
  { nome: 'Película de vidro 3D (exemplo)', categoria: 'acessorio', preco: 2990, minimo: 10, quantidade: 4, custo: 250 },
  { nome: 'Carregador 20W USB-C (exemplo)', categoria: 'acessorio', preco: 8990, minimo: 3, quantidade: 6, custo: 3500 },
  { nome: 'Tela iPhone 11 (exemplo)', categoria: 'peca', preco: null, minimo: 1, quantidade: 2, custo: 18000 },
] as const;

/**
 * Clientes fictícios: sem WhatsApp, para nenhum botão de mensagem cair numa
 * pessoa de verdade; o nome diz que é exemplo, como nos produtos.
 */
export const CLIENTES_EXEMPLO = [
  { nome: 'Ana Ribeiro (exemplo)', origem: 'Instagram', aniversarioDaqui: 3 },
  { nome: 'Bruno Carvalho (exemplo)', origem: 'Indicação', aniversarioDaqui: null },
  { nome: 'Carla Mendes (exemplo)', origem: 'Google', aniversarioDaqui: null },
  { nome: 'Diego Almeida (exemplo)', origem: 'Passou na loja', aniversarioDaqui: null },
  { nome: 'Elisa Rocha (exemplo)', origem: 'WhatsApp', aniversarioDaqui: null },
] as const;

export interface SituacaoExemplos {
  aparelhos: number; produtos: number; clientes: number;
  /** Vendas concluídas com item de exemplo: continuam depois de apagar (só saem cancelando). */
  vendasDeTeste: number;
}

export async function contarExemplos(tx: Transacao): Promise<SituacaoExemplos> {
  const [r] = await tx<SituacaoExemplos[]>`
    select (select count(*)::int from item_serializado where exemplo) as aparelhos,
           (select count(*)::int from produto where exemplo) as produtos,
           (select count(*)::int from pessoa where exemplo and eh_cliente) as clientes,
           (select count(distinct v.id)::int from venda v join venda_item vi on vi.empresa_id = v.empresa_id and vi.venda_id = v.id
             where v.status = 'concluida'
               and (vi.item_id in (select id from item_serializado where exemplo) or vi.produto_id in (select id from produto where exemplo))) as "vendasDeTeste"`;
  return r ?? { aparelhos: 0, produtos: 0, clientes: 0, vendasDeTeste: 0 };
}

/** Carrega os exemplos. A entrada de exemplo usa o número 0: não gasta a numeração da loja. */
export async function carregarExemplos(tx: Transacao, q: Quem): Promise<void> {
  const atual = await contarExemplos(tx);
  if (atual.aparelhos + atual.produtos + atual.clientes > 0) throw new ErroDominio('EXEMPLOS_JA_CARREGADOS', 'A loja já tem dados de exemplo.');
  const loja = await lojaPrincipal(tx);
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const vence = new Date(`${hoje}T12:00:00Z`);
  vence.setUTCDate(vence.getUTCDate() + 15);

  const [forn] = await tx<{ id: string }[]>`
    insert into pessoa (empresa_id, nome, eh_fornecedor, exemplo) values (${q.empresaId}, 'Fornecedor de exemplo', true, true) returning id`;
  const total = APARELHOS_EXEMPLO.reduce((s, a) => s + a.custo, 0);
  const [entrada] = await tx<{ id: string }[]>`
    insert into entrada (empresa_id, loja_id, numero, tipo, fornecedor_id, data, custos_extras, total, observacao, usuario_id, exemplo)
    values (${q.empresaId}, ${loja}, 0, 'compra', ${forn!.id}, ${hoje}, 0, ${total}, 'Dados de exemplo', ${q.usuarioId}, true)
    returning id`;
  for (const [n, a] of APARELHOS_EXEMPLO.entries()) {
    await tx`insert into item_serializado (empresa_id, loja_id, modelo_id, entrada_id, imei1, condicao, bateria, custo, preco, status, exemplo)
             values (${q.empresaId}, ${loja}, ${a.modelo}, ${entrada!.id}, ${imeiDeExemplo(n + 1)}, ${a.condicao}, ${a.bateria},
                     ${a.custo}, ${a.preco}, ${a.status}, true)`;
  }
  await tx`insert into lancamento (empresa_id, tipo, descricao, pessoa_id, valor, vencimento, origem, origem_id, exemplo)
           values (${q.empresaId}, 'pagar', ${`Entrada de exemplo · ${APARELHOS_EXEMPLO.length} aparelhos`}, ${forn!.id}, ${total},
                   ${vence.toISOString().slice(0, 10)}, 'entrada', ${entrada!.id}, true)`;
  for (const p of PRODUTOS_EXEMPLO) {
    const [criado] = await tx<{ id: string }[]>`
      insert into produto (empresa_id, nome, categoria, preco, estoque_minimo, exemplo)
      values (${q.empresaId}, ${p.nome}, ${p.categoria}, ${p.preco}, ${p.minimo}, true) returning id`;
    await movimentar(tx, criado!.id, { tipo: 'entrada', quantidade: p.quantidade, custoUnitario: p.custo, motivo: 'Dados de exemplo' }, q);
  }
  for (const c of CLIENTES_EXEMPLO) {
    let aniversario: string | null = null;
    if (c.aniversarioDaqui !== null) {
      // aniversário daqui a alguns dias, para a aba Aniversariantes ter alguém
      const d = new Date(`${hoje}T12:00:00Z`);
      d.setUTCDate(d.getUTCDate() + c.aniversarioDaqui);
      aniversario = `1990-${d.toISOString().slice(5, 10)}`;
      if (aniversario.endsWith('02-29')) aniversario = '1992-02-29';
    }
    await tx`insert into pessoa (empresa_id, nome, eh_cliente, origem, aniversario, exemplo)
             values (${q.empresaId}, ${c.nome}, true, ${c.origem}, ${aniversario}, true)`;
  }
  await tx`insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
           values (${q.empresaId}, ${q.usuarioId}, 'carregar_exemplos', 'empresa', ${q.empresaId},
                   ${tx.json({ aparelhos: APARELHOS_EXEMPLO.length, produtos: PRODUTOS_EXEMPLO.length, clientes: CLIENTES_EXEMPLO.length })})`;
}

export interface ExemplosApagados { aparelhos: number; produtos: number; fotos: string[] }

/** Apaga todos os exemplos (função do banco). As fotos voltam para o servidor apagar do Storage depois do commit. */
export async function apagarExemplos(tx: Transacao): Promise<ExemplosApagados> {
  const [r] = await tx<{ r: ExemplosApagados }[]>`select apagar_dados_exemplo() as r`;
  return r?.r ?? { aparelhos: 0, produtos: 0, fotos: [] };
}
