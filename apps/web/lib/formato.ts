// Formatação para a tela. Dinheiro usa formatarReais do core.

/** Pontos-base como percentual com uma casa: 2240 → "22,4%". */
export function formatarPercentual(bps: number): string {
  const sinal = bps < 0 ? '-' : '';
  const decimos = Math.round(Math.abs(bps) / 10);
  return `${sinal}${Math.floor(decimos / 10)},${decimos % 10}%`;
}

/** Nome do aparelho como o lojista fala: "iPhone 13 128 GB Estelar". */
export function nomeAparelho(m: { nome: string; capacidade_gb: number | null; cor: string | null }): string {
  const cap = m.capacidade_gb ? (m.capacidade_gb >= 1024 ? ` ${m.capacidade_gb / 1024} TB` : ` ${m.capacidade_gb} GB`) : '';
  return `${m.nome}${cap}${m.cor ? ` ${m.cor}` : ''}`;
}

export const ROTULO_CONDICAO: Readonly<Record<string, string>> = {
  lacrado: 'Lacrado',
  seminovo: 'Seminovo',
  usado: 'Usado',
};
