import Link from 'next/link';
import type { GrupoRelatorios } from '@/lib/relatorios/catalogo.ts';

/** Relatórios como no protótipo (tela 21): cartões em grupos. */
export function Catalogo({ grupos, contador }: { grupos: GrupoRelatorios[]; contador: boolean }) {
  return (
    <div className="pagina pagina-relatorios">
      <header className="cabecalho-pagina cabecalho-com-acoes cabecalho-relatorios">
        <div>
          <h1>Relatórios</h1>
          <p>Todos com filtro por período, exportação em planilha e impressão.</p>
        </div>
        <div className="acoes-cabecalho">
          <Link href="/relatorios/painel" className="botao-neutro">Ver painel da loja</Link>
          {contador ? <a href="/financeiro/contador" className="botao-neutro" download>Exportar para o contador</a> : null}
        </div>
      </header>
      {grupos.map((g) => (
        <section key={g.titulo} className="grupo-relatorios" aria-labelledby={`grupo-${g.titulo}`}>
          <h2 id={`grupo-${g.titulo}`}>{g.titulo}</h2>
          <ul className="cartoes-relatorios">
            {g.cartoes.map((c) => (
              <li key={c.titulo}>
                <Link href={c.href}><span className="titulo-cartao">{c.titulo}</span><span className="descricao-cartao">{c.descricao}</span></Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
