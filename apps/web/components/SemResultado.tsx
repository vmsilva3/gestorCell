import type { ReactNode } from 'react';

type Props = {
  /** O que não foi achado, com o termo buscado (ex.: Nenhum aparelho com “iPhone 17”). */
  titulo: string;
  /** O que fazer agora. */
  dica?: ReactNode;
  /** Botões: "Limpar busca" e a ação que resolve (ex.: Fazer entrada). */
  children?: ReactNode;
};

/** Busca sem resultado e lista vazia (tela 23 do protótipo): título, dica e o que fazer. */
export function SemResultado({ titulo, dica, children }: Props) {
  return (
    <div className="sem-resultado" role="status">
      <p className="sem-resultado-titulo">{titulo}</p>
      {dica ? <p className="sem-resultado-dica">{dica}</p> : null}
      {children ? <div className="sem-resultado-acoes">{children}</div> : null}
    </div>
  );
}
