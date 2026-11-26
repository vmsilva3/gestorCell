'use client';

export function BotaoImprimir() {
  return <button type="button" className="botao-principal botao-pequeno" onClick={() => window.print()}>Imprimir</button>;
}
