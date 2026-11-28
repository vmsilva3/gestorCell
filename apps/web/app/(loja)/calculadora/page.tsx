import type { Metadata } from 'next';
import Link from 'next/link';
import { pode } from '@gestorcell/core';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { listarMaquininhas } from '@/lib/maquininhas/dados.ts';
import { Calculadora } from './Calculadora.tsx';

export const metadata: Metadata = { title: 'Calculadora de cobrança · GestorCell' };

export default async function PaginaCalculadora() {
  const s = await exigirPermissaoTela('venda.criar');
  const maquininhas = await comEmpresa(contexto(s), (tx) => listarMaquininhas(tx, true));
  return (
    <div className="pagina">
      <header className="cabecalho-pagina">
        <h1>Calculadora de cobrança</h1>
        <p className="discreto">Digite quanto você quer receber. O sistema mostra quanto cobrar no débito e em cada parcela, já com a taxa da maquininha.</p>
      </header>
      {maquininhas.length === 0 ? (
        <section className="painel">
          <p className="estado-vazio">Nenhuma maquininha cadastrada.</p>
          {pode(s.permissoes, 'config.loja')
            ? <Link href="/configuracoes/maquininhas" className="botao-principal botao-pequeno">Cadastrar maquininha</Link>
            : <p className="discreto">Peça ao dono da loja para cadastrar as taxas da maquininha.</p>}
        </section>
      ) : (
        <Calculadora maquininhas={maquininhas.map((m) => ({ id: m.id, nome: m.nome, debitoBps: m.debitoBps, creditoBps: m.creditoBps, padrao: m.padrao }))}
          verLiquido={pode(s.permissoes, 'dados.custo_lucro')} />
      )}
    </div>
  );
}
