import type { Metadata } from 'next';
import { SemResultado } from '@/components/SemResultado.tsx';
import Link from 'next/link';
import { formatarReais, hojeNoFuso, pode } from '@gestorcell/core';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { AbasVendas } from '@/components/AbasVendas.tsx';
import { contarAceitos } from '@/lib/orcamentos/dados.ts';
import { consultarVendas, type VendaNaLista } from '@/lib/vendas/consulta.ts';
import { enderecoVendas, filtrosNoEndereco, lerFiltrosVendas, MAX_LOTES, textoPeriodo, textoResumo, type ParametrosUrl } from '@/lib/vendas/filtros.ts';
import { FiltrosLista } from './FiltrosLista.tsx';
import { VerMais } from './VerMais.tsx';

export const metadata: Metadata = { title: 'Vendas · Givtec' };

export default async function Vendas({ searchParams }: { searchParams: Promise<ParametrosUrl> }) {
  const s = await exigirPermissaoTela('venda.ver');
  const hoje = hojeNoFuso();
  const pedido = lerFiltrosVendas(await searchParams, hoje);
  // a soma das vendas é o faturamento: sem a permissão, nem sai do banco
  const verTotal = pode(s.permissoes, 'dados.faturamento');
  const { lista, aceitos } = await comEmpresa(contexto(s), async (tx) => ({ lista: await consultarVendas(tx, pedido, verTotal), aceitos: await contarAceitos(tx) }));
  const { vendas, resumo, filtros } = lista;
  const atual = filtrosNoEndereco(filtros);
  const podeVender = pode(s.permissoes, 'venda.criar');
  // a venda aberta guarda de onde veio, para o "‹ Vendas" voltar à mesma lista
  const aqui = enderecoVendas({ ...atual, mostrar: filtros.mostrar }).split('?')[1];
  const abrir = (id: string) => `/vendas/${id}${aqui ? `?lista=${encodeURIComponent(aqui)}` : ''}`;
  return (
    <div className="pagina pagina-vendas">
      <header className="cabecalho-pagina cabecalho-com-acoes">
        <h1>Vendas</h1>
        {podeVender ? <Link href="/vender" className="botao-principal botao-pequeno">Nova venda</Link> : null}
      </header>
      <AbasVendas atual="vendas" aceitos={aceitos} />
      <FiltrosLista atual={atual} periodo={filtros.periodo} datas={filtros.datas} erroPeriodo={filtros.erroPeriodo} vendedores={lista.vendedores} hoje={hoje} />
      <section className="painel" aria-labelledby="resumo-vendas">
        {vendas.length === 0 ? (
          <>
            <h2 id="resumo-vendas" className="visualmente-oculto">Lista de vendas</h2>
            <Vazia lista={lista} podeVender={podeVender} />
          </>
        ) : (
          <>
            <div className="resumo-vendas">
              <h2 id="resumo-vendas">{textoResumo(resumo, filtros)}</h2>
              {resumo.total !== null && filtros.situacao !== 'cancelada' ? (
                <p>
                  <strong className="numero">{formatarReais(resumo.total)}</strong>
                  {resumo.devolvido ? <span className="discreto">já sem {formatarReais(resumo.devolvido)} devolvidos</span> : null}
                </p>
              ) : null}
            </div>
            <div className="tabela-rolavel">
              <table className="tabela tabela-vendas">
                <thead><tr><th scope="col">Venda</th><th scope="col">Quando</th><th scope="col">Cliente</th><th scope="col">Vendedor</th><th scope="col">Situação</th><th scope="col" className="direita">Total</th></tr></thead>
                <tbody>{vendas.map((v) => <Linha key={v.id} v={v} href={abrir(v.id)} />)}</tbody>
              </table>
            </div>
            {lista.temMais ? (
              <footer className="rodape-vendas">
                <span className="discreto numero">Mostrando {vendas.length.toLocaleString('pt-BR')} de {(resumo.concluidas + resumo.canceladas).toLocaleString('pt-BR')}</span>
                {filtros.mostrar < MAX_LOTES
                  ? <VerMais href={enderecoVendas({ ...atual, mostrar: filtros.mostrar + 1 })} />
                  : <span className="discreto">Para ver as mais antigas, escolha um período.</span>}
              </footer>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}

function Linha({ v, href }: { v: VendaNaLista; href: string }) {
  return (
    <tr>
      <td data-rotulo="Venda" className="forte"><Link href={href}>VD {String(v.numero).padStart(6, '0')}</Link></td>
      <td data-rotulo="Quando" className="numero">{v.quando}</td>
      <td data-rotulo="Cliente">{v.cliente ?? 'Consumidor'}</td>
      <td data-rotulo="Vendedor">{v.vendedor ?? '—'}</td>
      <td data-rotulo="Situação">
        {v.status === 'cancelada' ? <span className="situacao situacao-venda-cancelada">Cancelada</span>
          : v.devolvido ? <span className="situacao situacao-venda-devolvida">Devolvido {formatarReais(v.devolvido)}</span>
          : <span className="discreto venda-concluida">Concluída</span>}
      </td>
      <td data-rotulo="Total" className="direita numero">{formatarReais(v.total)} <span className="discreto itens-venda">· {v.itens} {v.itens === 1 ? 'item' : 'itens'}</span></td>
    </tr>
  );
}

function Vazia({ lista, podeVender }: { lista: Awaited<ReturnType<typeof consultarVendas>>; podeVender: boolean }) {
  const { filtros, lojaJaVendeu } = lista;
  const { textoBusca: busca, periodo } = filtros;
  if (!lojaJaVendeu) {
    return (
      <SemResultado titulo="Nenhuma venda ainda" dica="As vendas finalizadas aparecem aqui, com o recibo de cada uma.">
        {podeVender ? <Link href="/vender" className="botao-principal botao-pequeno">Fazer a primeira venda</Link> : null}
      </SemResultado>
    );
  }
  const comFiltro = filtros.vendedor !== null || filtros.situacao !== 'todas';
  const quando = textoPeriodo(filtros);
  return (
    <SemResultado titulo={busca ? `Nenhuma venda com “${busca}” ${quando}` : `Nenhuma venda ${comFiltro ? 'com esses filtros ' : ''}${quando}`}
      dica={busca ? 'Confira o número da venda, o nome do cliente ou o IMEI.' : comFiltro ? 'Tire algum filtro ou escolha outro período.' : 'Escolha outro período para ver as anteriores.'}>
      {busca && periodo !== 'todas' ? <Link href={enderecoVendas({ ...filtrosNoEndereco(filtros), periodo: 'todas' })} className="botao-principal botao-pequeno">Buscar em todas as datas</Link> : null}
      {!busca && !comFiltro && (periodo === 'hoje' || periodo === '7d') ? <Link href={enderecoVendas({ periodo: '30d' })} className="botao-neutro botao-pequeno">Ver os últimos 30 dias</Link> : null}
      {busca || comFiltro ? <Link href="/vendas" className="botao-neutro botao-pequeno">Limpar filtros</Link> : null}
    </SemResultado>
  );
}
