import type { Metadata } from 'next';
import { SemResultado } from '@/components/SemResultado.tsx';
import Link from 'next/link';
import { formatarReais, pode } from '@gestorcell/core';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { AbasVendas } from '@/components/AbasVendas.tsx';
import { contarAceitos } from '@/lib/orcamentos/dados.ts';
import { listarVendas } from '@/lib/vendas/dados.ts';

export const metadata: Metadata = { title: 'Vendas · GestorCell' };

export default async function Vendas() {
  const s = await exigirPermissaoTela('venda.ver');
  const { vendas, aceitos } = await comEmpresa(contexto(s), async (tx) => ({ vendas: await listarVendas(tx), aceitos: await contarAceitos(tx) }));
  return (
    <div className="pagina">
      <header className="cabecalho-pagina cabecalho-com-acoes">
        <div>
          <h1>Vendas</h1>
          <p className="discreto">As últimas 100 vendas da loja.</p>
        </div>
        {pode(s.permissoes, 'venda.criar') ? <Link href="/vender" className="botao-principal botao-pequeno">Nova venda</Link> : null}
      </header>
      <AbasVendas atual="vendas" aceitos={aceitos} />
      <section className="painel">
        {vendas.length === 0 ? (
          <SemResultado titulo="Nenhuma venda ainda" dica="As vendas finalizadas aparecem aqui, com o recibo de cada uma.">
            {pode(s.permissoes, 'venda.criar') ? <Link href="/vender" className="botao-principal botao-pequeno">Fazer a primeira venda</Link> : null}
          </SemResultado>
        ) : (
          <div className="tabela-rolavel">
            <table className="tabela">
              <thead><tr><th scope="col">Venda</th><th scope="col">Quando</th><th scope="col">Cliente</th><th scope="col">Vendedor</th><th scope="col" className="direita">Total</th></tr></thead>
              <tbody>
                {vendas.map((v) => (
                  <tr key={v.id}>
                    <td data-rotulo="Venda" className="forte"><Link href={`/vendas/${v.id}`}>VD {String(v.numero).padStart(6, '0')}</Link>{v.status === 'cancelada' ? <span className="discreto"> (cancelada)</span> : null}</td>
                    <td data-rotulo="Quando" className="numero">{v.quando}</td>
                    <td data-rotulo="Cliente">{v.cliente ?? 'Consumidor'}</td>
                    <td data-rotulo="Vendedor">{v.vendedor ?? '—'}</td>
                    <td data-rotulo="Total" className="direita numero">{formatarReais(v.total)} <span className="discreto">· {v.itens} {v.itens === 1 ? 'item' : 'itens'}</span></td>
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
