import { formatarImei, formatarReais, type Centavos, type Checklist, type ItemChecklist } from '@gestorcell/core';
import { formatarPercentual } from '../formato.ts';

/** Textos da tela Vender (protótipo: PDV e Aparelho na troca). Nada aqui calcula a venda: isso é o `calcularVenda` do core. */

export type FormaDoPdv = 'pix' | 'credito' | 'debito' | 'dinheiro' | 'crediario' | 'dividir';

/** "IMEI 3548… · seminovo · bateria 89%" vira a etiqueta amarela (IMEI ou série) e o resto em texto. */
export function separarDetalhe(detalhe: string): { identificacao: string | null; resto: string } {
  const partes = detalhe.split(' · ');
  const primeira = partes[0] ?? '';
  const imei = /^IMEI (\d{15})$/.exec(primeira);
  const serie = /^Série (.+)$/.exec(primeira);
  if (imei) return { identificacao: formatarImei(imei[1]!), resto: partes.slice(1).join(' · ') };
  if (serie) return { identificacao: serie[1]!, resto: partes.slice(1).join(' · ') };
  return { identificacao: null, resto: detalhe };
}

/** IMEI digitado na troca: 15 dígitos ganham os espaços da etiqueta; série fica como veio. */
export function identificacaoDaTroca(texto: string): string {
  const t = texto.trim();
  const digitos = t.replace(/[\s.-]/g, '');
  return /^\d{15}$/.test(digitos) ? formatarImei(digitos) : t;
}

/** Linha embaixo do "Total a cobrar": itens, troca, desconto e taxa repassada (só o que existe). */
export function resumoDoTotal(v: { subtotal: Centavos; troca: Centavos; desconto: Centavos; taxaRepassada?: Centavos }): string {
  const partes = [`Itens ${formatarReais(v.subtotal)}`];
  if (v.troca > 0) partes.push(`troca − ${formatarReais(v.troca)}`);
  if (v.desconto > 0) partes.push(`desconto − ${formatarReais(v.desconto)}`);
  if (v.taxaRepassada) partes.push(`taxa do cartão + ${formatarReais(v.taxaRepassada)}`);
  return partes.join(' · ');
}

/** "Checklist 7/8": quantos itens da avaliação estão ok. */
export function contarChecklist(c: Checklist, itens: readonly Pick<ItemChecklist, 'chave'>[]): string {
  return `Checklist ${itens.filter((i) => c[i.chave]).length}/${itens.length}`;
}

interface AvaliacaoDaTroca {
  modeloTexto: string; imei: string; condicao: string; bateria: string; valorTexto: string; observacao: string;
  checklist: Record<string, boolean>;
}

/** A avaliação da troca mudou desde que o painel abriu? Espaço sobrando e item desmarcado de volta não contam. */
export function trocaMudou(antes: AvaliacaoDaTroca, agora: AvaliacaoDaTroca): boolean {
  const campos = ['modeloTexto', 'imei', 'condicao', 'bateria', 'valorTexto', 'observacao'] as const;
  if (campos.some((c) => antes[c].trim() !== agora[c].trim())) return true;
  return Object.keys({ ...antes.checklist, ...agora.checklist }).some((k) => (antes.checklist[k] === true) !== (agora.checklist[k] === true));
}

/**
 * Nota embaixo dos botões de pagamento. A taxa só aparece para quem vê custo e lucro
 * (a mesma regra da linha "Taxas" de antes).
 */
