import type { Metadata } from 'next';
import Link from 'next/link';
import { COLUNAS_QUADRO, hojeNoFuso, pode, ROTULO_STATUS_OS, STATUS_OS, type StatusOs } from '@gestorcell/core';
import { MoverOs } from './MoverOs.tsx';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { listarOs } from '@/lib/os/dados.ts';

export const metadata: Metadata = { title: 'Assistência · GestorCell' };

export default async function Assistencia({ searchParams }: { searchParams: Promise<{ status?: string; ver?: string }> }) {
  const s = await exigirPermissaoTela('os.ver');
  const { status: st, ver } = await searchParams;
  const status: StatusOs | 'abertas' | 'todas' = st === 'todas' ? 'todas' : (STATUS_OS as readonly string[]).includes(st ?? '') ? (st as StatusOs) : 'abertas';
  const lista = await comEmpresa(contexto(s), (tx) => listarOs(tx, status));
  const quadro = status === 'abertas' && ver !== 'lista';
  const podeMover = pode(s.permissoes, 'os.criar');
  const hoje = hojeNoFuso().split('-').reverse().slice(0, 2).join('/');
  const atrasada = (p: string | null) => {
    if (!p) return false;
    const [d, m] = p.split('/').map(Number);
    const [hd, hm] = hoje.split('/').map(Number);
    return m! < hm! || (m === hm && d! < hd!);
  };
  const filtros: [string, string][] = [['abertas', 'Abertas'], ...STATUS_OS.map((x) => [x, ROTULO_STATUS_OS[x]] as [string, string]), ['todas', 'Todas']];
  return (
    <div className="pagina">
      <header className="cabecalho-pagina cabecalho-com-acoes">
        <div>
          <h1>Assistência</h1>
          <p className="discreto">Ordens de serviço da loja.</p>
        </div>
        <div className="acoes-cabecalho">
          <Link href="/assistencia/servicos" className="botao-neutro botao-pequeno">Serviços e preços</Link>
          {pode(s.permissoes, 'os.criar') ? <Link href="/assistencia/nova" className="botao-principal botao-pequeno">Nova OS</Link> : null}
        </div>
      </header>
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
        lista.length === 0 ? <section className="painel"><p className="estado-vazio">Nenhuma OS aqui.</p></section> : (
          <div className="quadro-os" role="region" aria-label="Quadro da assistência" tabIndex={0}>
            {COLUNAS_QUADRO.map((col) => {
              const cards = lista.filter((o) => o.status === col);
              return (
                <section key={col} className="coluna-quadro" aria-labelledby={`col-${col}`}>
                  <h2 id={`col-${col}`} className="titulo-coluna">{ROTULO_STATUS_OS[col]} <span className="numero discreto">{cards.length}</span></h2>
                  <ul className="cartoes-os">
                    {cards.map((o) => {
                      const numero = `OS ${String(o.numero).padStart(6, '0')}`;
                      return (
                        <li key={o.id} className="cartao-os">
                          <Link href={`/assistencia/${o.id}`} className="forte">{numero}</Link>
                          <span>{o.aparelho}</span>
                          <span className="discreto">{o.cliente}{o.tecnico ? ` · ${o.tecnico}` : ''}</span>
                          {o.previsao ? <span className={atrasada(o.previsao) ? 'texto-alerta forte' : 'discreto'}>Previsão {o.previsao}{atrasada(o.previsao) ? ' (atrasada)' : ''}</span> : null}
                          {o.tipo === 'garantia' ? <span className="selo-exemplo">Garantia</span> : null}
                          {podeMover ? <MoverOs id={o.id} status={o.status} numero={numero} /> : null}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
        )
      ) : (
      <section className="painel">
        {lista.length === 0 ? <p className="estado-vazio">Nenhuma OS aqui.</p> : (
          <div className="tabela-rolavel">
            <table className="tabela">
              <thead><tr><th scope="col">OS</th><th scope="col">Cliente</th><th scope="col">Aparelho</th><th scope="col">Situação</th><th scope="col">Previsão</th><th scope="col">Técnico</th></tr></thead>
              <tbody>
                {lista.map((o) => (
                  <tr key={o.id}>
                    <td data-rotulo="OS" className="forte"><Link href={`/assistencia/${o.id}`}>OS {String(o.numero).padStart(6, '0')}</Link>{o.tipo === 'garantia' ? <span className="selo-exemplo">Garantia</span> : null}</td>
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
