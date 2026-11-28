import type { Metadata } from 'next';
import Link from 'next/link';
import { pode } from '@gestorcell/core';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { caixaAbertoId } from '@/lib/caixa/dados.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { opcoesAtivas } from '@/lib/listas/dados.ts';
import { listarMaquininhas } from '@/lib/maquininhas/dados.ts';
import { configVenda } from '@/lib/vendas/dados.ts';
import { Pdv } from './Pdv.tsx';

export const metadata: Metadata = { title: 'Vender · GestorCell' };

export default async function Vender() {
  const s = await exigirPermissaoTela('venda.criar');
  const dados = await comEmpresa(contexto(s), async (tx) => ({
    caixa: await caixaAbertoId(tx),
    maquininhas: await listarMaquininhas(tx, true),
    origens: await opcoesAtivas(tx, 'origem_cliente'),
    config: await configVenda(tx),
  }));
  return (
    <div className="pagina pagina-larga">
      <header className="cabecalho-pagina cabecalho-com-acoes">
        <div>
          <h1>Vender</h1>
          <p className="discreto">Bipe, escolha como o cliente paga e finalize.</p>
        </div>
        {pode(s.permissoes, 'venda.ver') ? <Link href="/vendas" className="botao-neutro botao-pequeno">Vendas de hoje</Link> : null}
      </header>
      {!dados.caixa ? (
        <section className="painel">
          <p className="estado-vazio">O caixa está fechado. Abra o caixa para começar a vender.</p>
          <Link href="/caixa" className="botao-principal botao-pequeno">Abrir caixa</Link>
        </section>
      ) : (
        <Pdv
          maquininhas={dados.maquininhas.map((m) => ({ id: m.id, nome: m.nome, debitoBps: m.debitoBps, creditoBps: m.creditoBps, padrao: m.padrao }))}
          origens={dados.origens}
          descontoMaximoBps={dados.config.descontoMaximoBps}
          pode={{
            editarPreco: pode(s.permissoes, 'venda.editar_preco'),
            descontoAcima: pode(s.permissoes, 'venda.desconto_acima_limite'),
            verLucro: pode(s.permissoes, 'dados.custo_lucro'),
          }}
        />
      )}
    </div>
  );
}
