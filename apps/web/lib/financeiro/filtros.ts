// Filtros da lista de contas do Financeiro, lidos do endereço (?tipo=&filtro=&busca=).
// Puros: o que vem do navegador é validado aqui antes de virar consulta.
import { vencimentosDoFiltro, type Centavos, type DataISO, type FiltroContas } from '@gestorcell/core';
import type { ParametrosUrl } from '../vendas/filtros.ts';

/** Abas do protótipo: contas a pagar, a receber (sem o crediário) e crediário. */
export type AbaContas = 'pagar' | 'receber' | 'crediario';

/** Atalhos da tela, na ordem do desenho. */
export const FILTROS_CONTAS: Readonly<Record<FiltroContas, string>> = {
  proximos: 'Próximos 30 dias', vencidas: 'Vencidas', mes: 'Este mês', todas: 'Todas', pagas: 'Pagas',
};

export interface FiltrosContas { aba: AbaContas; filtro: FiltroContas; busca: string }
export interface TotalContas { quantidade: number; total: Centavos }

const primeiro = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

/** Sem escolha, abre no que vence agora; quem busca procura em todas as datas. */
const filtroPadrao = (busca: string): FiltroContas => (busca ? 'todas' : 'proximos');

export function lerFiltrosContas(p: ParametrosUrl): FiltrosContas {
  const tipo = primeiro(p.tipo);
  // caractere de controle (como %00 no endereço) derruba a consulta no Postgres
  const busca = primeiro(p.busca).replace(/[\s\p{Cc}]+/gu, ' ').trim().slice(0, 80);
  const filtro = primeiro(p.filtro);
  return {
    aba: tipo === 'receber' || tipo === 'crediario' ? tipo : 'pagar',
    filtro: Object.hasOwn(FILTROS_CONTAS, filtro) ? (filtro as FiltroContas) : filtroPadrao(busca),
    busca,
  };
}

/** O filtro que é só o padrão não vai no endereço: quem está nele e busca procura em tudo. */
export const filtroEscolhido = (f: Pick<FiltrosContas, 'filtro' | 'busca'>): FiltroContas | null => (f.filtro === filtroPadrao(f.busca) ? null : f.filtro);

export function enderecoContas(f: FiltrosContas, extras: Record<string, string> = {}): string {
  const filtro = filtroEscolhido(f);
  return `/financeiro?${new URLSearchParams({ tipo: f.aba, ...(filtro ? { filtro } : {}), ...(f.busca ? { busca: f.busca } : {}), ...extras })}`;
}

/** Conta lançada: abre a lista em que ela aparece. */
export function enderecoContaLancada(tipo: 'pagar' | 'receber', vencimento: DataISO, hoje: DataISO): string {
  const filtro: FiltroContas = vencimento > vencimentosDoFiltro('proximos', hoje).ate! ? 'todas' : 'proximos';
  return enderecoContas({ aba: tipo, filtro, busca: '' }, { criada: '1' });
}

const dataBr = (iso: DataISO) => iso.split('-').reverse().join('/');

/** "23/12"; com o ano quando é de outro ano: "10/01/2027". */
export const dataDaConta = (iso: DataISO, hoje: DataISO): string => (iso.slice(0, 4) === hoje.slice(0, 4) ? dataBr(iso).slice(0, 5) : dataBr(iso));

/** "3 contas até 22/01/2027" */
export function textoResumoContas(quantidade: number, filtro: FiltroContas, hoje: DataISO): string {
  const uma = quantidade === 1;
  const contas = quantidade === 0 ? 'Nenhuma conta' : `${quantidade.toLocaleString('pt-BR')} ${uma ? 'conta' : 'contas'}`;
  if (filtro === 'proximos') return `${contas} até ${dataBr(vencimentosDoFiltro('proximos', hoje).ate!)}`;
  if (filtro === 'vencidas') return `${contas} ${quantidade > 1 ? 'vencidas' : 'vencida'}`;
  if (filtro === 'pagas') return `${contas} ${quantidade > 1 ? 'pagas' : 'paga'}`;
  return `${contas} em aberto${filtro === 'mes' ? ' neste mês' : ''}`;
}
