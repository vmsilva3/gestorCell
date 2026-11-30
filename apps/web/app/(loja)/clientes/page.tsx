import type { Metadata } from 'next';
import Link from 'next/link';
import { formatarAniversario, formatarReais, formatarWhatsapp, hojeNoFuso, idade, mensagemAniversario, mensagemPosVenda, pode, type PeriodoAniversario } from '@gestorcell/core';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { aniversariantes, listaPosVenda, listarClientes } from '@/lib/clientes/dados.ts';
import { linkWhatsapp } from '@/lib/recibo/regras.ts';

export const metadata: Metadata = { title: 'Clientes · GestorCell' };

const ROTULO_PERIODO: Record<PeriodoAniversario, string> = { dia: 'Hoje', semana: 'Próximos 7 dias', mes: 'Este mês' };

export default async function Clientes({ searchParams }: { searchParams: Promise<{ ver?: string; periodo?: string; busca?: string }> }) {
  const s = await exigirPermissaoTela('clientes.ver');
  const q = await searchParams;
  const ver = q.ver === 'posvenda' || q.ver === 'aniversariantes' ? q.ver : 'todos';
  const periodo: PeriodoAniversario = q.periodo === 'dia' || q.periodo === 'mes' ? q.periodo : 'semana';
  const busca = (q.busca ?? '').slice(0, 80);
  const hoje = hojeNoFuso();
  const dados = await comEmpresa(contexto(s), async (tx) => ({
    todos: ver === 'todos' ? await listarClientes(tx, busca) : [],
    posVenda: ver === 'posvenda' ? await listaPosVenda(tx, hoje) : [],
    aniv: ver === 'aniversariantes' ? await aniversariantes(tx, hoje, periodo) : [],
  }));
  return (
    <div className="pagina">
      <header className="cabecalho-pagina cabecalho-com-acoes">
        <div>
          <h1>Clientes</h1>
          <p className="discreto">Cadastro, ficha de cada cliente, pós-venda e aniversariantes. As mensagens abrem no WhatsApp; nada é enviado sozinho.</p>
        </div>
        {pode(s.permissoes, 'clientes.editar') ? (
          <div className="acoes-cabecalho">
            <Link href="/clientes/importar" className="botao-neutro botao-pequeno">Importar planilha</Link>
            <Link href="/clientes/novo" className="botao-principal botao-pequeno">Novo cliente</Link>
          </div>
        ) : null}
      </header>
      <nav className="abas-estoque" aria-label="Listas de clientes">
        <Link href="/clientes" className="aba" aria-current={ver === 'todos' ? 'page' : undefined}>Todos</Link>
        <Link href="/clientes?ver=posvenda" className="aba" aria-current={ver === 'posvenda' ? 'page' : undefined}>Pós-venda</Link>
        <Link href="/clientes?ver=aniversariantes" className="aba" aria-current={ver === 'aniversariantes' ? 'page' : undefined}>Aniversariantes</Link>
      </nav>

      {ver === 'todos' ? (
        <section className="painel" aria-labelledby="t-todos-clientes">
          <h2 id="t-todos-clientes" className="visualmente-oculto">Todos os clientes</h2>
          <form className="busca-estoque" action="/clientes">
            <label htmlFor="busca-clientes" className="visualmente-oculto">Buscar cliente</label>
            <input id="busca-clientes" name="busca" defaultValue={busca} placeholder="Nome, WhatsApp ou CPF" />
            <button type="submit" className="botao-neutro botao-pequeno">Buscar</button>
          </form>
          {dados.todos.length === 0 ? <p className="estado-vazio">{busca ? 'Nenhum cliente encontrado.' : 'Nenhum cliente ainda. Eles entram pela venda, pela OS ou pelo botão Novo cliente.'}</p> : (
            <ul className="lista-contas">
              {dados.todos.map((c) => (
                <li key={c.id} className="conta">
                  <div className="conta-dados">
                    <Link href={`/clientes/${c.id}`} className="forte">{c.nome}</Link>
                    <span className="discreto">{c.whatsapp ? formatarWhatsapp(c.whatsapp) : 'sem WhatsApp'}{c.ultimaCompra ? ` · última compra ${c.ultimaCompra}` : ''}</span>
                  </div>
                  <div className="conta-valores">
                    {c.totalGasto ? <span className="numero">comprou {formatarReais(c.totalGasto)}</span> : null}
                    {c.devendo ? <span className="texto-alerta numero">deve {formatarReais(c.devendo)}</span> : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {ver === 'posvenda' ? (
        <section className="painel" aria-labelledby="t-posvenda">
          <h2 id="t-posvenda">Pós-venda de hoje</h2>
          <p className="discreto">Quem comprou há 7, 15, 30 e 90 dias. A mensagem muda conforme o tempo da compra.</p>
          {dados.posVenda.length === 0 ? <p className="estado-vazio">Ninguém completa 7, 15, 30 ou 90 dias de compra hoje.</p> : (
            <ul className="lista-contas">
              {dados.posVenda.map((p) => {
                const zap = linkWhatsapp(p.whatsapp, mensagemPosVenda({ cliente: p.nome, loja: s.empresaNome, dias: p.marco, produto: p.produto }));
                return (
                  <li key={p.vendaId} className="conta">
                    <div className="conta-dados">
                      <Link href={`/clientes/${p.clienteId}`} className="forte">{p.nome}</Link>
                      <span className="discreto">Comprou há {p.marco} dias · VD {String(p.numero).padStart(6, '0')}{p.produto ? ` · ${p.produto}` : ''}</span>
                    </div>
                    <div className="conta-valores">
                      {zap ? <a href={zap} target="_blank" rel="noreferrer" className="botao-neutro botao-pequeno">Mandar no WhatsApp</a> : <span className="discreto">sem WhatsApp</span>}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}

      {ver === 'aniversariantes' ? (
        <section className="painel" aria-labelledby="t-aniv">
          <h2 id="t-aniv">Aniversariantes</h2>
          <nav className="filtros-situacao" aria-label="Período">
            {(['dia', 'semana', 'mes'] as const).map((p) => <Link key={p} href={`/clientes?ver=aniversariantes&periodo=${p}`} className="pilula" aria-current={periodo === p ? 'page' : undefined}>{ROTULO_PERIODO[p]}</Link>)}
          </nav>
          {dados.aniv.length === 0 ? <p className="estado-vazio">Nenhum aniversariante nesse período. O aniversário entra no cadastro do cliente.</p> : (
            <ul className="lista-contas">
              {dados.aniv.map((a) => {
                const zap = linkWhatsapp(a.whatsapp, mensagemAniversario({ cliente: a.nome, loja: s.empresaNome }));
                const anos = idade(a.aniversario, hoje);
                return (
                  <li key={a.id} className="conta">
                    <div className="conta-dados">
                      <Link href={`/clientes/${a.id}`} className="forte">{a.nome}</Link>
                      <span className="discreto">{formatarAniversario(a.aniversario).slice(0, 5)}{a.dias === 0 ? ' · hoje' : a.dias < 7 ? ` · em ${a.dias} dia${a.dias > 1 ? 's' : ''}` : ''}{anos !== null && a.dias === 0 ? ` · ${anos} anos` : ''} · já gastou {formatarReais(a.totalGasto)}</span>
                    </div>
                    <div className="conta-valores">
                      {zap ? <a href={zap} target="_blank" rel="noreferrer" className="botao-neutro botao-pequeno">Dar parabéns</a> : <span className="discreto">sem WhatsApp</span>}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}
