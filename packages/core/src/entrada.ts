import { type Centavos, type PontosBase, garantirCentavos, ratear, somar } from './dinheiro.ts';
import { ErroDominio } from './erros.ts';
import { validarImei, normalizarSerial } from './imei.ts';
import { precoSugerido } from './precificacao.ts';

export const CONDICOES = ['lacrado', 'seminovo', 'usado'] as const;
export type Condicao = (typeof CONDICOES)[number];

export interface ItemEntradaInformado {
  modeloId: string;
  imei1?: string;
  imei2?: string;
  serial?: string;
  condicao: Condicao;
  /** Saúde da bateria em %, quando se aplica. */
  bateria?: number;
  /** Custo unitário em centavos de reais, ou em centavos de dólar se `moeda` = 'USD'. */
  custo: Centavos;
  precoVenda?: Centavos;
}

export interface EntradaInformada {
  moeda: 'BRL' | 'USD';
  /** Reais por dólar com 4 casas, em inteiro: 5,4321 → 54321. Obrigatória em USD. */
  cotacao4?: number;
  /** Frete, taxas e outros custos da entrada, em reais, rateados pelo custo. */
  custosExtras: Centavos;
  /** Margem para sugerir preço quando o item não tem preço informado (vale para todos os itens). */
  margemAlvo?: PontosBase;
  /** Sem `margemAlvo`: a margem-alvo da loja para cada condição (Configurações). */
  margemPorCondicao?: Readonly<Record<Condicao, PontosBase>>;
  /**
   * Aceita aparelho sem IMEI nem número de série ("IMEI pendente"): entra no
   * estoque, mas só pode ser vendido depois de informar o IMEI (o banco trava).
   * Para quem migra de planilha ou caderno sem os IMEIs anotados.
   */
  aceitarSemIdentificacao?: boolean;
  itens: readonly ItemEntradaInformado[];
}

export interface ItemEntradaCalculado {
  modeloId: string;
  imei1: string | null;
  imei2: string | null;
  serial: string | null;
  condicao: Condicao;
  bateria: number | null;
  /** Custo unitário em reais (já convertido). */
  custo: Centavos;
  /** Parte dos custos extras que cabe a este item. */
  custoExtra: Centavos;
  custoTotal: Centavos;
  precoVenda: Centavos | null;
}

export interface EntradaCalculada {
  itens: ItemEntradaCalculado[];
  totalItens: Centavos;
  custosExtras: Centavos;
  /** Valor da conta a pagar ao fornecedor (itens + extras). */
  total: Centavos;
}

export interface ProblemaLinha {
  linha: number;
  campo: string;
  codigo: string;
  mensagem: string;
  /** Endereço que resolve o problema (ex.: a ficha do aparelho que já está no estoque). */
  link?: string;
}

export class EntradaInvalida extends ErroDominio {
  readonly problemas: readonly ProblemaLinha[];
  constructor(problemas: readonly ProblemaLinha[]) {
    super('ENTRADA_INVALIDA', `A entrada tem ${problemas.length} problema(s) para corrigir.`);
    this.name = 'EntradaInvalida';
    this.problemas = problemas;
  }
}

function converter(custo: Centavos, moeda: 'BRL' | 'USD', cotacao4?: number): Centavos {
  if (moeda === 'BRL') return custo;
  // centavos de dólar × (reais/dólar × 10⁴) / 10⁴, arredondado
  return Math.round((custo * (cotacao4 as number)) / 10_000);
}

/**
 * Valida e calcula uma entrada de aparelhos de uma vez: IMEIs, duplicados na
 * própria lista, conversão de dólar, rateio dos custos extras e preço sugerido.
 * Junta todos os problemas antes de falhar, para a tela mostrar tudo de uma vez.
 */
