// Planilha de crediário em aberto (do sistema antigo ou do caderno) → parcelas
// a receber no Crediário. Não mexe em estoque, caixa nem vendas: é saldo
// trazido. Puro: a mesma regra roda na prévia e no servidor.
import { ErroDominio, lerReais, type Centavos } from '@gestorcell/core';
import { lerDadosCliente } from '../clientes/regras.ts';
import {
  separarCabecalho as separarGenerico, sugerirColunas as sugerirGenerico, type Leitura, type Mapa, type Sinonimos,
} from './colunas.ts';
import { dataDaPlanilha } from './clientes.ts';
import type { Tabela } from './tabela.ts';

export const LIMITE_PARCELAS = 3000;
export const DESCRICAO_PADRAO = 'Crediário do sistema anterior';

export const CAMPOS_CREDIARIO = ['nome', 'whatsapp', 'documento', 'descricao', 'parcela', 'vencimento', 'valor'] as const;
export type CampoCrediario = (typeof CAMPOS_CREDIARIO)[number];

export const ROTULO_CAMPO_CREDIARIO: Readonly<Record<CampoCrediario, string>> = {
  nome: 'Nome do cliente', whatsapp: 'WhatsApp ou celular', documento: 'CPF ou CNPJ', descricao: 'Descrição (o que comprou)',
  parcela: 'Parcela (ex.: 2/5)', vencimento: 'Vencimento', valor: 'Valor da parcela',
};

export type MapaColunasCrediario = Mapa<CampoCrediario>;

const SINONIMOS: Sinonimos<CampoCrediario> = [
  ['whatsapp', ['whatsapp', 'whats', 'zap', 'celular', 'telefone', 'fone', 'tel', 'contato'], ['whats', 'celular', 'telefone', 'fone']],
  ['documento', ['cpf', 'cnpj', 'cpf cnpj', 'cpf/cnpj', 'documento'], ['cpf', 'cnpj']],
  ['vencimento', ['vencimento', 'vence', 'data de vencimento', 'data vencimento', 'dt vencimento', 'venc', 'data'], ['venc']],
  ['valor', ['valor', 'valor da parcela', 'valor parcela', 'parcela valor', 'saldo', 'valor em aberto', 'em aberto', 'devendo'], ['valor', 'saldo', 'aberto']],
  ['parcela', ['parcela', 'n parcela', 'numero da parcela', 'parc', 'nº parcela'], ['parc']],
  ['descricao', ['descricao', 'produto', 'aparelho', 'referente', 'historico', 'obs', 'observacao'], ['descri', 'produto', 'aparelho', 'referente']],
  ['nome', ['nome', 'cliente', 'nome do cliente', 'devedor'], ['nome', 'cliente']],
];

export function separarCabecalhoCrediario(t: Tabela): Leitura {
  return separarGenerico(t, SINONIMOS);
}

export function sugerirColunasCrediario(l: Leitura): MapaColunasCrediario {
  return sugerirGenerico(l, CAMPOS_CREDIARIO, SINONIMOS, null).mapa;
}

export type LinhaCrediarioPlanilha = { origem: number } & Record<CampoCrediario, string>;

export interface ParcelaPronta {
  origem: number;
  cliente: { nome: string; whatsapp: string | null; documento: string | null; tipoPessoa: 'PF' | 'PJ' };
  descricao: string;
  parcela: number | null;
  parcelas: number | null;
  vencimento: string;
  valor: Centavos;
}
export interface ProblemaCrediario { origem: number; mensagem: string }

/** Data de vencimento: dd/mm/aaaa, dd/mm/aa, aaaa-mm-dd ou número de série do Excel. */
export function lerVencimento(texto: string): string {
  const s = dataDaPlanilha(texto);
  let a: number, m: number, d: number;
  let r = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (r) { a = Number(r[1]); m = Number(r[2]); d = Number(r[3]); }
  else {
    r = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(s);
    if (!r) throw new ErroDominio('VENCIMENTO_INVALIDO', `Vencimento "${texto}" não é uma data. Use dia/mês/ano, como 10/12/2026.`);
    d = Number(r[1]); m = Number(r[2]); a = Number(r[3]); if (a < 100) a += 2000;
  }
  const data = new Date(Date.UTC(a, m - 1, d));
  if (data.getUTCFullYear() !== a || data.getUTCMonth() !== m - 1 || data.getUTCDate() !== d || a < 2000 || a > 2100) {
    throw new ErroDominio('VENCIMENTO_INVALIDO', `Vencimento "${texto}" não existe no calendário.`);
  }
  return data.toISOString().slice(0, 10);
}

/** Valor da parcela: "R$ 1.234,56", "150,00" ou o número do Excel ("150.5"). */
export function lerValorParcela(texto: string): Centavos {
  const t = texto.trim();
  if (!t) throw new ErroDominio('VALOR_OBRIGATORIO', 'Falta o valor da parcela.');
  const valor = /^\d+\.\d{1,2}$/.test(t) ? Math.round(Number(t) * 100) : lerReais(t);
  if (valor <= 0) throw new ErroDominio('VALOR_INVALIDO', 'O valor da parcela precisa ser maior que zero.');
  return valor;
}

