import type { Metadata } from 'next';
import Link from 'next/link';
import { pode, ROTULO_STATUS_OS, STATUS_OS, type StatusOs } from '@gestorcell/core';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { listarOs } from '@/lib/os/dados.ts';

export const metadata: Metadata = { title: 'Assistência · GestorCell' };

export default async function Assistencia({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const s = await exigirPermissaoTela('os.ver');
  const { status: st } = await searchParams;
  const status: StatusOs | 'abertas' | 'todas' = st === 'todas' ? 'todas' : (STATUS_OS as readonly string[]).includes(st ?? '') ? (st as StatusOs) : 'abertas';
  const lista = await comEmpresa(contexto(s), (tx) => listarOs(tx, status));
  const filtros: [string, string][] = [['abertas', 'Abertas'], ...STATUS_OS.map((x) => [x, ROTULO_STATUS_OS[x]] as [string, string]), ['todas', 'Todas']];
  return (
    <div className="pagina">
      <header className="cabecalho-pagina cabecalho-com-acoes">
        <div>
          <h1>Assistência</h1>
          <p className="discreto">Ordens de serviço da loja.</p>
        </div>
        {pode(s.permissoes, 'os.criar') ? <Link href="/assistencia/nova" className="botao-principal botao-pequeno">Nova OS</Link> : null}
      </header>
      <nav className="filtros-situacao filtros-rolaveis" aria-label="Filtrar por situação">
        {filtros.map(([v, r]) => (
          <Link key={v} href={v === 'abertas' ? '/assistencia' : `/assistencia?status=${v}`} className="pilula" aria-current={status === v ? 'page' : undefined}>{r}</Link>
        ))}
      </nav>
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
    </div>
  );
}
