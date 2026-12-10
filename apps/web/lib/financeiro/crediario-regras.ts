// Crediário (protótipo: Crediário): regras puras da lista de clientes e da ficha.
import type { Centavos } from '@gestorcell/core';

const diasEntre = (de: string, ate: string) => Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000);

/** Atraso de até 7 dias fica em amarelo; acima disso, em vermelho. */
export const ATRASO_LEVE_DIAS = 7;

export interface ParcelaCliente { vencimento: string; valor: Centavos; valorPago: Centavos }

export interface LinhaCliente { emAberto: Centavos; emAtraso: Centavos; diasAtraso: number; proximo: string | null }

/** Uma linha da tabela "Clientes com crediário", a partir das parcelas em aberto. */
export function linhaCliente(parcelas: ParcelaCliente[], hoje: string): LinhaCliente {
  let emAberto = 0;
  let emAtraso = 0;
  let maisAntigo: string | null = null;
  let proximo: string | null = null;
  for (const p of parcelas) {
    const falta = p.valor - p.valorPago;
    emAberto += falta;
    if (p.vencimento < hoje) {
      emAtraso += falta;
      if (maisAntigo === null || p.vencimento < maisAntigo) maisAntigo = p.vencimento;
    }
    if (proximo === null || p.vencimento < proximo) proximo = p.vencimento;
  }
  return { emAberto, emAtraso, diasAtraso: maisAntigo ? diasEntre(maisAntigo, hoje) : 0, proximo };
}

export interface ResumoClientes { emAberto: Centavos; clientes: number; emAtraso: Centavos; clientesAtraso: number }

export function resumirClientes(linhas: LinhaCliente[]): ResumoClientes {
  return linhas.reduce<ResumoClientes>((r, l) => ({
    emAberto: r.emAberto + l.emAberto,
    clientes: r.clientes + (l.emAberto > 0 ? 1 : 0),
    emAtraso: r.emAtraso + l.emAtraso,
    clientesAtraso: r.clientesAtraso + (l.emAtraso > 0 ? 1 : 0),
  }), { emAberto: 0, clientes: 0, emAtraso: 0, clientesAtraso: 0 });
}

export type TomAtraso = 'leve' | 'grave';
export const tomAtraso = (dias: number): TomAtraso => (dias <= ATRASO_LEVE_DIAS ? 'leve' : 'grave');

export type SituacaoParcela = { tipo: 'paga' } | { tipo: 'atraso'; dias: number; tom: TomAtraso } | { tipo: 'hoje' } | { tipo: 'a_vencer' };

export function situacaoParcela(p: { vencimento: string; pagoEm: string | null }, hoje: string): SituacaoParcela {
  if (p.pagoEm) return { tipo: 'paga' };
  if (p.vencimento === hoje) return { tipo: 'hoje' };
  if (p.vencimento > hoje) return { tipo: 'a_vencer' };
  const dias = diasEntre(p.vencimento, hoje);
  return { tipo: 'atraso', dias, tom: tomAtraso(dias) };
}

export function rotuloSituacao(s: SituacaoParcela): string {
  switch (s.tipo) {
    case 'paga': return 'Paga';
    case 'hoje': return 'Vence hoje';
    case 'a_vencer': return 'A vencer';
    case 'atraso': return `${s.dias} ${s.dias === 1 ? 'dia' : 'dias'} em atraso`;
  }
}

/** "1 de 6" quando se sabe o total; parcela importada sem total: "Parcela 2". */
export function numeroParcela(p: { descricao: string; parcela: number | null; parcelas: number | null }): string {
  if (p.parcela !== null && p.parcelas !== null) return `${p.parcela} de ${p.parcelas}`;
  if (p.parcela !== null) return `Parcela ${p.parcela}`;
  const importada = / · parcela (\d+)$/.exec(p.descricao);
  return importada ? `Parcela ${importada[1]}` : 'Parcela';
}

/** Dentro de uma frase, sem repetir a palavra: "parcela 1 de 6", "parcela 2". */
export function nomeParcela(p: Parameters<typeof numeroParcela>[0]): string {
  return `parcela ${numeroParcela(p).replace(/^Parcela ?/, '')}`.trim();
}

export interface ParcelaFicha {
  id: string; descricao: string; parcela: number | null; parcelas: number | null; vencimento: string;
  valor: Centavos; valorPago: Centavos; pagoEm: string | null; grupoId: string | null;
  origem: string; vendaId: string | null; vendaNumero: number | null; itens: string | null;
}

export interface CrediarioDaFicha { chave: string; venda: { id: string; numero: number } | null; produto: string | null; parcelas: ParcelaFicha[] }

/** Produto da parcela importada: o texto antes de " · parcela N". */
const produtoImportado = (descricao: string) => descricao.replace(/ · parcela \d+$/, '').trim() || null;

/**
 * Agrupa as parcelas do cliente por crediário (a venda, ou o produto quando
 * veio do sistema anterior) e deixa só os crediários com parcela em aberto.
 */
export function agruparCrediarios(parcelas: ParcelaFicha[]): CrediarioDaFicha[] {
  const grupos = new Map<string, CrediarioDaFicha>();
  for (const p of parcelas) {
    const chave = p.grupoId ?? (p.vendaId ? `venda:${p.vendaId}` : `migracao:${produtoImportado(p.descricao) ?? ''}`);
    const g = grupos.get(chave) ?? {
      chave,
      venda: p.vendaId && p.vendaNumero !== null ? { id: p.vendaId, numero: p.vendaNumero } : null,
      produto: p.vendaId ? p.itens : produtoImportado(p.descricao),
      parcelas: [],
    };
    g.parcelas.push(p);
    grupos.set(chave, g);
  }
  const ordem = (p: ParcelaFicha) => `${p.vencimento}|${String(p.parcela ?? 0).padStart(4, '0')}`;
  return [...grupos.values()]
    .filter((g) => g.parcelas.some((p) => !p.pagoEm))
    .map((g) => ({ ...g, parcelas: [...g.parcelas].sort((a, b) => (ordem(a) < ordem(b) ? -1 : 1)) }))
    .sort((a, b) => (primeiraAberta(a)!.vencimento < primeiraAberta(b)!.vencimento ? -1 : 1));
}

export const primeiraAberta = (g: CrediarioDaFicha) => g.parcelas.find((p) => !p.pagoEm);

/** Como o crediário aparece na ficha: "VD 001240 · iPhone 11 64GB" ou "Sistema anterior · iPhone 11". */
export function rotuloCrediario(g: CrediarioDaFicha): string {
  const origem = g.venda ? `VD ${String(g.venda.numero).padStart(6, '0')}` : 'Sistema anterior';
  return g.produto ? `${origem} · ${g.produto}` : origem;
}

/** "1% ao mês + multa de 2%", como no protótipo. */
export function textoEncargos(multaBps: number, jurosMesBps: number): string {
  const formatar = (bps: number) => (bps % 100 === 0 ? String(bps / 100) : (bps / 100).toFixed(2).replace(/0$/, '').replace('.', ','));
  if (!multaBps && !jurosMesBps) return 'Sem multa nem juros';
  if (!multaBps) return `${formatar(jurosMesBps)}% ao mês`;
  if (!jurosMesBps) return `Multa de ${formatar(multaBps)}%`;
  return `${formatar(jurosMesBps)}% ao mês + multa de ${formatar(multaBps)}%`;
}