export function calcularEntrada(entrada: EntradaInformada): EntradaCalculada {
  const problemas: ProblemaLinha[] = [];
  if (entrada.itens.length === 0) {
    throw new EntradaInvalida([{ linha: 0, campo: 'itens', codigo: 'ENTRADA_VAZIA', mensagem: 'Adicione pelo menos um aparelho.' }]);
  }
  if (entrada.moeda === 'USD' && (!Number.isInteger(entrada.cotacao4) || (entrada.cotacao4 ?? 0) <= 0)) {
    problemas.push({ linha: 0, campo: 'cotacao', codigo: 'COTACAO_INVALIDA', mensagem: 'Informe a cotação do dólar.' });
  }
  if (!Number.isSafeInteger(entrada.custosExtras) || entrada.custosExtras < 0) {
    problemas.push({ linha: 0, campo: 'custosExtras', codigo: 'VALOR_NEGATIVO', mensagem: 'Os custos extras não podem ser negativos.' });
  }

  const vistos = new Map<string, number>();
  const parciais = entrada.itens.map((item, i) => {
    const linha = i + 1;
    const ids: { imei1: string | null; imei2: string | null; serial: string | null } = { imei1: null, imei2: null, serial: null };
    for (const campo of ['imei1', 'imei2'] as const) {
      const bruto = item[campo];
      if (bruto === undefined || bruto.trim() === '') continue;
      const r = validarImei(bruto);
      if (r.ok) ids[campo] = r.imei;
      else problemas.push({ linha, campo, codigo: r.codigo, mensagem: r.mensagem });
    }
    if (item.serial !== undefined && item.serial.trim() !== '') {
      try {
        ids.serial = normalizarSerial(item.serial);
      } catch (e) {
        if (!(e instanceof ErroDominio)) throw e;
        problemas.push({ linha, campo: 'serial', codigo: e.codigo, mensagem: e.message });
      }
    }
    const temIdentificador = ids.imei1 !== null || ids.serial !== null;
    const informouAlgum = Boolean(item.imei1?.trim() || item.serial?.trim());
    if (!temIdentificador && !informouAlgum && !entrada.aceitarSemIdentificacao) {
      problemas.push({ linha, campo: 'imei1', codigo: 'SEM_IDENTIFICADOR', mensagem: 'Informe o IMEI ou o número de série, ou marque "Aceitar aparelho sem IMEI".' });
    }
    if (ids.imei1 !== null && ids.imei1 === ids.imei2) {
      problemas.push({ linha, campo: 'imei2', codigo: 'IMEI_REPETIDO', mensagem: 'O IMEI 2 está igual ao IMEI 1.' });
    }
    for (const [campo, valor] of Object.entries(ids)) {
      if (valor === null || (campo === 'imei2' && valor === ids.imei1)) continue;
      const outra = vistos.get(valor);
      if (outra !== undefined && outra !== linha) {
        problemas.push({ linha, campo, codigo: 'DUPLICADO_NA_LISTA', mensagem: `Repetido na linha ${outra}.` });
      } else {
        vistos.set(valor, linha);
      }
    }
    if (item.bateria !== undefined && (!Number.isInteger(item.bateria) || item.bateria < 0 || item.bateria > 100)) {
      problemas.push({ linha, campo: 'bateria', codigo: 'BATERIA_INVALIDA', mensagem: 'A bateria vai de 0 a 100%.' });
    }
    if (!Number.isSafeInteger(item.custo) || item.custo < 0) {
      problemas.push({ linha, campo: 'custo', codigo: 'CUSTO_INVALIDO', mensagem: 'Informe o custo do aparelho.' });
    }
    if (item.precoVenda !== undefined && (!Number.isSafeInteger(item.precoVenda) || item.precoVenda < 0)) {
      problemas.push({ linha, campo: 'precoVenda', codigo: 'PRECO_INVALIDO', mensagem: 'O preço de venda não pode ser negativo.' });
    }
    if (!item.modeloId) {
      problemas.push({ linha, campo: 'modeloId', codigo: 'SEM_MODELO', mensagem: 'Escolha o modelo do catálogo.' });
    }
    return { item, ids };
  });

  if (problemas.length > 0) throw new EntradaInvalida(problemas);

  const custos = parciais.map(({ item }) => garantirCentavos(converter(item.custo, entrada.moeda, entrada.cotacao4), 'custo'));
  const extras = ratear(entrada.custosExtras, custos);
  const itens = parciais.map(({ item, ids }, i): ItemEntradaCalculado => {
    const custo = custos[i] as Centavos;
    const custoExtra = extras[i] as Centavos;
    const custoTotal = custo + custoExtra;
    let precoVenda: Centavos | null = item.precoVenda ?? null;
    const margem = entrada.margemAlvo ?? entrada.margemPorCondicao?.[item.condicao];
    if (precoVenda === null && margem !== undefined) precoVenda = precoSugerido(custoTotal, margem);
    return {
      modeloId: item.modeloId,
      ...ids,
      condicao: item.condicao,
      bateria: item.bateria ?? null,
      custo,
      custoExtra,
      custoTotal,
      precoVenda,
    };
  });
  const totalItens = somar(custos);
  return { itens, totalItens, custosExtras: entrada.custosExtras, total: totalItens + entrada.custosExtras };
}