export function notaDaForma(f: {
  forma: FormaDoPdv | null;
  verTaxa: boolean;
  temCliente: boolean;
  taxa?: Centavos;
  taxaBps?: number;
  parcelas?: number;
  maquininha?: string;
  /** "Repassar a taxa para o cliente" marcada. */
  repassada?: boolean;
}): string {
  const naMaquininha = f.maquininha ? ` na maquininha ${f.maquininha}` : '';
  const taxa = f.verTaxa && f.taxa !== undefined && f.taxaBps !== undefined
    ? `taxa da maquininha ${formatarReais(f.taxa)} (${formatarPercentual(f.taxaBps)}), ${f.repassada ? 'paga pelo cliente' : 'já descontada do lucro'}`
    : null;
  switch (f.forma) {
    case null: return 'Escolha como o cliente paga.';
    case 'pix': return 'Confira o Pix recebido no app do banco antes de finalizar.';
    case 'dinheiro': return 'Informe o valor recebido para calcular o troco.';
    case 'crediario': return f.temCliente ? 'Fica no nome do cliente, em parcelas mensais.' : 'Escolha o cliente: o crediário fica no nome dele.';
    case 'dividir': return 'Combine formas: por exemplo, uma parte no Pix e o resto no cartão.';
    case 'debito': return taxa ? `Débito: ${taxa}.` : `Débito${naMaquininha}.`;
    case 'credito': {
      const vezes = !f.parcelas || f.parcelas <= 1 ? 'à vista' : `em ${f.parcelas}x`;
      return taxa ? `Crédito ${vezes}: ${taxa}.` : `Crédito ${vezes}${naMaquininha}.`;
    }
  }
}

/**
 * Linha embaixo de "Repassar a taxa para o cliente". `recebe` só vem para quem vê custo e lucro;
 * no pagamento dividido (`dividido`) diz quanto passar na maquininha.
 */
export function textoRepasse(r: { marcada: boolean; cobrado: Centavos; acrescimo: Centavos; recebe?: Centavos; dividido: boolean }): string {
  if (!r.marcada) return `Marcando, o cliente paga ${formatarReais(r.acrescimo)} a mais.`;
  if (r.dividido) return `Passe ${formatarReais(r.cobrado)} na maquininha: ${formatarReais(r.acrescimo)} a mais.`;
  const mais = `O cliente paga ${formatarReais(r.acrescimo)} a mais.`;
  return r.recebe === undefined ? mais : `${mais} A loja recebe ${formatarReais(r.recebe)}.`;
}

/** Onde se resolve o que falta para finalizar. */
export type FaltaNaVenda = 'preco' | 'desconto' | 'troca' | 'imei' | 'cliente' | 'pagamento' | 'limite';

interface BarraDaVenda {
  rotulo: string;
  valor: string;
  aviso: string | null;
}

/**
 * Barra fixa do Vender no celular: "Cobrar" enquanto não há forma de pagamento,
 * "Ver o que falta" com pendência e "Finalizar venda" quando a venda fecha.
 * `pendencias` vem em ordem de importância; a primeira é a que aparece.
 */
export function barraDaVenda(v: {
  /** Total a cobrar; null quando não há item ou o preço não vale. */
  total: Centavos | null;
  escolheu: boolean;
  /** Formas com valor, já com as parcelas: "Pix", "Crédito 3x". */
  formas: readonly string[];
  restante: Centavos;
  troco: Centavos;
  pronta: boolean;
  pendencias: readonly ({ onde: FaltaNaVenda; aviso: string } | null)[];
}): BarraDaVenda & ({ modo: 'cobrar' | 'finalizar' } | { modo: 'falta'; onde: FaltaNaVenda }) {
  const total = v.total === null ? '—' : formatarReais(v.total);
  // a troca (ou o brinde) pode cobrir tudo: aí não há forma para escolher
  if (v.total === null ? !v.escolheu : !v.escolheu && v.total > 0) return { modo: 'cobrar', rotulo: 'Total', valor: total, aviso: null };
  const formas = v.formas.length === 0 ? 'Total' : v.formas.length === 1 ? v.formas[0]! : `${v.formas.length} formas`;
  const texto = v.restante > 0 ? { rotulo: 'Falta', valor: formatarReais(v.restante) }
    : v.troco > 0 ? { rotulo: `${formas} · ${total}`, valor: `Troco ${formatarReais(v.troco)}` }
      : { rotulo: formas, valor: total };
  if (v.pronta) return { modo: 'finalizar', ...texto, aviso: null };
  const pendencia = v.pendencias.find((p) => p !== null);
  return { modo: 'falta', ...texto, aviso: pendencia?.aviso ?? null, onde: pendencia?.onde ?? 'pagamento' };
}
