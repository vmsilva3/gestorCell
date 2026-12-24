import { formatarReais, ROTULO_FORMA, ROTULO_MOVIMENTO_CAIXA, sinalDoMovimento } from '@gestorcell/core';
import type { MovimentoNaTela } from '@/lib/caixa/dados.ts';

export function Movimentos({ movimentos }: { movimentos: MovimentoNaTela[] }) {
  if (movimentos.length === 0) return <p className="estado-vazio">Nenhum movimento ainda.</p>;
  return (
    <div className="tabela-rolavel">
      <table className="tabela tabela-curta tabela-movimentos">
        <thead><tr><th scope="col">Hora</th><th scope="col">Movimento</th><th scope="col">Forma</th><th scope="col">Quem</th><th scope="col" className="direita">Valor</th></tr></thead>
        <tbody>
          {movimentos.map((m) => (
            <tr key={m.id}>
              <td data-rotulo="Hora" className="numero discreto">{m.quando}</td>
              <td data-rotulo="Movimento">{ROTULO_MOVIMENTO_CAIXA[m.tipo]}{m.descricao ? <span className="discreto"> · {m.descricao}</span> : null}</td>
              <td data-rotulo="Forma">{ROTULO_FORMA[m.forma]}</td>
              <td data-rotulo="Quem" className={m.quem ? undefined : 'sem-valor'}>{m.quem ?? '—'}</td>
              <td data-rotulo="Valor" className={sinalDoMovimento(m.tipo) < 0 ? 'direita numero texto-alerta' : 'direita numero'}>
                {sinalDoMovimento(m.tipo) < 0 ? '−' : ''}{formatarReais(m.valor)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
