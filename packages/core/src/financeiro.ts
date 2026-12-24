import { garantirCentavos, lerReais, ratear, type Centavos } from './dinheiro.ts';
import { ErroDominio } from './erros.ts';
import type { DataISO } from './garantia.ts';

/**
 * Contas a pagar e a receber. Lançamento manual pode ser único, parcelado
 * (o valor é dividido) ou recorrente (o mesmo valor todo mês). A baixa pode
 * ser parcial; a conta fica paga quando a soma das baixas chega ao valor.
 */
export type TipoLancamento = 'pagar' | 'receber';
export type Natureza = 'fixa' | 'variavel';

export const ROTULO_TIPO_LANCAMENTO: Readonly<Record<TipoLancamento, string>> = { pagar: 'A pagar', receber: 'A receber' };
export const ROTULO_NATUREZA: Readonly<Record<Natureza, string>> = { fixa: 'Fixa', variavel: 'Variável' };

/** Sugestões do plano de contas simples (a loja pode digitar outra). */
export const CATEGORIAS_SUGERIDAS: readonly { nome: string; natureza: Natureza; tipo: TipoLancamento }[] = [
  { nome: 'Aluguel', natureza: 'fixa', tipo: 'pagar' },
  { nome: 'Energia e água', natureza: 'fixa', tipo: 'pagar' },
  { nome: 'Internet e telefone', natureza: 'fixa', tipo: 'pagar' },
  { nome: 'Sistema e assinaturas', natureza: 'fixa', tipo: 'pagar' },
  { nome: 'Salários e comissões', natureza: 'fixa', tipo: 'pagar' },
  { nome: 'Contador', natureza: 'fixa', tipo: 'pagar' },
  { nome: 'Impostos', natureza: 'variavel', tipo: 'pagar' },
  { nome: 'Fornecedor', natureza: 'variavel', tipo: 'pagar' },
  { nome: 'Peças da assistência', natureza: 'variavel', tipo: 'pagar' },
  { nome: 'Marketing', natureza: 'variavel', tipo: 'pagar' },
  { nome: 'Frete', natureza: 'variavel', tipo: 'pagar' },
  { nome: 'Outras despesas', natureza: 'variavel', tipo: 'pagar' },
  { nome: 'Venda a prazo', natureza: 'variavel', tipo: 'receber' },
  { nome: 'Serviço a receber', natureza: 'variavel', tipo: 'receber' },
  { nome: 'Outras receitas', natureza: 'variavel', tipo: 'receber' },
];

export const MAXIMO_PARCELAS_LANCAMENTO = 48;

/** Mesmo dia em outro mês; no mês que não tem o dia (31, 30, 29), usa o último dia. */
export function somarMeses(data: DataISO, meses: number): DataISO {
  const [a, m, d] = data.split('-').map(Number) as [number, number, number];
  const alvo = new Date(Date.UTC(a, m - 1 + meses, 1));
  const ultimo = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate();
  alvo.setUTCDate(Math.min(d, ultimo));
  return alvo.toISOString().slice(0, 10);
}

export type Repeticao = { tipo: 'unica' } | { tipo: 'parcelas'; vezes: number } | { tipo: 'mensal'; vezes: number };

export interface Ocorrencia { valor: Centavos; vencimento: DataISO; parcela: number; de: number }

export function validarVencimento(data: string): void {
  const instante = Date.parse(data + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || data.startsWith('0000') ||
      !Number.isFinite(instante) || new Date(instante).toISOString().slice(0, 10) !== data) {
    throw new ErroDominio('VENCIMENTO_INVALIDO', 'Informe um vencimento válido.');
  }
}

/** Lançamentos que um cadastro gera: o parcelado divide o valor; o mensal repete. */
export function ocorrencias(valor: Centavos, primeiroVencimento: DataISO, r: Repeticao): Ocorrencia[] {
  garantirCentavos(valor, 'valor');
  if (valor <= 0) throw new ErroDominio('VALOR_INVALIDO', 'O valor precisa ser maior que zero.');
  validarVencimento(primeiroVencimento);
  if (r.tipo === 'unica') return [{ valor, vencimento: primeiroVencimento, parcela: 1, de: 1 }];
  if (!Number.isInteger(r.vezes) || r.vezes < 2 || r.vezes > MAXIMO_PARCELAS_LANCAMENTO) {
    throw new ErroDominio('VEZES_INVALIDAS', `Repita de 2 a ${MAXIMO_PARCELAS_LANCAMENTO} vezes.`);
  }
  const valores = r.tipo === 'parcelas' ? ratear(valor, Array.from({ length: r.vezes }, () => 1)) : Array.from({ length: r.vezes }, () => valor);
  if (valores.some((v) => v <= 0)) throw new ErroDominio('VALOR_INVALIDO', 'Valor pequeno demais para tantas parcelas.');
  return valores.map((v, i) => ({ valor: v, vencimento: somarMeses(primeiroVencimento, i), parcela: i + 1, de: r.vezes }));
}

