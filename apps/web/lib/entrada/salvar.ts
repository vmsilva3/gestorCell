// Grava a entrada: fornecedor novo (se houver) e registrar_entrada na MESMA
// transação do comEmpresa. Erro em qualquer passo desfaz tudo.
import { nomeAparelho } from '../formato.ts';
import { conferirCompraCliente, STATUS_EM_ESTOQUE } from '@gestorcell/core';
import type { Transacao } from '../db/acesso.ts';
import { escaparLike } from '../estoque/filtros.ts';
import { paraCompraCliente, paraRegistrarEntrada, type ConfigEntrada, type EntradaPronta } from './formulario.ts';
import { checklistDaLoja, lerMargensAlvo } from '../checklist/dados.ts';
import { acharOuCriarFornecedor } from '../fornecedores/dados.ts';
import { contaPadraoDaBaixa, listarContasFinanceiras } from '../financeiro/contas.ts';
import { baixarConta } from '../financeiro/dados.ts';

export interface EntradaSalva {
  entradaId: string;
  numero: number;
  itens: number;
}

export interface OpcoesFormulario {
  lojaId: string;
  fornecedores: { id: string; nome: string }[];
  modelos: { id: string; nome: string; capacidadeGb: number | null; cor: string | null }[];
  marcas: string[];
  /** Contas ativas de onde o pagamento pode sair (só o nome: o saldo não vai para a tela). */
  contas: { id: string; nome: string }[];
  contaPadrao: string;
}

/** Dados para montar a tela: loja, fornecedores, catálogo ativo (com os modelos da loja) e marcas. */
/** Checklist da compra de usado e margens-alvo da loja (Configurações). */
export async function configDaEntrada(tx: Transacao): Promise<ConfigEntrada> {
  return { itensTroca: await checklistDaLoja(tx, 'troca'), margens: await lerMargensAlvo(tx) };
}

export async function opcoesDaEntrada(tx: Transacao): Promise<OpcoesFormulario> {
  const [loja] = await tx<{ id: string }[]>`select id from loja where ativa order by criado_em limit 1`;
  if (!loja) throw new Error('empresa sem loja ativa');
  const fornecedores = await tx<{ id: string; nome: string }[]>`
    select id, nome from pessoa where eh_fornecedor and fornecedor_ativo order by lower(nome), id`;
  const modelos = await tx<OpcoesFormulario['modelos']>`
    select m.id, m.nome, m.capacidade_gb as "capacidadeGb", m.cor
      from modelo m join marca ma on ma.id = m.marca_id
     where m.ativo
     order by ma.nome, m.nome, m.capacidade_gb nulls first, m.cor nulls first`;
  const marcas = await tx<{ nome: string }[]>`select nome from marca order by (nome = 'Outra'), (nome <> 'Apple'), nome`;
  const contas = (await listarContasFinanceiras(tx, true)).map((c) => ({ id: c.id, nome: c.nome }));
  const padrao = await contaPadraoDaBaixa(tx);
  const contaPadrao = (contas.find((c) => c.id === padrao) ?? contas[0])?.id ?? '';
  return { contas, contaPadrao, lojaId: loja.id, fornecedores: [...fornecedores], modelos: [...modelos], marcas: marcas.map((m) => m.nome) };
}

export async function salvarEntrada(tx: Transacao, e: EntradaPronta, lojaId: string, empresaId: string): Promise<EntradaSalva> {
  if (e.tipo === 'cliente') return salvarCompraCliente(tx, e, lojaId);
  let fornecedorId: string | null = null;
  if (e.fornecedor && 'id' in e.fornecedor) {
    fornecedorId = e.fornecedor.id;
  } else if (e.fornecedor) {
    fornecedorId = await acharOuCriarFornecedor(tx, 'aparelhos', e.fornecedor.novo, empresaId);
  }
  const corpo = paraRegistrarEntrada(e, lojaId, fornecedorId);
  const [r] = await tx<{ r: { entrada_id: string; numero: number; itens: number } }[]>`
    select registrar_entrada(${tx.json(corpo)}) as r`;
  if (!r) throw new Error('registrar_entrada não devolveu resultado');
  // paga agora: a conta é baixada na mesma transação e o valor sai do saldo da conta escolhida
  if (e.pagamento?.pagoEm && e.pagamento.contaId && e.calculada.total > 0) {
    const [l] = await tx<{ id: string }[]>`select id from lancamento where origem = 'entrada' and origem_id = ${r.r.entrada_id}`;
    if (!l) throw new Error('registrar_entrada não criou a conta do fornecedor');
    await baixarConta(tx, l.id, e.calculada.total, e.pagamento.pagoEm, '', e.pagamento.contaId);
  }
  return { entradaId: r.r.entrada_id, numero: Number(r.r.numero), itens: Number(r.r.itens) };
}

export interface PagamentoDaEntrada { valor: number; vencimento: string; pago: boolean; conta: string | null }

