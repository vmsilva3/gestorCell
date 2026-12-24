import { garantirCentavos, percentualDe, type Centavos, type PontosBase } from './dinheiro.ts';
import { ErroDominio } from './erros.ts';
import { somarMeses } from './financeiro.ts';
import type { DataISO } from './garantia.ts';

/**
 * Crediário da loja: a venda vira parcelas mensais a receber do cliente,
 * dentro do limite dele. Parcela atrasada paga multa (uma vez) e juros por
 * dia de atraso, proporcionais ao juro do mês. A loja pode dispensar.
 */
export const MAXIMO_PARCELAS_CREDIARIO = 24;

/** Parcelas iguais; o centavo que sobra vai na primeira (mesma conta do banco). */
export function parcelasCrediario(valor: Centavos, vezes: number, primeiroVencimento: DataISO): { valor: Centavos; vencimento: DataISO }[] {
  garantirCentavos(valor, 'valor');
  if (valor <= 0) throw new ErroDominio('VALOR_INVALIDO', 'O valor do crediário precisa ser maior que zero.');
  if (!Number.isInteger(vezes) || vezes < 1 || vezes > MAXIMO_PARCELAS_CREDIARIO) {
    throw new ErroDominio('PARCELAS_INVALIDAS', `Crediário de 1 a ${MAXIMO_PARCELAS_CREDIARIO} parcelas.`);
  }
  const base = Math.floor(valor / vezes);
  if (base <= 0) throw new ErroDominio('VALOR_INVALIDO', 'Valor pequeno demais para tantas parcelas.');
  const resto = valor - base * vezes;
  return Array.from({ length: vezes }, (_, i) => ({ valor: base + (i === 0 ? resto : 0), vencimento: somarMeses(primeiroVencimento, i) }));
}

function diasEntre(de: DataISO, ate: DataISO): number {
  return Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000);
}

export interface Encargos { diasAtraso: number; multa: Centavos; juros: Centavos; total: Centavos }

/** Multa sobre o que falta (uma vez) e juros de (juro do mês ÷ 30) por dia de atraso. */
export function encargosAtraso(d: { falta: Centavos; vencimento: DataISO; hoje: DataISO; multaBps: PontosBase; jurosMesBps: PontosBase }): Encargos {
  garantirCentavos(d.falta, 'valor');
  const dias = Math.max(0, diasEntre(d.vencimento, d.hoje));
  if (dias === 0 || d.falta <= 0) return { diasAtraso: dias, multa: 0, juros: 0, total: 0 };
  const multa = percentualDe(d.falta, d.multaBps);
  const juros = Math.floor((percentualDe(d.falta, d.jurosMesBps) * dias) / 30);
  return { diasAtraso: dias, multa, juros, total: multa + juros };
}

/** O que o cliente ainda pode comprar no crediário. */
export function limiteDisponivel(limite: Centavos | null, saldoDevedor: Centavos): Centavos {
  if (limite === null) return 0;
  return Math.max(0, limite - saldoDevedor);
}

export interface UsoDoLimite { disponivel: Centavos; sobra: Centavos; falta: Centavos; cobre: boolean }

/**
 * Quanto a parte da venda no crediário usa do limite (mesma conta do banco):
 * o que o cliente já deve mais a venda não pode passar do limite.
 */
export function usoDoLimite(d: { limite: Centavos | null; devendo: Centavos; uso: Centavos }): UsoDoLimite {
  const resto = (d.limite ?? 0) - d.devendo - d.uso;
  return {
    disponivel: limiteDisponivel(d.limite, d.devendo),
    sobra: Math.max(0, resto),
    falta: Math.max(0, -resto),
    cobre: d.limite !== null && resto >= 0,
  };
}

/** Mensagem de cobrança para abrir no WhatsApp (sem envio automático). */
export function mensagemCobranca(d: { cliente: string; loja: string; parcelas: { vencimento: string; valor: Centavos }[]; formatar: (c: Centavos) => string }): string {
  const primeiro = d.cliente.trim().split(/\s+/)[0] ?? '';
  const linhas = d.parcelas.map((p) => `• ${p.vencimento}: ${d.formatar(p.valor)}`).join('\n');
  const total = d.parcelas.reduce((a, p) => a + p.valor, 0);
  return `Olá, ${primeiro}! Aqui é da ${d.loja}. Lembrete do seu crediário:\n${linhas}\nTotal: ${d.formatar(total)}. Qualquer dúvida, é só chamar.`;
}

/**
 * Como a parcela aparece na lista: "Parcela 2/5" e o que foi comprado. A da
 * venda tem a descrição "Venda VD 000123 · …"; a importada sem o total traz
 * o número no fim ("iPhone 11 · parcela 8"); sem número nenhum, só "Parcela".
 */
export function rotuloParcela(p: { descricao: string; parcela: number | null; parcelas: number | null }): { titulo: string; detalhe: string } {
  const importada = / · parcela (\d+)$/.exec(p.descricao);
  const titulo = p.parcela !== null && p.parcelas !== null ? `Parcela ${p.parcela}/${p.parcelas}` : importada ? `Parcela ${importada[1]}` : 'Parcela';
  const detalhe = importada ? p.descricao.slice(0, importada.index) : (p.descricao.split(' · ')[0] ?? p.descricao);
  return { titulo, detalhe };
}
