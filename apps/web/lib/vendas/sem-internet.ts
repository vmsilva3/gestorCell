// Vender sem internet, no navegador: busca no retrato do estoque, vendas
// guardadas no aparelho (localStorage) e o que conta como falta de conexão.
// Puro, sem React; as regras de prazo e bloqueio estão no core (venda-guardada).
import type { Centavos } from '@gestorcell/core';
import type { ClienteNaVenda, ItemParaVenda } from './dados.ts';
import type { EstadoPdv } from './espera.ts';

/** Venda feita sem internet, guardada neste aparelho até ser enviada. */
export interface VendaGuardada {
  /** Chave da venda (a mesma não grava duas vezes no banco). */
  chave: string;
  /** Hora da venda, ISO. */
  vendidaEm: string;
  /** Caixa aberto na hora da venda. */
  caixaId: string;
  /** O que vai para o servidor (o mesmo carrinho da venda com internet). */
  carrinho: unknown;
  /** Para abrir de novo no Vender quando a venda ficar pendente. */
  estado: EstadoPdv;
  itens: ItemParaVenda[];
  resumo: ResumoGuardada;
  /** aguardando: envia sozinha quando a internet voltar; pendente: alguém precisa resolver. */
  situacao: 'aguardando' | 'pendente';
  erro: string | null;
}

export interface ResumoGuardada {
  total: Centavos;
  troco: Centavos;
  cliente: string | null;
  itens: { descricao: string; detalhe: string; quantidade: number; total: Centavos }[];
  pagamentos: { forma: string; valor: Centavos; parcelas?: number }[];
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Cada usuário vê e envia só as próprias vendas guardadas. */
export function chaveDoArmazenamento(empresaId: string, usuarioId: string): string {
  return `gestorcell:vendas-guardadas:${empresaId}:${usuarioId}`;
}

/** Lê o que está no localStorage; o que não fizer sentido fica de fora. */
export function lerGuardadas(texto: string | null, paraGravar = false): VendaGuardada[] {
  if (texto === null) return [];
  function invalida(): VendaGuardada[] {
    if (paraGravar) throw new Error('A lista de vendas guardadas não pôde ser lida por inteiro.');
    return [];
  }
  let bruto: unknown;
  try { bruto = JSON.parse(texto); } catch { return invalida(); }
  if (!Array.isArray(bruto)) return invalida();
  const validas = bruto.filter((g: unknown): g is VendaGuardada => {
    const x = g as VendaGuardada;
    return typeof x === 'object' && x !== null && typeof x.chave === 'string' && UUID.test(x.chave)
      && typeof x.vendidaEm === 'string' && !Number.isNaN(Date.parse(x.vendidaEm))
      && typeof x.caixaId === 'string' && typeof x.resumo === 'object' && x.resumo !== null
      && Array.isArray(x.resumo.itens) && Array.isArray(x.resumo.pagamentos)
      && Array.isArray(x.itens) && Array.isArray(x.estado?.linhas)
      && (x.situacao === 'aguardando' || x.situacao === 'pendente');
  });
  if (paraGravar && validas.length !== bruto.length) return invalida();
  return validas;
}

const soCodigo = (t: string) => t.replace(/[\s.-]/g, '').toUpperCase();

/** Mesma busca do servidor (IMEI, série, código de barras ou nome), no retrato. */
export function buscarNoRetrato(itens: readonly ItemParaVenda[], texto: string): ItemParaVenda[] {
  const t = texto.trim().slice(0, 80);
  if (t.length < 2) return [];
  const codigo = soCodigo(t);
  const nome = t.toLocaleLowerCase('pt-BR');
  const exato = (i: ItemParaVenda) => i.imei1 === codigo || i.imei2 === codigo || i.serial === codigo || (i.codigo ?? null) === codigo;
  const final = (i: ItemParaVenda) => codigo.length >= 4 && codigo.length <= 14
    && [i.imei1, i.imei2, i.serial].some(valor => valor?.endsWith(codigo));
  const achados = itens.filter((i) => exato(i) || (i.tipo === 'aparelho' && final(i)) || i.descricao.toLocaleLowerCase('pt-BR').includes(nome));
  const aparelhos = achados.filter((i) => i.tipo === 'aparelho').sort((a, b) => Number(exato(b)) - Number(exato(a)) || Number(a.pendente) - Number(b.pendente));
  const produtos = achados.filter((i) => i.tipo === 'produto').sort((a, b) => Number(exato(b)) - Number(exato(a)) || a.descricao.localeCompare(b.descricao, 'pt-BR'));
  return [...aparelhos.slice(0, 20), ...produtos.slice(0, 20)];
}

/** Clientes do retrato por nome ou WhatsApp (4 dígitos ou mais). */
export function buscarClientesNoRetrato(clientes: readonly ClienteNaVenda[], texto: string): ClienteNaVenda[] {
  const t = texto.trim().slice(0, 80);
  if (t.length < 2) return [];
  const nome = t.toLocaleLowerCase('pt-BR');
  const digitos = t.replace(/\D/g, '');
  return clientes
    .filter((c) => c.nome.toLocaleLowerCase('pt-BR').includes(nome) || (digitos.length >= 4 && (c.whatsapp ?? '').includes(digitos)))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
    .slice(0, 10);
}

/** Depois de guardar a venda: aparelho vendido sai do retrato e o saldo do produto baixa. */
export function tirarDoRetrato(itens: readonly ItemParaVenda[], vendidos: readonly { tipo: 'aparelho' | 'produto'; id: string; quantidade: number }[]): ItemParaVenda[] {
  return itens.flatMap((i) => {
    const v = vendidos.filter((x) => x.tipo === i.tipo && x.id === i.id).reduce((a, x) => a + x.quantidade, 0);
    if (v === 0) return [i];
    if (i.tipo === 'aparelho') return [];
    return [{ ...i, saldo: Math.max(0, (i.saldo ?? 0) - v) }];
  });
}

/** Uma cópia nova do servidor ainda não inclui as vendas que ficaram no aparelho. */
export function descontarGuardadas(itens: readonly ItemParaVenda[], guardadas: readonly Pick<VendaGuardada, 'estado'>[]): ItemParaVenda[] {
  return tirarDoRetrato(itens, guardadas.flatMap(g => g.estado.linhas));
}

/** O fetch da ação do servidor falhou por falta de conexão (não por regra). */
export function ehFaltaDeConexao(e: unknown): boolean {
  return e instanceof TypeError;
}
