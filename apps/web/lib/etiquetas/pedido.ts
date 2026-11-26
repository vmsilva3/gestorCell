// O que imprimir, lido do endereço: ?a=<id>&a=<id> (aparelhos),
// ?p_<id>=<quantidade> (produtos), ?entrada=<número>, ?formato=a4|termica.
// Puro e com limite, para ninguém pedir milhares de etiquetas por engano.

export type FormatoEtiqueta = 'a4' | 'termica';
export const MAX_ETIQUETAS = 300;

export const FORMATOS: Record<FormatoEtiqueta, { rotulo: string; ajuda: string }> = {
  a4: { rotulo: 'Folha A4 (3 colunas)', ajuda: 'Etiqueta adesiva 66,7 × 25,4 mm, 30 por folha (padrão 6180).' },
  termica: { rotulo: 'Térmica 50 × 30 mm', ajuda: 'Uma etiqueta por vez, em impressora térmica.' },
};

export interface PedidoEtiquetas {
  aparelhos: string[];
  produtos: { id: string; quantidade: number }[];
  entrada: number | null;
  formato: FormatoEtiqueta;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Params = Record<string, string | string[] | undefined>;
const lista = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []);

export function lerPedido(p: Params): PedidoEtiquetas {
  const aparelhos = [...new Set(lista(p.a).filter((x) => UUID.test(x)))].slice(0, MAX_ETIQUETAS);
  let restante = MAX_ETIQUETAS - aparelhos.length;
  const produtos: PedidoEtiquetas['produtos'] = [];
  for (const [chave, valor] of Object.entries(p)) {
    const id = chave.startsWith('p_') ? chave.slice(2) : '';
    const q = Number.parseInt(lista(valor)[0] ?? '', 10);
    if (!UUID.test(id) || !Number.isSafeInteger(q) || q < 1 || restante <= 0) continue;
    const quantidade = Math.min(q, restante);
    produtos.push({ id, quantidade });
    restante -= quantidade;
  }
  const n = Number.parseInt(lista(p.entrada)[0] ?? '', 10);
  return {
    aparelhos,
    produtos,
    entrada: Number.isSafeInteger(n) && n > 0 ? n : null,
    formato: lista(p.formato)[0] === 'termica' ? 'termica' : 'a4',
  };
}

export function pedidoVazio(p: PedidoEtiquetas): boolean {
  return p.aparelhos.length === 0 && p.produtos.length === 0 && p.entrada === null;
}