/** O que aconteceu com o pagamento ao fornecedor, para o aviso depois de salvar. Sem conta (estoque que já tinha, compra de cliente): null. */
export async function pagamentoDaEntrada(tx: Transacao, numero: number): Promise<PagamentoDaEntrada | null> {
  const [p] = await tx<PagamentoDaEntrada[]>`
    select l.valor::int as valor, to_char(l.vencimento, 'DD/MM/YYYY') as vencimento, l.pago_em is not null as pago,
           (select c.nome from conta_movimento m join conta_financeira c on c.empresa_id = m.empresa_id and c.id = m.conta_id
             where m.empresa_id = l.empresa_id and m.origem_id = l.id and m.origem = 'baixa' order by m.id desc limit 1) as conta
      from entrada e join lancamento l on l.empresa_id = e.empresa_id and l.origem = 'entrada' and l.origem_id = e.id
     where e.numero = ${numero} and l.cancelado_em is null`;
  return p ?? null;
}

/**
 * IMEIs e séries que já estão em estoque nesta empresa, apontados por linha.
 * O banco também barra (IMEI_DUPLICADO), mas sem dizer qual linha.
 */
export async function conferirDuplicados(tx: Transacao, e: EntradaPronta) {
  const ids = e.calculada.itens.flatMap((i, n) => [
    ...(i.imei1 ? [{ valor: i.imei1, linha: n + 1, campo: 'imei1' }] : []),
    ...(i.imei2 ? [{ valor: i.imei2, linha: n + 1, campo: 'imei2' }] : []),
    ...(i.serial ? [{ valor: i.serial, linha: n + 1, campo: 'serial' }] : []),
  ]);
  if (ids.length === 0) return [];
  const valores = ids.map((i) => i.valor);
  const achados = await tx<{ valor: string; id: string; modelo: string; capacidadeGb: number | null; cor: string | null; data: string | null }[]>`
    select v.valor, i.id, m.nome as modelo, m.capacidade_gb as "capacidadeGb", m.cor, e.data::text as data
      from unnest(${valores}::text[]) as v(valor)
      join item_serializado i on v.valor in (i.imei1, i.imei2, i.serial) and i.status = any(${[...STATUS_EM_ESTOQUE]})
      join modelo m on m.id = i.modelo_id
      left join entrada e on e.empresa_id = i.empresa_id and e.id = i.entrada_id`;
  const porValor = new Map(achados.map((a) => [a.valor, a]));
  return ids.flatMap((i) => {
    const a = porValor.get(i.valor);
    if (!a) return [];
    return [{ linha: i.linha, campo: i.campo, codigo: 'JA_EM_ESTOQUE', mensagem: mensagemJaEmEstoque(i.campo, a), link: `/estoque/${a.id}` }];
  });
}

/** "Este IMEI já está no estoque (iPhone 16 128GB Branco, entrada de 02/10)." Como no protótipo (tela 23). */
export function mensagemJaEmEstoque(campo: string, a: { modelo: string; capacidadeGb: number | null; cor: string | null; data: string | null }): string {
  const qual = campo === 'serial' ? 'Este número de série' : 'Este IMEI';
  const aparelho = nomeAparelho({ nome: a.modelo, capacidade_gb: a.capacidadeGb, cor: a.cor });
  const data = a.data ? `, entrada de ${a.data.slice(8, 10)}/${a.data.slice(5, 7)}` : '';
  return `${qual} já está no estoque (${aparelho}${data}).`;
}

/**
 * Compra de aparelho usado de um cliente: registrar_compra_cliente grava a
 * entrada, os aparelhos, o checklist e a saída do caixa aberto, e guarda o
 * CPF no cadastro do cliente (o banco confere tudo de novo).
 */
async function salvarCompraCliente(tx: Transacao, e: EntradaPronta, lojaId: string): Promise<EntradaSalva> {
  if (!e.cliente) throw new Error('compra de cliente sem cliente');
  conferirCompraCliente({ total: e.calculada.total, checklists: e.cliente.checklists, itens: e.cliente.itens });
  const [r] = await tx<{ r: { entrada_id: string; numero: number; itens: number } }[]>`
    select registrar_compra_cliente(${tx.json(paraCompraCliente(e, lojaId))}) as r`;
  if (!r) throw new Error('registrar_compra_cliente não devolveu resultado');
  return { entradaId: r.r.entrada_id, numero: Number(r.r.numero), itens: Number(r.r.itens) };
}

/** Quem vende o aparelho na compra de cliente: busca por nome, WhatsApp ou CPF (com o CPF para o termo). */
export interface VendedorCliente { id: string; nome: string; whatsapp: string | null; documento: string | null }

export async function buscarVendedores(tx: Transacao, texto: string): Promise<VendedorCliente[]> {
  const t = texto.trim().slice(0, 80);
  if (t.length < 2) return [];
  const digitos = t.replace(/\D/g, '');
  const linhas = await tx<VendedorCliente[]>`
    select id, nome, whatsapp, documento from pessoa
     where eh_cliente and (nome ilike ${`%${escaparLike(t)}%`}
       or (length(${digitos}) >= 4 and (whatsapp like ${`%${digitos}%`} or documento like ${`%${digitos}%`})))
     order by lower(nome) limit 10`;
  return [...linhas];
}
