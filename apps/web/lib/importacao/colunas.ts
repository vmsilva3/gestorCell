// Cabeçalho e colunas de uma planilha, para qualquer importação. Puro.
import type { Tabela } from './tabela.ts';

/** Minúsculas, sem acento, só letras e números separados por um espaço; "128GB" → "128 gb". */
export function normalizar(s: string): string {
  return s
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/(\d)(gb|tb)\b/g, '$1 $2')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** [campo, nomes exatos, trechos]. A ordem decide quem fica com a coluna quando dois servem. */
export type Sinonimos<C extends string> = readonly (readonly [C, readonly string[], readonly string[]])[];

export type Mapa<C extends string> = Record<C, number | null>;

export interface Leitura {
  /** Índice da linha de cabeçalho, ou -1 quando a planilha não tem. */
  linhaCabecalho: number;
  cabecalhos: string[];
  dados: string[][];
}

function campoDoCabecalho<C extends string>(c: string, livres: Set<C>, sin: Sinonimos<C>): C | null {
  const n = normalizar(c);
  if (!n) return null;
  for (const [campo, exatos] of sin) if (livres.has(campo) && exatos.includes(n)) return campo;
  for (const [campo, , trechos] of sin) if (livres.has(campo) && trechos.some((t) => ` ${n} `.includes(` ${t}`))) return campo;
  return null;
}

function pontosDeCabecalho<C extends string>(linha: string[], sin: Sinonimos<C>): number {
  const livres = new Set<C>(sin.map(([c]) => c));
  let n = 0;
  for (const c of linha) {
    const campo = campoDoCabecalho(c, livres, sin);
    if (campo) { livres.delete(campo); n++; }
  }
  return n;
}

/** Acha o cabeçalho nas 10 primeiras linhas (planilha de fornecedor costuma ter título antes). */
export function separarCabecalho<C extends string>(t: Tabela, sin: Sinonimos<C>): Leitura {
  let melhor = -1;
  let pontos = 0;
  for (let i = 0; i < Math.min(10, t.length); i++) {
    const p = pontosDeCabecalho(t[i]!, sin);
    if (p > pontos) { pontos = p; melhor = i; }
  }
  const largura = Math.max(0, ...t.map((l) => l.length));
  const letra = (i: number) => (i < 26 ? String.fromCharCode(65 + i) : `A${String.fromCharCode(65 + i - 26)}`);
  const cabecalhos = Array.from({ length: largura }, (_, i) =>
    (melhor >= 0 ? t[melhor]![i]?.trim() : '') || `Coluna ${letra(i)}`);
  const dados = t.slice(melhor + 1).filter((l) => l.some((c) => c.trim() !== ''));
  return { linhaCabecalho: melhor, cabecalhos, dados };
}

/** Sugere as colunas: primeiro o mapa salvo, depois o nome do cabeçalho. Devolve também as colunas já usadas. */
export function sugerirColunas<C extends string>(
  l: Leitura, campos: readonly C[], sin: Sinonimos<C>, salvo: Partial<Record<C, string>> | null,
): { mapa: Mapa<C>; usadas: Set<number> } {
  const mapa = Object.fromEntries(campos.map((c) => [c, null])) as Mapa<C>;
  const usadas = new Set<number>();
  const normais = l.cabecalhos.map(normalizar);
  if (salvo) {
    for (const campo of campos) {
      const alvo = salvo[campo];
      const i = alvo ? normais.indexOf(alvo) : -1;
      if (i >= 0 && !usadas.has(i)) { mapa[campo] = i; usadas.add(i); }
    }
  }
  if (l.linhaCabecalho >= 0) {
    const livres = new Set(campos.filter((c) => mapa[c] === null));
    l.cabecalhos.forEach((c, i) => {
      if (usadas.has(i)) return;
      const campo = campoDoCabecalho(c, livres, sin);
      if (campo) { mapa[campo] = i; usadas.add(i); livres.delete(campo); }
    });
  }
  return { mapa, usadas };
}

/** O que guardar do mapa atual (cabeçalhos normalizados). Sem cabeçalho não há o que lembrar. */
export function mapaParaSalvar<C extends string>(l: Leitura, campos: readonly C[], mapa: Mapa<C>): Partial<Record<C, string>> {
  const r: Partial<Record<C, string>> = {};
  for (const campo of campos) {
    const i = mapa[campo];
    if (i !== null && l.linhaCabecalho >= 0) {
      const n = normalizar(l.cabecalhos[i] ?? '');
      if (n) r[campo] = n;
    }
  }
  return r;
}

/** "R$ 3.500,00", "3500.5", "3,500.50" → texto que lerReais entende ("3.500,00", "3500,5", "3500,50"). */
export function dinheiroDaPlanilha(t: string): string {
  const s = t.replace(/r\$|us\$|\$/gi, '').replace(/\s/g, '');
  if (/^-?\d+\.\d{1,2}$/.test(s)) return s.replace('.', ',');
  if (/^-?\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(s)) return s.replace(/,/g, '').replace('.', ',');
  return s;
}
