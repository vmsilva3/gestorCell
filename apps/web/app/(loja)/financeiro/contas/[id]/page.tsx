import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { formatarReais } from '@gestorcell/core';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { extratoDaConta, ROTULO_TIPO_CONTA } from '@/lib/financeiro/contas.ts';

export const metadata: Metadata = { title: 'Extrato · GestorCell' };
const ORIGEM: Record<string, string> = { saldo_inicial: 'Saldo inicial', baixa: 'Conta paga/recebida', transferencia: 'Transferência', caixa: 'Fechamento do caixa', ajuste: 'Ajuste de saldo' };

export default async function Extrato({ params }: { params: Promise<{ id: string }> }) {
  const s = await exigirPermissaoTela('financeiro.ver');
  const { id } = await params;
  const r = await comEmpresa(contexto(s), (tx) => extratoDaConta(tx, id));
  if (!r) notFound();
  return (
    <div className="pagina">
      <header className="cabecalho-pagina">
        <Link href="/financeiro/contas" className="voltar">‹ Contas e saldos</Link>
        <h1>{r.conta.nome}</h1>
        <p className="discreto">{ROTULO_TIPO_CONTA[r.conta.tipo]} · saldo <strong className="numero">{formatarReais(r.conta.saldo)}</strong></p>
      </header>
      <section className="painel" aria-labelledby="t-extrato">
        <h2 id="t-extrato">Extrato</h2>
        {r.movimentos.length === 0 ? <p className="estado-vazio">Nenhum movimento ainda.</p> : (
          <div className="tabela-rolavel">
            <table className="tabela tabela-cartoes">
              <thead><tr><th scope="col">Data</th><th scope="col">Descrição</th><th scope="col">Origem</th><th scope="col" className="direita">Valor</th></tr></thead>
              <tbody>
                {r.movimentos.map((m, n) => (
                  <tr key={n}>
                    <td data-rotulo="Data" className="numero">{m.data}</td>
                    <td data-rotulo="Descrição">{m.descricao}{m.quem ? <span className="discreto"> · {m.quem}</span> : null}</td>
                    <td data-rotulo="Origem">{ORIGEM[m.origem] ?? m.origem}</td>
                    <td data-rotulo="Valor" className={m.valor < 0 ? 'direita numero texto-alerta' : 'direita numero'}>{formatarReais(m.valor)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
