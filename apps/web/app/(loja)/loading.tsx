// Aparece na hora em que se toca num link, enquanto a próxima tela carrega.
export default function Carregando() {
  return (
    <div className="pagina carregando-tela" role="status" aria-live="polite">
      <span className="visualmente-oculto">Carregando…</span>
      <div className="esqueleto esqueleto-titulo" />
      <div className="esqueleto esqueleto-linha" />
      <div className="esqueleto esqueleto-bloco" />
      <div className="esqueleto esqueleto-bloco" />
    </div>
  );
}
