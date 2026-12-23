// Rascunho da Nova OS, guardado só no aparelho (localStorage): um por loja e
// usuário, e apagado ao Sair.
import { PREFIXO_RASCUNHO_ENTRADA } from '../entrada/rascunho.ts';

const PREFIXO = 'gestorcell.nova-os.rascunho';

/** Chave antiga, sem dono: não se lê mais, só se apaga. */
export const CHAVE_RASCUNHO_ANTIGA = PREFIXO;

export function chaveDoRascunho(empresaId: string, usuarioId: string): string {
  return `${PREFIXO}:${empresaId}:${usuarioId}`;
}

/** Apaga os rascunhos deste aparelho (Nova OS e Entrada de aparelhos). O resto (vendas guardadas, tema) fica. */
export function apagarRascunhos(guarda: Pick<Storage, 'length' | 'key' | 'removeItem'>): void {
  const chaves = Array.from({ length: guarda.length }, (_, i) => guarda.key(i));
  for (const c of chaves) if (c?.startsWith(PREFIXO) || c?.startsWith(PREFIXO_RASCUNHO_ENTRADA)) guarda.removeItem(c);
}
