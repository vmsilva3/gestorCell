import type { Metadata } from 'next';
import { SemResultado } from '@/components/SemResultado.tsx';
import Link from 'next/link';
import { headers } from 'next/headers';
import { colunaDaOs, COLUNAS_QUADRO, formatarReais, hojeNoFuso, pode, prazoDaOs, ROTULO_STATUS_OS, STATUS_OS, type StatusOs } from '@gestorcell/core';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { origemDoApp } from '@/lib/cadastro/regras.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { listarFotos } from '@/lib/fotos/dados.ts';
import { lerOs, listarOs, resumoAssistencia } from '@/lib/os/dados.ts';
import { garantiaReparoPadrao } from '@/lib/os/entrega.ts';
import { lerOrcamento } from '@/lib/os/orcamento.ts';
import { PainelOs } from './PainelOs.tsx';

export const metadata: Metadata = { title: 'Assistência · GestorCell' };

const numeroOs = (n: number) => `OS ${String(n).padStart(6, '0')}`;

export default async function Assistencia({ searchParams }: { searchParams: Promise<{ status?: string; ver?: string; os?: string }> }) {
  const s = await exigirPermissaoTela('os.ver');
  const { status: st, ver, os: osPedida } = await searchParams;
  const status: StatusOs | 'abertas' | 'todas' = st === 'todas' ? 'todas' : (STATUS_OS as readonly string[]).includes(st ?? '') ? (st as StatusOs) : 'abertas';
  const quadro = status === 'abertas' && ver !== 'lista';
  const hoje = hojeNoFuso();
  const podeMexer = pode(s.permissoes, 'os.criar');

  const { lista, resumo, painel } = await comEmpresa(contexto(s), async (tx) => {
    const lista = await listarOs(tx, status);
    const resumo = await resumoAssistencia(tx, hoje, pode(s.permissoes, 'dados.faturamento'));
    if (!quadro || lista.length === 0) return { lista, resumo, painel: null };
    // OS do painel: a escolhida no quadro ou a primeira da primeira coluna com OS
    const ordem = COLUNAS_QUADRO.flatMap((c) => lista.filter((o) => colunaDaOs(o.status) === c.chave));
    const escolhida = ordem.find((o) => o.id === osPedida) ?? ordem[0];
    if (!escolhida) return { lista, resumo, painel: null };
    const [os, orcamento, fotos, garantia] = [await lerOs(tx, escolhida.id), await lerOrcamento(tx, escolhida.id), await listarFotos(tx, escolhida.id, 'os'), await garantiaReparoPadrao(tx)];
    return { lista, resumo, painel: os && orcamento ? { os, orcamento, fotos: fotos.length, garantia } : null };
  });
  const h = await headers();
  const origem = origemDoApp(process.env, h.get('x-forwarded-host') ?? h.get('host'), h.get('x-forwarded-proto'));
  const filtros: [string, string][] = [['abertas', 'Abertas'], ...STATUS_OS.map((x) => [x, ROTULO_STATUS_OS[x]] as [string, string]), ['todas', 'Todas']];

  return (
    <div className="pagina">
      <header className="cabecalho-pagina cabecalho-com-acoes">
        <div>
          <h1>Assistência</h1>
          <p className="discreto">Ordens de serviço ligadas ao estoque e ao caixa da loja.{quadro ? ' Toque numa OS para ver os detalhes.' : ''}</p>
        </div>
        <div className="acoes-cabecalho">
          <Link href="/assistencia/servicos" className="botao-neutro botao-pequeno">Serviços e preços</Link>
          {podeMexer ? <Link href="/assistencia/nova" className="botao-principal botao-pequeno">Nova OS</Link> : null}
        </div>
      </header>

      <section className="cartoes-resumo cartoes-assistencia" aria-label="Resumo da assistência">
        <div className="cartao-numero"><span className="discreto">Abertas</span><strong className="numero">{resumo.abertas}</strong></div>
        <div className="cartao-numero"><span className="discreto">Aguardando aprovação</span><strong className="numero">{resumo.aguardandoAprovacao}</strong></div>
        <div className="cartao-numero"><span className="discreto">Entregas hoje</span><strong className="numero">{resumo.entregasHoje}</strong></div>
        {resumo.faturadoMes !== null ? (
          <div className="cartao-numero"><span className="discreto">Faturado em serviços (mês)</span><strong className="numero">{formatarReais(resumo.faturadoMes)}</strong></div>
        ) : null}
      </section>

      <nav className="filtros-situacao filtros-rolaveis" aria-label="Filtrar por situação">
        {filtros.map(([v, r]) => (
          <Link key={v} href={v === 'abertas' ? '/assistencia' : `/assistencia?status=${v}`} className="pilula" aria-current={status === v ? 'page' : undefined}>{r}</Link>
        ))}
      </nav>
      {status === 'abertas' ? (
        <p className="alternar-visao">
          {quadro ? <Link href="/assistencia?ver=lista">Ver em lista</Link> : <Link href="/assistencia">Ver no quadro</Link>}
        </p>
      ) : null}

      {quadro ? (
        lista.length === 0 ? <section className="painel"><SemOs status={status} podeMexer={podeMexer} /></section> : (
          <div className="quadro-assistencia">
            <div className="quadro-os" role="region" aria-label="Quadro da assistência" tabIndex={0}>
              {COLUNAS_QUADRO.map((col) => {
                const cards = lista.filter((o) => colunaDaOs(o.status) === col.chave);
                return (
                  <section key={col.chave} className="coluna-quadro" aria-labelledby={`col-${col.chave}`}>
                    <h2 id={`col-${col.chave}`} className="titulo-coluna">{col.titulo} <span className="numero discreto">{cards.length}</span></h2>
                    <ul className="cartoes-os">
                      {cards.map((o) => {
                        const prazo = prazoDaOs({ status: o.status, previsao: o.previsaoIso, desde: o.desde }, hoje);
                        const atual = painel?.os.id === o.id;
                        return (
                          <li key={o.id}>
                            <Link href={`/assistencia?os=${o.id}#painel-os`} className="cartao-os" aria-current={atual ? 'true' : undefined} scroll={false}>
                              <span className="discreto numero">{numeroOs(o.numero)}</span>
                              <span className="forte">{o.aparelho}</span>
                              {o.defeito ? <span className="defeito-cartao">{o.defeito}</span> : null}
                              <span className={`prazo-os prazo-${prazo.tom}`}>{prazo.texto}</span>
                              {o.status === 'aguardando_peca' || o.tipo === 'garantia' ? (
                                <span className="selos-cartao">
                                  {o.status === 'aguardando_peca' ? <span className="selo-exemplo">Aguardando peça</span> : null}
                                  {o.tipo === 'garantia' ? <span className="selo-exemplo">Garantia</span> : null}
                                </span>
                              ) : null}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                );
              })}
            </div>
            {painel ? (
              <PainelOs os={painel.os} orcamento={painel.orcamento} fotos={painel.fotos} garantia={painel.garantia}
                linkFotos={`${origem}/assistencia/${painel.os.id}/fotos`} podeMexer={podeMexer} />
            ) : null}
          </div>
        )
      ) : (
      <section className="painel">
        {lista.length === 0 ? <SemOs status={status} podeMexer={podeMexer} /> : (
          <div className="tabela-rolavel">
            <table className="tabela">
              <thead><tr><th scope="col">OS</th><th scope="col">Cliente</th><th scope="col">Aparelho</th><th scope="col">Situação</th><th scope="col">Previsão</th><th scope="col">Técnico</th></tr></thead>
              <tbody>
                {lista.map((o) => (
                  <tr key={o.id}>
                    <td data-rotulo="OS" className="forte"><Link href={`/assistencia/${o.id}`}>{numeroOs(o.numero)}</Link>{o.tipo === 'garantia' ? <span className="selo-exemplo">Garantia</span> : null}</td>
                    <td data-rotulo="Cliente">{o.cliente}</td>
                    <td data-rotulo="Aparelho">{o.aparelho}</td>
                    <td data-rotulo="Situação"><span className={`situacao situacao-os-${o.status}`}>{ROTULO_STATUS_OS[o.status]}</span></td>
                    <td data-rotulo="Previsão" className="numero">{o.previsao ?? '—'}</td>
                    <td data-rotulo="Técnico">{o.tecnico ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      )}
    </div>
  );
}

function SemOs({ status, podeMexer }: { status: string; podeMexer: boolean }) {
  const abertas = status === 'abertas' || status === 'todas';
  return (
    <SemResultado titulo={status === 'todas' ? 'Nenhuma OS ainda' : abertas ? 'Nenhuma OS aberta' : 'Nenhuma OS nesta situação'}
      dica={abertas ? 'Quando um aparelho chegar para conserto, abra a OS: o cliente recebe o comprovante e acompanha pelo link.' : 'Escolha outra situação ou veja todas as OS.'}>
      {abertas ? null : <Link href="/assistencia?status=todas" className="botao-neutro botao-pequeno">Ver todas</Link>}
      {podeMexer ? <Link href="/assistencia/nova" className="botao-principal botao-pequeno">Nova OS</Link> : null}
    </SemResultado>
  );
}
