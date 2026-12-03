// O que imprimir, lido do endereço: ?a=<id>&a=<id> (aparelhos),
// ?p_<id>=<quantidade> (produtos), ?entrada=<número>, ?modelo=<id> (modelo
// dos aparelhos), ?modelo_p=<id> (modelo dos produtos). ?teste=1 com uso,
// tamanho, campos e parcelas imprime uma etiqueta de exemplo do modelo que
// está na tela, sem salvar. Puro e com limite, para ninguém pedir milhares de
// etiquetas por engano.
import { validarModeloEtiqueta, type ModeloEtiqueta } from '@gestorcell/core';

export const MAX_ETIQUETAS = 300;

export interface PedidoEtiquetas {
  aparelhos: string[];
  produtos: { id: string; quantidade: number }[];
  entrada: number | null;
  modelo: string | null;
  modeloProduto: string | null;
  /** Etiqueta de exemplo com o modelo da tela (Imprimir teste). */
  teste: Omit<ModeloEtiqueta, 'padrao'> | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Params = Record<string, string | string[] | undefined>;
const lista = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []);
const id = (v: string | string[] | undefined) => {
  const x = lista(v)[0] ?? '';
  return UUID.test(x) ? x : null;
};

function lerTeste(p: Params): PedidoEtiquetas['teste'] {
  if (lista(p.teste)[0] !== '1') return null;
  try {
    return validarModeloEtiqueta({ nome: 'Teste', uso: lista(p.uso)[0], tamanho: lista(p.tamanho)[0], campos: lista(p.campos), parcelas: lista(p.parcelas)[0] ?? '10', copias: '1' });
  } catch {
    return null;
  }
}

export function lerPedido(p: Params): PedidoEtiquetas {
  const aparelhos = [...new Set(lista(p.a).filter((x) => UUID.test(x)))].slice(0, MAX_ETIQUETAS);
  let restante = MAX_ETIQUETAS - aparelhos.length;
  const produtos: PedidoEtiquetas['produtos'] = [];
  for (const [chave, valor] of Object.entries(p)) {
    const pid = chave.startsWith('p_') ? chave.slice(2) : '';
    const q = Number.parseInt(lista(valor)[0] ?? '', 10);
    if (!UUID.test(pid) || !Number.isSafeInteger(q) || q < 1 || restante <= 0) continue;
    const quantidade = Math.min(q, restante);
    produtos.push({ id: pid, quantidade });
    restante -= quantidade;
  }
  const n = Number.parseInt(lista(p.entrada)[0] ?? '', 10);
  return {
    aparelhos,
    produtos,
    entrada: Number.isSafeInteger(n) && n > 0 ? n : null,
    modelo: id(p.modelo),
    modeloProduto: id(p.modelo_p),
    teste: lerTeste(p),
  };
}

export function pedidoVazio(p: PedidoEtiquetas): boolean {
  return p.aparelhos.length === 0 && p.produtos.length === 0 && p.entrada === null && p.teste === null;
}

/** Endereço do "Imprimir teste" para o modelo que está na tela. */
export function enderecoTeste(m: Pick<ModeloEtiqueta, 'uso' | 'tamanho' | 'campos' | 'parcelas'>): string {
  const q = new URLSearchParams({ teste: '1', uso: m.uso, tamanho: m.tamanho, parcelas: String(m.parcelas) });
  for (const c of m.campos) q.append('campos', c);
  return `/etiquetas?${q.toString()}`;
}
