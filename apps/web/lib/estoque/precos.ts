// Regras de tela da mudança de preço de vários aparelhos. Puras: servem à
// tela (prévia) e ao servidor, que lê de novo o que veio do navegador.
import {
  calcularPrecoNovo, ErroDominio, garantirMudancaPreco, lerPercentual, lerReais, MAX_MUDAR_PRECOS, type Centavos, type MudancaPreco,
} from '@gestorcell/core';

export interface AparelhoParaMudar {
  id: string;
  nome: string;
  imei1: string | null;
  serial: string | null;
  condicao: string;
  preco: Centavos | null;
  /** Custo + custo extra. null quando o perfil não pode ver custo: aí a tela também não avisa "abaixo do custo". */
  custoTotal: Centavos | null;
}

/** O preço que a pessoa viu ao conferir vai junto: se mudou, nada é salvo. */
export interface ItemDoPedido { id: string; precoDe: Centavos | null }
export interface PedidoPrecos { itens: ItemDoPedido[]; mudanca: MudancaPreco }

export type TipoMudanca = MudancaPreco['tipo'];
export type UnidadeMudanca = 'reais' | 'percentual';

export function lerMudancaDigitada(tipo: TipoMudanca, unidade: UnidadeMudanca, texto: string): MudancaPreco {
  if (!texto.trim()) throw new ErroDominio('MUDANCA_VAZIA', tipo === 'fixo' ? 'Informe o preço novo.' : 'Informe quanto mudar.');
  if (tipo === 'fixo') return garantirMudancaPreco({ tipo, valor: lerReais(texto) });
  return garantirMudancaPreco({ tipo, unidade, valor: unidade === 'reais' ? lerReais(texto) : lerPercentual(texto, 'porcentagem') });
}

export interface LinhaPrevia extends AparelhoParaMudar { novo: Centavos; abaixoDoCusto: boolean }

export interface Previa {
  /** Só os que mudam, com os abaixo do custo primeiro. */
  linhas: LinhaPrevia[];
  abaixoDoCusto: number;
  semPreco: number;
  iguais: number;
}

export function montarPrevia(aparelhos: readonly AparelhoParaMudar[], m: MudancaPreco): Previa {
  const previa: Previa = { linhas: [], abaixoDoCusto: 0, semPreco: 0, iguais: 0 };
  const zerados: string[] = [];
  for (const a of aparelhos) {
    const novo = calcularPrecoNovo(a.preco, m);
    if (novo === null) previa.semPreco++;
    else if (novo <= 0) zerados.push(a.nome);
    else if (novo === a.preco) previa.iguais++;
    else previa.linhas.push({ ...a, novo, abaixoDoCusto: a.custoTotal !== null && novo < a.custoTotal });
  }
  if (zerados.length) {
    throw new ErroDominio('PRECO_INVALIDO', zerados.length === 1
      ? `${zerados[0]} ficaria com preço zero ou negativo. Use um valor menor ou tire esse aparelho.`
      : `${zerados.length} aparelhos ficariam com preço zero ou negativo. Use um valor menor ou tire esses aparelhos.`);
  }
  if (!previa.linhas.length) {
    throw new ErroDominio('NADA_MUDA', previa.semPreco && !previa.iguais
      ? 'Os aparelhos escolhidos estão sem preço. Use "Preço fixo".' : 'Nenhum preço muda com esse valor.');
  }
  previa.linhas.sort((a, b) => Number(b.abaixoDoCusto) - Number(a.abaixoDoCusto));
  previa.abaixoDoCusto = previa.linhas.filter((l) => l.abaixoDoCusto).length;
  return previa;
}

/** "2 sem preço ficam de fora. 1 já está com esse preço." */
export function avisoDaPrevia(p: Pick<Previa, 'semPreco' | 'iguais'>): string | null {
  const frases = [
    p.semPreco ? `${p.semPreco} sem preço ${p.semPreco === 1 ? 'fica' : 'ficam'} de fora: use "Preço fixo" para dar preço.` : '',
    p.iguais ? `${p.iguais} não ${p.iguais === 1 ? 'muda' : 'mudam'} de preço.` : '',
  ].filter(Boolean);
  return frases.length ? frases.join(' ') : null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const objeto = (v: unknown): Record<string, unknown> => (v !== null && typeof v === 'object' ? (v as Record<string, unknown>) : {});
const invalido = () => new ErroDominio('PEDIDO_INVALIDO', 'Não entendi a mudança de preços. Atualize a página e tente de novo.');

function lerMudanca(bruto: unknown): MudancaPreco {
  const { tipo, unidade, valor } = objeto(bruto);
  if (typeof valor !== 'number') throw invalido();
  if (tipo === 'fixo') return garantirMudancaPreco({ tipo, valor });
  if ((tipo === 'baixar' || tipo === 'aumentar') && (unidade === 'reais' || unidade === 'percentual')) return garantirMudancaPreco({ tipo, unidade, valor });
  throw invalido();
}

export function lerPedidoPrecos(bruto: unknown): PedidoPrecos {
  const { itens, mudanca } = objeto(bruto);
  if (!Array.isArray(itens)) throw invalido();
  if (!itens.length) throw new ErroDominio('NENHUM_APARELHO', 'Escolha pelo menos um aparelho.');
  if (itens.length > MAX_MUDAR_PRECOS) throw new ErroDominio('APARELHOS_DEMAIS', `Mude no máximo ${MAX_MUDAR_PRECOS} aparelhos por vez.`);
  const lidos = itens.map((i): ItemDoPedido => {
    const { id, precoDe } = objeto(i);
    if (typeof id !== 'string' || !UUID.test(id)) throw invalido();
    if (precoDe !== null && !(typeof precoDe === 'number' && Number.isSafeInteger(precoDe))) throw invalido();
    return { id: id.toLowerCase(), precoDe };
  });
  if (new Set(lidos.map((i) => i.id)).size !== lidos.length) throw invalido();
  return { itens: lidos, mudanca: lerMudanca(mudanca) };
}
