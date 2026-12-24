// Rascunho da Entrada de aparelhos, guardado só no aparelho (localStorage): um
// por loja e usuário. Some ao salvar a entrada, ao Sair da conta ou depois de
// VALIDADE_DIAS sem mexer. Puro, sem React.
// O CPF e o WhatsApp de quem vende o usado NUNCA entram aqui.
import type { LinhaFormulario } from './formulario.ts';

export const PREFIXO_RASCUNHO_ENTRADA = 'gestorcell.entrada.rascunho';

export const VALIDADE_DIAS = 7;
const DIA_MS = 24 * 60 * 60 * 1000;

export function chaveDoRascunhoEntrada(empresaId: string, usuarioId: string): string {
  return `${PREFIXO_RASCUNHO_ENTRADA}:${empresaId}:${usuarioId}`;
}

/** Linha do aparelho com o texto do modelo como foi digitado (pode não estar no catálogo). */
export type LinhaRascunho = LinhaFormulario & { modelo: string };

export interface RascunhoEntrada {
  tipo: 'compra' | 'cliente' | 'ajuste';
  statusInicial: string;
  fornecedor: string;
  /** Vazia: a pessoa deixou o dia de hoje (continuar amanhã usa o dia de amanhã). */
  data: string;
  moeda: string;
  cotacao: string;
  custosExtras: string;
  margem: string;
  pagamento: string;
  contaPagamento: string;
  vencimento: string;
  observacao: string;
  imeiPendente: string;
  formaCompra: string;
  /** Compra de cliente: só o nome e o código do cadastro. */
  vendedor: { id: string; nome: string } | null;
  etiquetas: boolean;
  /** IMEIs colados que ainda não viraram linha. */
  colados: string;
  linhas: LinhaRascunho[];
}

export type RascunhoGuardado = RascunhoEntrada & { salvoEm: number };

type Guarda = Pick<Storage, 'length' | 'key' | 'getItem' | 'removeItem'>;

const texto = (v: unknown): string => (typeof v === 'string' ? v : '');
const umDe = (v: unknown, valores: readonly string[], padrao: string): string => (typeof v === 'string' && valores.includes(v) ? v : padrao);
const objeto = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null);
const dia = (v: unknown): string => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');

export function linhaPreenchida(l: LinhaRascunho): boolean {
  return Boolean(l.modeloId || [l.modelo, l.imei, l.serial, l.custo, l.preco, l.bateria].some((x) => x.trim())
    || Object.values(l.checklist ?? {}).some(Boolean));
}

/** Há algo digitado que valha guardar (e avisar ao sair)? Escolher só o tipo da entrada não conta. */
export function temConteudo(r: RascunhoEntrada): boolean {
  return r.linhas.some(linhaPreenchida) || r.vendedor !== null
    || [r.fornecedor, r.data, r.cotacao, r.custosExtras, r.margem, r.pagamento, r.vencimento, r.observacao, r.colados].some((x) => x.trim() !== '');
}

/** Lê o que está guardado. Estragado, de formato antigo, vencido ou vazio: null (a tela começa do zero). */
export function lerRascunhoEntrada(bruto: string | null, agora: number): RascunhoGuardado | null {
  if (!bruto) return null;
  let o: Record<string, unknown> | null;
  try { o = objeto(JSON.parse(bruto)); } catch { return null; }
  if (!o || !Array.isArray(o.linhas)) return null;
  const { salvoEm, tipo } = o;
  if (typeof salvoEm !== 'number' || !(agora - salvoEm < VALIDADE_DIAS * DIA_MS) || salvoEm > agora + DIA_MS) return null;
  if (tipo !== 'compra' && tipo !== 'cliente' && tipo !== 'ajuste') return null;
  const v = objeto(o.vendedor);
  const linhas = o.linhas.map((bruta): LinhaRascunho => {
    const l = objeto(bruta) ?? {};
    const marcados = Object.entries(objeto(l.checklist) ?? {}).filter((x): x is [string, boolean] => typeof x[1] === 'boolean');
    return {
      modeloId: texto(l.modeloId), modelo: texto(l.modelo), imei: texto(l.imei), serial: texto(l.serial),
      condicao: umDe(l.condicao, ['lacrado', 'seminovo', 'usado'], 'seminovo'),
      bateria: texto(l.bateria), custo: texto(l.custo), preco: texto(l.preco),
      ...(marcados.length > 0 ? { checklist: Object.fromEntries(marcados) } : {}),
      ...(l.repetido === true ? { repetido: true } : {}),
    };
  });
  const r: RascunhoGuardado = {
    tipo, salvoEm, linhas,
    statusInicial: umDe(o.statusInicial, ['disponivel', 'em_revisao'], tipo === 'cliente' ? 'em_revisao' : 'disponivel'),
    fornecedor: texto(o.fornecedor), data: dia(o.data), moeda: umDe(o.moeda, ['BRL', 'USD'], 'BRL'),
    cotacao: texto(o.cotacao), custosExtras: texto(o.custosExtras), margem: texto(o.margem),
    pagamento: umDe(o.pagamento, ['agora', 'prazo'], ''), contaPagamento: texto(o.contaPagamento), vencimento: dia(o.vencimento),
    observacao: texto(o.observacao), imeiPendente: umDe(o.imeiPendente, ['sim'], ''), formaCompra: umDe(o.formaCompra, ['dinheiro', 'pix'], 'dinheiro'),
    vendedor: v && texto(v.id) && texto(v.nome) ? { id: texto(v.id), nome: texto(v.nome) } : null,
    etiquetas: o.etiquetas === true, colados: texto(o.colados),
  };
  return temConteudo(r) ? r : null;
}

/** Apaga deste aparelho os rascunhos vencidos ou estragados, de qualquer pessoa. */
export function limparVencidos(guarda: Guarda, agora: number): void {
  const chaves = Array.from({ length: guarda.length }, (_, i) => guarda.key(i));
  for (const c of chaves) {
    if (c?.startsWith(PREFIXO_RASCUNHO_ENTRADA) && !lerRascunhoEntrada(guarda.getItem(c), agora)) guarda.removeItem(c);
  }
}

export const horaDoRascunho = (ms: number): string => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

/** "2 aparelhos digitados hoje às 14:32." */
export function resumoDoRascunho(r: RascunhoGuardado, agora: number): string {
  const n = r.linhas.filter(linhaPreenchida).length;
  const que = n === 0 ? 'Entrada começada, ainda sem aparelho,' : n === 1 ? '1 aparelho digitado' : `${n} aparelhos digitados`;
  const salvo = new Date(r.salvoEm);
  const mesmoDia = (ms: number) => new Date(ms).toDateString() === salvo.toDateString();
  const quando = mesmoDia(agora) ? 'hoje' : mesmoDia(agora - DIA_MS) ? 'ontem' : `em ${salvo.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`;
  return `${que} ${quando} às ${horaDoRascunho(r.salvoEm)}.`;
}
