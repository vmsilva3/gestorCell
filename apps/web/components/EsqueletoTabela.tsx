/**
 * Carregando (tela 23 do protótipo): a tabela mantém o espaço enquanto
 * carrega, para nada pular na tela.
 */
export function EsqueletoTabela({ linhas = 6 }: { linhas?: number }) {
  return (
    <div className="esqueleto-tabela" aria-hidden="true">
      {Array.from({ length: linhas }, (_, i) => (
        <div key={i} className="esqueleto-tabela-linha">
          <div className="esqueleto esqueleto-celula-curta" />
          <div className="esqueleto esqueleto-celula" />
          <div className="esqueleto esqueleto-celula-valor" />
        </div>
      ))}
    </div>
  );
}

/** Tela inteira carregando: título, linha de apoio e a tabela. */
export function CarregandoLista({ titulo }: { titulo?: string }) {
  return (
    <div className="pagina carregando-tela" role="status" aria-live="polite" aria-busy="true">
      <span className="visualmente-oculto">Carregando{titulo ? ` ${titulo}` : ''}…</span>
      {titulo ? <h1 className="carregando-titulo">{titulo}</h1> : <div className="esqueleto esqueleto-titulo" />}
      <div className="esqueleto esqueleto-linha" />
      <section className="painel">
        <EsqueletoTabela />
      </section>
    </div>
  );
}
