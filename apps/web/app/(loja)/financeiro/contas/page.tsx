import type { Metadata } from 'next';
import Link from 'next/link';
import { formatarReais, hojeNoFuso, pode } from '@gestorcell/core';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { listarContasFinanceiras, ROTULO_TIPO_CONTA } from '@/lib/financeiro/contas.ts';
import { AjustarSaldo, AtivarConta, ContasDoCaixa, NovaContaFinanceira, Transferir } from './Formularios.tsx';

export const metadata: Metadata = { title: 'Contas e saldos · GestorCell' };

export default async function ContasESaldos() {
  const s = await exigirPermissaoTela('financeiro.ver');
  const contas = await comEmpresa(contexto(s), (tx) => listarContasFinanceiras(tx));
  const podeEditar = pode(s.permissoes, 'financeiro.editar');
  const ativas = contas.filter((c) => c.ativa).map((c) => ({ id: c.id, nome: c.nome }));
  const total = contas.filter((c) => c.ativa).reduce((a, c) => a + c.saldo, 0);
  return (
    <div className="pagina">
      <header className="cabecalho-pagina">
        <Link href="/financeiro" className="voltar">‹ Financeiro</Link>
        <h1>Contas e saldos</h1>
        <p className="discreto">Onde o dinheiro da loja fica. No fechamento do caixa, o Pix conferido vai para a conta do Pix e o dinheiro do dia para a conta do dinheiro.</p>
      </header>
      <div className="cartoes-resumo">
        <div className="cartao-numero"><span className="discreto">Total nas contas</span><strong className="numero">{formatarReais(total)}</strong></div>
        {contas.filter((c) => c.ativa).map((c) => (
          <Link key={c.id} href={`/financeiro/contas/${c.id}`} className="cartao-numero cartao-link">
            <span className="discreto">{c.nome}{c.padraoDinheiro ? ' · dinheiro do caixa' : ''}{c.padraoPix ? ' · Pix do caixa' : ''}</span>
            <strong className={c.saldo < 0 ? 'numero texto-alerta' : 'numero'}>{formatarReais(c.saldo)}</strong>
          </Link>
        ))}
      </div>
      {podeEditar ? (
        <div className="colunas">
          <section className="painel" aria-labelledby="t-transferir">
            <h2 id="t-transferir">Transferir entre contas</h2>
            <Transferir contas={ativas} hoje={hojeNoFuso()} />
          </section>
          <section className="painel" aria-labelledby="t-nova-conta-fin">
            <h2 id="t-nova-conta-fin">Nova conta</h2>
            <NovaContaFinanceira />
          </section>
        </div>
      ) : null}
      {podeEditar ? (
        <section className="painel" aria-labelledby="t-ajustar-saldo">
          <h2 id="t-ajustar-saldo">Ajustar saldo</h2>
          <AjustarSaldo contas={ativas} hoje={hojeNoFuso()} />
        </section>
      ) : null}
      {podeEditar ? (
        <section className="painel" aria-labelledby="t-contas-caixa">
          <h2 id="t-contas-caixa">Contas do caixa</h2>
          <ContasDoCaixa contas={ativas} dinheiro={contas.find((c) => c.padraoDinheiro)?.id ?? ''} pix={contas.find((c) => c.padraoPix)?.id ?? ''} />
        </section>
      ) : null}
      <section className="painel" aria-labelledby="t-todas-contas">
        <h2 id="t-todas-contas">Todas as contas</h2>
        <ul className="lista-contas">
          {contas.map((c) => (
            <li key={c.id} className="conta">
              <div className="conta-dados">
                <Link href={`/financeiro/contas/${c.id}`} className="forte">{c.nome}</Link>
                <span className="discreto">{ROTULO_TIPO_CONTA[c.tipo]}{c.ativa ? '' : ' · desativada'}</span>
              </div>
              <div className="conta-valores">
                <span className="numero forte">{formatarReais(c.saldo)}</span>
                {podeEditar && !c.padraoDinheiro && !c.padraoPix ? <AtivarConta id={c.id} nome={c.nome} ativa={c.ativa} /> : null}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