/** "2/5", "2 de 5" ou "2". Vazio: sem número de parcela. */
export function lerParcela(texto: string): { parcela: number | null; parcelas: number | null } {
  const t = texto.trim().toLowerCase();
  if (!t) return { parcela: null, parcelas: null };
  const r = /^(\d{1,3})(?:\s*(?:\/|de)\s*(\d{1,3}))?$/.exec(t);
  const parcela = r ? Number(r[1]) : NaN;
  const parcelas = r?.[2] ? Number(r[2]) : null;
  if (!r || parcela < 1 || (parcelas === null ? parcela > 999 : parcela > 48 || parcelas < parcela || parcelas > 48)) {
    throw new ErroDominio('PARCELA_INVALIDA', `Parcela "${texto}" não entendida. Use 2/5 (segunda de cinco) ou só 2.`);
  }
  return { parcela, parcelas };
}

export function validarLinhaCrediario(l: LinhaCrediarioPlanilha, hoje: string): { pronto: ParcelaPronta } | { problema: ProblemaCrediario } {
  try {
    const c = lerDadosCliente({ nome: l.nome, whatsapp: l.whatsapp, documento: l.documento, tipoPessoa: l.documento.replace(/\W/g, '').length > 11 ? 'PJ' : 'PF' }, hoje, false);
    const base = l.descricao.replace(/\s+/g, ' ').trim().slice(0, 100) || DESCRICAO_PADRAO;
    const { parcela, parcelas } = lerParcela(l.parcela);
    // Sem o total ("8" em vez de "8/12"), o número da parcela vai na descrição:
    // o Crediário só numera parcela quando sabe de quantas.
    const descricao = parcela !== null && parcelas === null ? `${base} · parcela ${parcela}` : base;
    return {
      pronto: {
        origem: l.origem,
        cliente: { nome: c.nome, whatsapp: c.whatsapp, documento: c.documento, tipoPessoa: c.tipoPessoa },
        descricao, parcela: parcelas === null ? null : parcela, parcelas,
        vencimento: lerVencimento(l.vencimento), valor: lerValorParcela(l.valor),
      },
    };
  } catch (e) {
    if (e instanceof ErroDominio) return { problema: { origem: l.origem, mensagem: e.message } };
    throw e;
  }
}

/** Confere as linhas; a mesma parcela duas vezes na planilha é problema. */
export function conferirCrediario(linhas: LinhaCrediarioPlanilha[], hoje: string): { prontos: ParcelaPronta[]; problemas: ProblemaCrediario[] } {
  const prontos: ParcelaPronta[] = [];
  const problemas: ProblemaCrediario[] = [];
  const vistas = new Map<string, number>();
  for (const l of linhas) {
    const r = validarLinhaCrediario(l, hoje);
    if ('problema' in r) { problemas.push(r.problema); continue; }
    const p = r.pronto;
    const chave = [chaveCliente(p.cliente), p.vencimento, p.valor, p.descricao, p.parcela ?? ''].join('|');
    const outra = vistas.get(chave);
    if (outra !== undefined) { problemas.push({ origem: l.origem, mensagem: `Mesma parcela da linha ${outra} (cliente, vencimento e valor iguais).` }); continue; }
    vistas.set(chave, l.origem);
    prontos.push(p);
  }
  return { prontos, problemas };
}

/** Como reconhecer o mesmo cliente: WhatsApp, senão CPF/CNPJ, senão o nome. */
export function chaveCliente(c: ParcelaPronta['cliente']): string {
  if (c.whatsapp) return `w:${c.whatsapp}`;
  if (c.documento) return `d:${c.documento}`;
  return `n:${c.nome.toLocaleLowerCase('pt-BR')}`;
}

export function resumoCrediario(prontos: readonly ParcelaPronta[]): { clientes: number; parcelas: number; total: Centavos } {
  return { clientes: new Set(prontos.map((p) => chaveCliente(p.cliente))).size, parcelas: prontos.length, total: prontos.reduce((a, p) => a + p.valor, 0) };
}

export function montarCrediario(l: Leitura, mapa: MapaColunasCrediario, hoje: string): { linhas: LinhaCrediarioPlanilha[]; prontos: ParcelaPronta[]; problemas: ProblemaCrediario[]; cortadas: number } {
  const cel = (d: string[], c: CampoCrediario) => (mapa[c] === null ? '' : (d[mapa[c]!] ?? '').trim());
  const linhas: LinhaCrediarioPlanilha[] = [];
  let cortadas = 0;
  l.dados.forEach((d, n) => {
    const linha = { origem: l.linhaCabecalho + 2 + n, ...Object.fromEntries(CAMPOS_CREDIARIO.map((c) => [c, cel(d, c)])) } as LinhaCrediarioPlanilha;
    if (!linha.nome && !linha.valor) return;
    if (linhas.length >= LIMITE_PARCELAS) { cortadas++; return; }
    linhas.push(linha);
  });
  return { ...conferirCrediario(linhas, hoje), linhas, cortadas };
}

/** Linhas vindas do navegador: tudo vira texto curto. */
export function limparLinhasCrediario(bruto: unknown): LinhaCrediarioPlanilha[] {
  if (!Array.isArray(bruto)) return [];
  const max: Record<CampoCrediario, number> = { nome: 200, whatsapp: 40, documento: 30, descricao: 200, parcela: 20, vencimento: 30, valor: 30 };
  return bruto.slice(0, LIMITE_PARCELAS).map((b) => {
    const o = (typeof b === 'object' && b !== null ? b : {}) as Record<string, unknown>;
    const campos = Object.fromEntries(CAMPOS_CREDIARIO.map((c) => [c, typeof o[c] === 'string' ? (o[c] as string).slice(0, max[c]) : '']));
    return { origem: typeof o.origem === 'number' && Number.isSafeInteger(o.origem) ? o.origem : 0, ...campos } as LinhaCrediarioPlanilha;
  });
}
