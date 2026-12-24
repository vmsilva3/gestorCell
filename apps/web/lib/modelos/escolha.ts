// Escolher o modelo em três toques: modelo, capacidade e cor. Puro, para testar.
// O que a tela guarda continua sendo o texto ("iPhone 13 128 GB Estelar"), que
// já vai no rascunho, na venda em espera e na OS; daqui sai só como lê e monta.
import { nomeAparelho } from '../formato.ts';

export interface ModeloCatalogo { id: string; nome: string; capacidadeGb: number | null; cor: string | null }
export interface Familia { nome: string; variantes: ModeloCatalogo[] }

/** undefined: falta escolher. null: não tem ou, na OS, "Não sei". */
export interface Escolha { familia: Familia; capacidade: number | null | undefined; cor: string | null | undefined }

/** No estoque só vale o que existe no catálogo; a OS aceita "Não sei". */
export type ModoEscolha = 'estoque' | 'os';

export const rotuloModelo = (m: Pick<ModeloCatalogo, 'nome' | 'capacidadeGb' | 'cor'>): string =>
  nomeAparelho({ nome: m.nome, capacidade_gb: m.capacidadeGb, cor: m.cor });

export const rotuloCapacidade = (gb: number): string => nomeAparelho({ nome: '', capacidade_gb: gb, cor: null }).trim();

/** Sem acento, sem maiúscula e com "128GB" igual a "128 GB". */
const normal = (s: string): string =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/(\d)(gb|tb)\b/g, '$1 $2').replace(/\s+/g, ' ').trim();

export function agruparModelos(modelos: readonly ModeloCatalogo[]): Familia[] {
  const grupos = new Map<string, Familia>();
  for (const m of modelos) {
    const chave = normal(m.nome);
    const g = grupos.get(chave);
    if (g) g.variantes.push(m); else grupos.set(chave, { nome: m.nome, variantes: [m] });
  }
  return [...grupos.values()];
}

const unicos = <T,>(xs: T[]): T[] => [...new Set(xs)];

export function capacidadesDe(f: Familia): (number | null)[] {
  return unicos(f.variantes.map((v) => v.capacidadeGb)).sort((a, b) => (a ?? 0) - (b ?? 0));
}

/** Cores daquela capacidade; sem capacidade escolhida (ou "Não sei"), as do modelo todo. */
export function coresDe(f: Familia, capacidade: Escolha['capacidade']): (string | null)[] {
  const daCapacidade = f.variantes.filter((v) => v.capacidadeGb === capacidade);
  return unicos((daCapacidade.length > 0 ? daCapacidade : f.variantes).map((v) => v.cor));
}

export function textoDaEscolha(e: Escolha): string {
  const exata = e.familia.variantes.find((v) => v.capacidadeGb === (e.capacidade ?? null) && v.cor === (e.cor ?? null));
  return rotuloModelo(exata ?? { nome: e.familia.nome, capacidadeGb: e.capacidade ?? null, cor: e.cor ?? null });
}

export const escolhaCompleta = (e: Escolha): boolean => e.capacidade !== undefined && e.cor !== undefined;

/** Junta o toque ao que já estava marcado: opção única entra sozinha e cor que não existe na capacidade nova sai. */
export function escolher(e: Escolha, toque: Partial<Pick<Escolha, 'capacidade' | 'cor'>>, modo: ModoEscolha): Escolha {
  const r: Escolha = { ...e, ...toque };
  const capacidades = capacidadesDe(r.familia);
  if (capacidades.length === 1) r.capacidade = capacidades[0];
  else if (r.capacidade === null && modo === 'estoque' && !capacidades.includes(null)) r.capacidade = undefined;
  const cores = coresDe(r.familia, r.capacidade);
  if (cores.length === 1) r.cor = cores[0];
  else if (r.cor !== undefined && !cores.includes(r.cor) && !(r.cor === null && modo === 'os')) r.cor = undefined;
  return r;
}

export const comecar = (familia: Familia, modo: ModoEscolha): Escolha => escolher({ familia, capacidade: undefined, cor: undefined }, {}, modo);

/**
 * Lê o texto guardado ou digitado: "iPhone 13", "iPhone 13 128GB", "iPhone 13 Azul"
 * ou o nome inteiro. null quando não é um modelo do catálogo.
 */
export function lerEscolha(familias: readonly Familia[], texto: string): Escolha | null {
  const t = normal(texto);
  if (!t) return null;
  const candidatas = familias
    .filter((f) => t === normal(f.nome) || t.startsWith(`${normal(f.nome)} `))
    .sort((a, b) => b.nome.length - a.nome.length);
  for (const familia of candidatas) {
    const exata = familia.variantes.find((v) => normal(rotuloModelo(v)) === t);
    // sem cor ou sem capacidade no texto só está decidido se o catálogo tem essa opção
    if (exata) return { familia, capacidade: exata.capacidadeGb, cor: exata.cor };
    const resto = t.slice(normal(familia.nome).length).trim();
    if (!resto) return { familia, capacidade: undefined, cor: undefined };
    for (const c of [undefined, ...capacidadesDe(familia).filter((x) => x !== null)]) {
      const parte = c === undefined ? '' : normal(rotuloCapacidade(c));
      if (parte && parte === resto) return { familia, capacidade: c, cor: undefined };
      const cor = coresDe(familia, c).find((k) => k !== null && `${parte} ${normal(k)}`.trim() === resto);
      if (cor) return { familia, capacidade: c, cor };
    }
  }
  return null;
}

export interface Sugestao { rotulo: string; escolha: Escolha }
const MAXIMO = 8;

/**
 * O que aparece ao digitar: os modelos; se nenhum bate ("13 128 est"), as opções
 * inteiras. `mais` diz se sobrou algo além do limite.
 */
export function sugerirModelos(familias: readonly Familia[], texto: string, modo: ModoEscolha): { itens: Sugestao[]; mais: boolean } {
  const termos = normal(texto).split(' ').filter(Boolean);
  if (termos.length === 0 || normal(texto).length < 2) return { itens: [], mais: false };
  const bate = (nome: string) => {
    const palavras = normal(nome).split(/[\s()-]+/).concat(normal(nome).split(' '));
    return termos.every((t) => palavras.some((p) => p.startsWith(t)));
  };
  let itens: Sugestao[] = familias.filter((f) => bate(f.nome)).map((f) => ({ rotulo: f.nome, escolha: comecar(f, modo) }));
  if (itens.length === 0) {
    itens = familias.flatMap((familia) => familia.variantes.filter((v) => bate(rotuloModelo(v)))
      .map((v) => ({ rotulo: rotuloModelo(v), escolha: { familia, capacidade: v.capacidadeGb, cor: v.cor } })));
  }
  return { itens: itens.slice(0, MAXIMO), mais: itens.length > MAXIMO };
}

/** O que falta escolher, para o aviso embaixo do campo. */
export function faltaNaEscolha(e: Escolha): string {
  if (escolhaCompleta(e)) return '';
  const falta = [e.capacidade === undefined ? 'a capacidade' : '', e.cor === undefined ? 'a cor' : ''].filter(Boolean);
  return `Falta escolher ${falta.join(' e ')}.`;
}
