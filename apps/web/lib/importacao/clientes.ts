// Planilha de clientes → cadastro. Puro: a mesma regra roda na prévia
// (navegador) e no servidor, que confere de novo antes de gravar.
import { ErroDominio } from '@gestorcell/core';
import { lerDadosCliente, type DadosCliente } from '../clientes/regras.ts';
import {
  mapaParaSalvar as mapaGenerico, separarCabecalho as separarGenerico, sugerirColunas as sugerirGenerico,
  type Leitura, type Mapa, type Sinonimos,
} from './colunas.ts';
import type { Tabela } from './tabela.ts';

export const LIMITE_CLIENTES = 2000;

export const CAMPOS_CLIENTE = ['nome', 'whatsapp', 'documento', 'email', 'aniversario', 'endereco', 'canal', 'observacao'] as const;
export type CampoCliente = (typeof CAMPOS_CLIENTE)[number];

export const ROTULO_CAMPO_CLIENTE: Readonly<Record<CampoCliente, string>> = {
  nome: 'Nome', whatsapp: 'WhatsApp ou celular', documento: 'CPF ou CNPJ', email: 'E-mail', aniversario: 'Aniversário',
  endereco: 'Endereço', canal: 'Como conheceu', observacao: 'Observação',
};

export type MapaColunasCliente = Mapa<CampoCliente>;

const SINONIMOS: Sinonimos<CampoCliente> = [
  ['whatsapp', ['whatsapp', 'whats', 'zap', 'celular', 'telefone', 'fone', 'tel', 'contato', 'telefone celular', 'numero'], ['whats', 'celular', 'telefone', 'fone']],
  ['documento', ['cpf', 'cnpj', 'cpf cnpj', 'cpf/cnpj', 'documento', 'doc'], ['cpf', 'cnpj']],
  ['email', ['email', 'e-mail', 'e mail', 'correio'], ['email', 'mail']],
  ['aniversario', ['aniversario', 'nascimento', 'data de nascimento', 'data nascimento', 'nasc', 'dt nascimento'], ['aniversario', 'nascimento']],
  ['endereco', ['endereco', 'rua', 'logradouro', 'endereco completo'], ['endereco']],
  ['canal', ['origem', 'como conheceu', 'canal', 'indicacao'], ['origem', 'conheceu']],
  ['observacao', ['observacao', 'observacoes', 'obs', 'anotacao', 'notas'], ['obs']],
  ['nome', ['nome', 'cliente', 'nome do cliente', 'nome completo', 'razao social'], ['nome', 'cliente']],
];

export function separarCabecalhoClientes(t: Tabela): Leitura {
  return separarGenerico(t, SINONIMOS);
}

export function sugerirColunasClientes(l: Leitura): MapaColunasCliente {
  return sugerirGenerico(l, CAMPOS_CLIENTE, SINONIMOS, null).mapa;
}

export function mapaParaSalvarClientes(l: Leitura, mapa: MapaColunasCliente): Partial<Record<CampoCliente, string>> {
  return mapaGenerico(l, CAMPOS_CLIENTE, mapa);
}

export type LinhaClientePlanilha = { origem: number } & Record<CampoCliente, string>;
export interface ClientePronto { origem: number; dados: DadosCliente }
export interface ProblemaCliente { origem: number; mensagem: string }

/** Data da planilha: número de série do Excel (ex.: 32950) vira dia/mês/ano. */
export function dataDaPlanilha(t: string): string {
  const s = t.trim();
  if (/^\d{4,5}$/.test(s)) {
    const d = new Date(Date.UTC(1899, 11, 30) + Number(s) * 86_400_000);
    return d.toISOString().slice(0, 10);
  }
  const m = /^(\d{4}-\d{2}-\d{2})[T ]/.exec(s);
  return m ? m[1]! : s;
}

export function validarLinhaCliente(l: LinhaClientePlanilha, hoje: string): { pronto: ClientePronto } | { problema: ProblemaCliente } {
  try {
    const dados = lerDadosCliente({ ...l, origem: l.canal, aniversario: dataDaPlanilha(l.aniversario), tipoPessoa: l.documento.replace(/\W/g, '').length > 11 ? 'PJ' : 'PF' }, hoje, false);
    return { pronto: { origem: l.origem, dados } };
  } catch (e) {
    if (e instanceof ErroDominio) return { problema: { origem: l.origem, mensagem: e.message } };
    throw e;
  }
}

/** Confere as linhas; WhatsApp ou documento repetido na planilha é problema. */
export function conferirClientes(linhas: LinhaClientePlanilha[], hoje: string): { prontos: ClientePronto[]; problemas: ProblemaCliente[] } {
  const prontos: ClientePronto[] = [];
  const problemas: ProblemaCliente[] = [];
  const zaps = new Map<string, number>();
  const docs = new Map<string, number>();
  for (const l of linhas) {
    const r = validarLinhaCliente(l, hoje);
    if ('problema' in r) { problemas.push(r.problema); continue; }
    const { whatsapp, documento } = r.pronto.dados;
    const outraZap = whatsapp ? zaps.get(whatsapp) : undefined;
    const outraDoc = documento ? docs.get(documento) : undefined;
    if (outraZap !== undefined) { problemas.push({ origem: l.origem, mensagem: `WhatsApp repetido na planilha (linha ${outraZap}).` }); continue; }
    if (outraDoc !== undefined) { problemas.push({ origem: l.origem, mensagem: `CPF/CNPJ repetido na planilha (linha ${outraDoc}).` }); continue; }
    if (whatsapp) zaps.set(whatsapp, l.origem);
    if (documento) docs.set(documento, l.origem);
    prontos.push(r.pronto);
  }
  return { prontos, problemas };
}

export function montarClientes(l: Leitura, mapa: MapaColunasCliente, hoje: string): { linhas: LinhaClientePlanilha[]; prontos: ClientePronto[]; problemas: ProblemaCliente[]; cortadas: number } {
  const cel = (d: string[], c: CampoCliente) => (mapa[c] === null ? '' : (d[mapa[c]!] ?? '').trim());
  const linhas: LinhaClientePlanilha[] = [];
  let cortadas = 0;
  l.dados.forEach((d, n) => {
    const linha = { origem: l.linhaCabecalho + 2 + n, ...Object.fromEntries(CAMPOS_CLIENTE.map((c) => [c, cel(d, c)])) } as LinhaClientePlanilha;
    if (!linha.nome) return;
    if (linhas.length >= LIMITE_CLIENTES) { cortadas++; return; }
    linhas.push(linha);
  });
  return { ...conferirClientes(linhas, hoje), linhas, cortadas };
}

/** Linhas vindas do navegador: tudo vira texto curto. */
export function limparLinhasClientes(bruto: unknown): LinhaClientePlanilha[] {
  if (!Array.isArray(bruto)) return [];
  const max: Record<CampoCliente, number> = { nome: 200, whatsapp: 40, documento: 30, email: 150, aniversario: 30, endereco: 250, canal: 80, observacao: 600 };
  return bruto.slice(0, LIMITE_CLIENTES).map((b) => {
    const o = (typeof b === 'object' && b !== null ? b : {}) as Record<string, unknown>;
    const campos = Object.fromEntries(CAMPOS_CLIENTE.map((c) => [c, typeof o[c] === 'string' ? (o[c] as string).slice(0, max[c]) : '']));
    return { origem: typeof o.origem === 'number' && Number.isSafeInteger(o.origem) ? o.origem : 0, ...campos } as LinhaClientePlanilha;
  });
}
