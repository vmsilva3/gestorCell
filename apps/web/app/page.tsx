import { formatarReais } from '@gestorcell/core';

export default function Inicio() {
  return (
    <main className="inicio">
      <h1>GestorCell</h1>
      <p>Aplicação em construção (etapa 1b).</p>
      {/* Prova de que a interface usa o core: o cálculo não mora aqui. */}
      <p className="discreto">Exemplo de valor: {formatarReais(123456)}</p>
    </main>
  );
}
