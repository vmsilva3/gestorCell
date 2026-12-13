// Rascunho da Nova OS, guardado só no aparelho (localStorage): um por loja e
// usuário, e apagado ao Sair.
const PREFIXO = 'gestorcell.nova-os.rascunho';

/** Chave antiga, sem dono: não se lê mais, só se apaga. */
export const CHAVE_RASCUNHO_ANTIGA = PREFIXO;

export function chaveDoRascunho(empresaId: string, usuarioId: string): string {
  return `${PREFIXO}:${empresaId}:${usuarioId}`;
}

/** Apaga os rascunhos deste aparelho. O resto (vendas guardadas, tema) fica. */
export function apagarRascunhos(guarda: Pick<Storage, 'length' | 'key' | 'removeItem'>): void {
  const chaves = Array.from({ length: guarda.length }, (_, i) => guarda.key(i));
  for (const c of chaves) if (c?.startsWith(PREFIXO)) guarda.removeItem(c);
}