export type SituacaoLancamento = 'pago' | 'cancelado' | 'vencido' | 'vence_hoje' | 'a_vencer';

export const ROTULO_SITUACAO_LANCAMENTO: Readonly<Record<SituacaoLancamento, string>> = {
  pago: 'Pago', cancelado: 'Cancelado', vencido: 'Vencido', vence_hoje: 'Vence hoje', a_vencer: 'A vencer',
};

export function situacaoLancamento(l: { vencimento: DataISO; pagoEm: DataISO | null; canceladoEm: string | null }, hoje: DataISO): SituacaoLancamento {
  if (l.canceladoEm) return 'cancelado';
  if (l.pagoEm) return 'pago';
  if (l.vencimento < hoje) return 'vencido';
  return l.vencimento === hoje ? 'vence_hoje' : 'a_vencer';
}

export function somarDias(data: DataISO, dias: number): DataISO {
  const d = new Date(`${data}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Até onde vão os cartões "A receber" e "A pagar" e a lista que abre no Financeiro. */
export const DIAS_A_VENCER = 30;

/** `proximos` = vencidas + próximos 30 dias. Todos são contas em aberto, menos `pagas`. */
export type FiltroContas = 'proximos' | 'vencidas' | 'mes' | 'todas' | 'pagas';

/** Vencimentos que entram em cada filtro; `null` = sem limite daquele lado. */
export function vencimentosDoFiltro(filtro: FiltroContas, hoje: DataISO): { de: DataISO | null; ate: DataISO | null } {
  if (filtro === 'proximos') return { de: null, ate: somarDias(hoje, DIAS_A_VENCER) };
  if (filtro === 'vencidas') return { de: null, ate: somarDias(hoje, -1) };
  if (filtro === 'mes') {
    const primeiro = `${hoje.slice(0, 8)}01`;
    return { de: primeiro, ate: somarDias(somarMeses(primeiro, 1), -1) };
  }
  return { de: null, ate: null };
}

/** Valor de uma baixa: de 1 centavo até o que falta. */
export function lerBaixa(texto: string, falta: Centavos): Centavos {
  const v = texto.trim() === '' ? falta : lerReais(texto);
  if (v <= 0) throw new ErroDominio('BAIXA_INVALIDA', 'O valor da baixa precisa ser maior que zero.');
  if (v > falta) throw new ErroDominio('BAIXA_MAIOR', 'A baixa passa do que falta pagar nesta conta.');
  return v;
}

export type OrigemLancamento = 'manual' | 'entrada' | 'venda' | 'os' | 'migracao';
export type CampoConta = 'descricao' | 'valor' | 'vencimento' | 'pessoa_id' | 'categoria' | 'natureza' | 'observacao';

interface ContaParaEditar { origem: OrigemLancamento; crediario: boolean; pagoEm: DataISO | null; canceladoEm: string | null }

const digitadaNaLoja = (origem: OrigemLancamento) => origem === 'manual' || origem === 'migracao';

/**
 * O que pode mudar numa conta (o banco confere igual, em editar_lancamento).
 * Digitada na loja (à mão ou importada): tudo, menos valor e vencimento depois
 * de paga. Gerada por entrada, venda ou OS: valor, nome e descrição se corrigem
 * na origem. Parcela de crediário de uma venda e conta cancelada: nada.
 */
export function camposEditaveis(c: ContaParaEditar): CampoConta[] {
  if (c.canceladoEm) return [];
  if (digitadaNaLoja(c.origem)) {
    const textos: CampoConta[] = ['descricao', 'pessoa_id', 'categoria', 'natureza', 'observacao'];
    return c.pagoEm ? textos : [...textos, 'valor', 'vencimento'];
  }
  if (c.crediario) return [];
  return c.pagoEm ? ['categoria', 'observacao'] : ['vencimento', 'categoria', 'observacao'];
}

/** Cancela só conta digitada na loja (à mão ou importada) que ainda não teve baixa. */
export function podeCancelarLancamento(c: { origem: OrigemLancamento; valorPago: Centavos; canceladoEm: string | null }): boolean {
  return digitadaNaLoja(c.origem) && c.valorPago === 0 && !c.canceladoEm;
}

export type SentidoAjuste = 'entrada' | 'saida';

/** Ajuste de saldo de uma conta: valor maior que zero e o sentido; devolve o valor com sinal (saída é negativa). */
export function lerAjuste(sentido: string, texto: string): Centavos {
  if (sentido !== 'entrada' && sentido !== 'saida') throw new ErroDominio('AJUSTE_SENTIDO', 'Escolha se o saldo aumenta ou diminui.');
  if (!texto.trim()) throw new ErroDominio('AJUSTE_VALOR', 'Informe o valor do ajuste.');
  const v = lerReais(texto);
  if (v <= 0) throw new ErroDominio('AJUSTE_VALOR', 'O valor do ajuste precisa ser maior que zero.');
  return sentido === 'entrada' ? v : -v;
}
