// Textos das sugestões de fornecedor e cliente (sem banco).
export interface OpcaoPessoa { id: string; rotulo: string }

export const limparNome = (v: string): string => v.replace(/\s+/g, ' ').trim();

/** Nomes repetidos ganham o fim do WhatsApp (ou um número), para dar para escolher o certo. */
export function rotularPessoas(ps: readonly { id: string; nome: string; whatsapp: string | null }[]): OpcaoPessoa[] {
  const vezes = new Map<string, number>();
  for (const p of ps) vezes.set(p.nome.toLowerCase(), (vezes.get(p.nome.toLowerCase()) ?? 0) + 1);
  const vistos = new Map<string, number>();
  // Reserve também os nomes reais que já se parecem com uma sugestão.
  const usados = new Set(vezes.keys());
  return ps.map((p) => {
    const chave = p.nome.toLowerCase();
    if ((vezes.get(chave) ?? 0) < 2) return { id: p.id, rotulo: p.nome };
    const n = (vistos.get(chave) ?? 0) + 1;
    vistos.set(chave, n);
    const base = `${p.nome} · ${p.whatsapp ? `final ${p.whatsapp.slice(-4)}` : `cadastro ${n}`}`;
    let rotulo = base;
    let numero = n;
    while (usados.has(rotulo.toLowerCase())) rotulo = `${base} · cadastro ${numero++}`;
    usados.add(rotulo.toLowerCase());
    return { id: p.id, rotulo };
  });
}
