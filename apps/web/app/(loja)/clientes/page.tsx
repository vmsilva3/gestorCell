import type { Metadata } from 'next';
import { SemResultado } from '@/components/SemResultado.tsx';
import Link from 'next/link';
import {
  formatarReais, formatarWhatsapp, hojeNoFuso, MARCOS_POS_VENDA, mensagemAniversario, mensagemPosVenda, pode, podeVerValoresDoCliente, ROTULO_STATUS_OS, rotuloAniversario,
  SUGESTAO_POS_VENDA, type MarcoPosVenda, type StatusOs,
} from '@gestorcell/core';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { aniversariantes, contarClientes, lerCliente, linkAvaliacao, listaPosVenda, listarClientes } from '@/lib/clientes/dados.ts';
import { situacaoCrediarioCliente, tomOrigem } from '@/lib/clientes/regras.ts';
import { linkWhatsapp } from '@/lib/recibo/regras.ts';
import { EtiquetaImei } from '@/components/EtiquetaImei.tsx';
import { MarcarFeito } from './Formularios.tsx';

export const metadata: Metadata = { title: 'Clientes · Givtec' };

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

function Origem({ origem }: { origem: string | null }) {
  if (!origem) return <span className="discreto">—</span>;
  const tom = tomOrigem(origem);
  return <span className={`selo-cred${tom === 'azul' ? ' selo-origem-azul' : tom === 'leve' ? ' selo-cred-leve' : ''}`}>{origem}</span>;
}

export default async function Clientes({ searchParams }: { searchParams: Promise<{ ver?: string; marco?: string; busca?: string; cliente?: string }> }) {
  const s = await exigirPermissaoTela('clientes.ver');
  const q = await searchParams;
  const ver = q.ver === 'posvenda' || q.ver === 'aniversariantes' ? q.ver : 'todos';
  const marco: MarcoPosVenda = MARCOS_POS_VENDA.find((m) => String(m) === q.marco) ?? 7;
  const busca = (q.busca ?? '').slice(0, 80);
  const hoje = hojeNoFuso();
  const podeEditar = pode(s.permissoes, 'clientes.editar');
  // gasto e crediário: só quem vê financeiro ou faturamento (o técnico e o vendedor, por padrão, não)
  const verValores = podeVerValoresDoCliente(s.permissoes);

  const dados = await comEmpresa(contexto(s), async (tx) => {
    if (ver === 'posvenda') return { ver, lista: await listaPosVenda(tx, hoje), avaliacao: await linkAvaliacao(tx) } as const;
    if (ver === 'aniversariantes') return { ver, lista: await aniversariantes(tx, hoje) } as const;
    const lista = await listarClientes(tx, busca, hoje);
    // o cliente pedido pode estar fora das 300 primeiras linhas (veio do pós-venda ou dos aniversariantes)
    const pedido = q.cliente ? await lerCliente(tx, q.cliente, hoje) : null;
    const ficha = pedido ?? (lista[0] ? await lerCliente(tx, lista[0].id, hoje) : null);
    return { ver, lista, total: busca ? lista.length : await contarClientes(tx), ficha } as const;
  });

  const urlTodos = (m: Record<string, string>) => `/clientes?${new URLSearchParams({ ...(busca ? { busca } : {}), ...m })}`;

  return (
    <div className="pagina pagina-clientes">
      <header className="cabecalho-pagina cabecalho-com-acoes">
        <div>
          <h1>Clientes</h1>
          <p className="discreto">{verValores ? 'Quem compra, quanto já gastou e com quem falar hoje.' : 'Quem compra e com quem falar hoje.'}</p>
        </div>
        {podeEditar ? (
          <div className="acoes-cabecalho">
            <Link href="/clientes/importar" className="botao-neutro">Importar planilha</Link>
            <Link href="/clientes/novo" className="botao-principal">Novo cliente</Link>
          </div>
        ) : null}
      </header>
      <nav className="abas-clientes" aria-label="Listas de clientes">
        <Link href="/clientes" className="aba-clientes" aria-current={ver === 'todos' ? 'page' : undefined}>Todos os clientes</Link>
        <Link href="/clientes?ver=posvenda" className="aba-clientes" aria-current={ver === 'posvenda' ? 'page' : undefined}>Pós-venda</Link>
        <Link href="/clientes?ver=aniversariantes" className="aba-clientes" aria-current={ver === 'aniversariantes' ? 'page' : undefined}>Aniversariantes</Link>
      </nav>

      {dados.ver === 'todos' ? (
        <div className="colunas colunas-clientes">
          <section className="painel clientes-lista" aria-labelledby="t-todos-clientes">
            <div className="topo-lista-clientes">
              <h2 id="t-todos-clientes">{busca ? plural(dados.total, 'cliente encontrado', 'clientes encontrados') : plural(dados.total, 'cliente', 'clientes')}</h2>
              <form className="busca-estoque" action="/clientes">
                <label htmlFor="busca-clientes" className="visualmente-oculto">Buscar cliente por nome, WhatsApp ou CPF</label>
                <input id="busca-clientes" name="busca" defaultValue={busca} placeholder="Nome, WhatsApp ou CPF" />
                <button type="submit" className="botao-neutro botao-pequeno">Buscar</button>
              </form>
            </div>
            {dados.lista.length === 0 ? (busca ? (
              <SemResultado titulo={`Nenhum cliente com “${busca}”`} dica="Confira o nome, o WhatsApp ou o CPF. Cliente novo? Cadastre.">
                <Link href="/clientes" className="botao-neutro botao-pequeno">Limpar busca</Link>
                {podeEditar ? <Link href="/clientes/novo" className="botao-principal botao-pequeno">Novo cliente</Link> : null}
              </SemResultado>
            ) : (
              <SemResultado titulo="Nenhum cliente ainda" dica="Eles entram pela venda, pela OS ou pelo botão Novo cliente.">
                {podeEditar ? <Link href="/clientes/novo" className="botao-principal botao-pequeno">Novo cliente</Link> : null}
              </SemResultado>
            )) : (
              <div className="tabela-rolavel">
                <table className="tabela tabela-clientes tabela-lista-clientes">
                  <thead>
                    <tr>
                      <th scope="col">Cliente e WhatsApp</th><th scope="col">Origem</th><th scope="col" className="direita">Compras</th>
                      {verValores ? <><th scope="col" className="direita">Total gasto</th><th scope="col">Crediário</th></> : null}<th scope="col" className="direita" title="Garantias ativas">Garantias</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dados.lista.map((c) => {
                      const cred = verValores ? situacaoCrediarioCliente(c, formatarReais) : null;
                      return (
                        <tr key={c.id} aria-current={c.id === dados.ficha?.id ? 'true' : undefined}>
                          <td data-rotulo="Cliente" className="celula-cliente">
                            <Link href={`${urlTodos({ cliente: c.id })}#resumo`} className="link-cliente">{c.nome}</Link>
                            <span className="zap-cliente numero">{c.whatsapp ? formatarWhatsapp(c.whatsapp) : 'sem WhatsApp'}</span>
                            <span className="numeros-celular numero">
                              {plural(c.compras, 'compra', 'compras')}{verValores ? ` · ${formatarReais(c.totalGasto)}` : ''} · {plural(c.garantias, 'garantia ativa', 'garantias ativas')}
                            </span>
                          </td>
                          <td data-rotulo="Origem" className={c.origem ? undefined : 'celula-vazia'}><Origem origem={c.origem} /></td>
                          <td data-rotulo="Compras" className="direita numero so-computador">{c.compras}</td>
                          {verValores ? (
                            <>
                              <td data-rotulo="Total gasto" className="direita numero so-computador">{formatarReais(c.totalGasto)}</td>
                              <td data-rotulo="Crediário" className={cred ? undefined : 'celula-vazia'}>
                                {cred ? <span className={cred.atraso ? 'selo-cred selo-cred-grave' : 'cred-texto'}>{cred.texto}</span> : '—'}
                              </td>
                            </>
                          ) : null}
                          <td data-rotulo="Garantias ativas" className="direita numero so-computador">{c.garantias}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {dados.ficha ? (() => {
            const f = dados.ficha;
            const concluidas = f.compras.filter((v) => v.status === 'concluida').length;
            const ultimaOs = f.os[0];
            return (
              <section className="painel clientes-resumo" id="resumo" aria-labelledby="t-resumo-cliente">
                <h2 id="t-resumo-cliente">{f.nome}</h2>
                <dl className="lista-resumo">
                  <dt>Cliente desde</dt><dd>{f.criadoEm.slice(3)}</dd>
                  <dt>Compras</dt><dd className="numero">{concluidas}{verValores ? ` · ${formatarReais(f.totalGasto)}` : ''}</dd>
                  <dt>Indicou</dt><dd>{f.indicou ? plural(f.indicou, 'cliente', 'clientes') : '—'}</dd>
                  {f.indicadoPor ? <><dt>Indicado por</dt><dd><Link href={`${urlTodos({ cliente: f.indicadoPor.id })}#resumo`}>{f.indicadoPor.nome}</Link></dd></> : null}
                  <dt>Último aparelho</dt><dd>{f.aparelhos[0]?.descricao.split(' · ')[0] ?? '—'}</dd>
                  <dt>OS</dt>
                  <dd>{ultimaOs ? <Link href={`/assistencia/${ultimaOs.id}`}>{ultimaOs.aparelho} · {ROTULO_STATUS_OS[ultimaOs.status as StatusOs]}{ultimaOs.garantiaFim ? ` (garantia até ${ultimaOs.garantiaFim.slice(0, 5)})` : ''}</Link> : '—'}</dd>
                </dl>
                {f.aparelhos.length ? (
                  <>
                    <div className="divisor" />
                    <h3 className="titulo-resumo">Aparelhos comprados</h3>
                    <ul className="aparelhos-cliente">
                      {f.aparelhos.slice(0, 5).map((a, n) => (
                        <li key={n}>
                          {a.itemId ? <Link href={`/estoque/${a.itemId}`}>{a.descricao.split(' · ')[0]}</Link> : <span>{a.descricao.split(' · ')[0]}</span>}
                          <EtiquetaImei imei={a.imei} serial={a.serial} />
                        </li>
                      ))}
                    </ul>
                  </>
                ) : null}
                <div className="linha-acao">
                  {pode(s.permissoes, 'venda.criar') ? <Link href={`/vender?cliente=${f.id}`} className="botao-principal">Nova venda</Link> : null}
                  {f.whatsapp ? <a href={linkWhatsapp(f.whatsapp, '')} target="_blank" rel="noreferrer" className="botao-neutro">Abrir WhatsApp</a> : null}
                  <Link href={`/clientes/${f.id}`} className="botao-neutro">Ver ficha completa</Link>
                </div>
              </section>
            );
          })() : null}
        </div>
      ) : null}

      {dados.ver === 'posvenda' ? (() => {
        const daJanela = dados.lista.filter((p) => p.marco === marco);
        return (
          <section className="painel posvenda" aria-labelledby="t-posvenda">
            <h2 id="t-posvenda">Pós-venda: quem comprou há</h2>
            <nav className="janelas-posvenda" aria-label="Tempo da compra">
              {MARCOS_POS_VENDA.map((m) => (
                <Link key={m} href={`/clientes?ver=posvenda&marco=${m}`} className="pilula" aria-current={m === marco ? 'page' : undefined}>
                  {m} dias · {dados.lista.filter((p) => p.marco === m).length}
                </Link>
              ))}
            </nav>
            <p className="discreto">Sugestão para esta janela: <b className="forte">{SUGESTAO_POS_VENDA[marco]}</b>. O sistema não envia nada sozinho: você abre a conversa e escreve.</p>
            {marco === 15 && !dados.avaliacao && pode(s.permissoes, 'config.loja') ? (
              <p className="aviso">Para a mensagem levar o link de avaliação, cadastre-o em <Link href="/configuracoes?aba=loja#t-posvenda-cfg">Configurações</Link>.</p>
            ) : null}
            {daJanela.length === 0 ? <p className="estado-vazio">Ninguém para chamar nesta janela.</p> : (
              <ul className="lista-posvenda">
                {daJanela.map((p) => (
                  <li key={p.vendaId}>
                    <div className="posvenda-dados">
                      <Link href={`/clientes?cliente=${p.clienteId}#resumo`} className="link-cliente">{p.nome}</Link>
                      <span className="discreto">{[p.produto, `${p.quando} · há ${p.dias} dias`, p.origem].filter(Boolean).join(' · ')}</span>
                    </div>
                    <div className="posvenda-acoes">
                      {p.whatsapp ? (
                        <a href={linkWhatsapp(p.whatsapp, mensagemPosVenda({ cliente: p.nome, loja: s.empresaNome, dias: p.marco, produto: p.produto, avaliacao: dados.avaliacao }))}
                          target="_blank" rel="noreferrer" className="botao-zap">Abrir WhatsApp<span className="visualmente-oculto"> de {p.nome}</span></a>
                      ) : <span className="discreto">sem WhatsApp</span>}
                      {podeEditar ? <MarcarFeito vendaId={p.vendaId} marco={p.marco} nome={p.nome} /> : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })() : null}

      {dados.ver === 'aniversariantes' ? (
        <section className="painel" aria-labelledby="t-aniv">
          <h2 id="t-aniv">Aniversariantes dos próximos 30 dias</h2>
          {dados.lista.length === 0 ? <p className="estado-vazio">Nenhum aniversariante nos próximos 30 dias. O aniversário entra no cadastro do cliente.</p> : (
            <div className="tabela-rolavel">
              <table className="tabela tabela-clientes">
                <thead><tr><th scope="col">Cliente</th><th scope="col">Aniversário</th>{verValores ? <th scope="col" className="direita">Total gasto</th> : null}<th scope="col">Origem</th><th scope="col"><span className="visualmente-oculto">Ação</span></th></tr></thead>
                <tbody>
                  {dados.lista.map((a) => (
                    <tr key={a.id}>
                      <td data-rotulo="Cliente"><Link href={`/clientes?cliente=${a.id}#resumo`} className="link-cliente">{a.nome}</Link></td>
                      <td data-rotulo="Aniversário" className="numero">{rotuloAniversario(a.aniversario, hoje)}</td>
                      {verValores ? <td data-rotulo="Total gasto" className="direita numero">{formatarReais(a.totalGasto)}</td> : null}
                      <td data-rotulo="Origem"><Origem origem={a.origem} /></td>
                      <td data-rotulo="" className="direita celula-acao">
                        {a.whatsapp ? (
                          <a href={linkWhatsapp(a.whatsapp, mensagemAniversario({ cliente: a.nome, loja: s.empresaNome }))} target="_blank" rel="noreferrer" className="botao-zap">
                            Abrir WhatsApp<span className="visualmente-oculto"> de {a.nome}</span>
                          </a>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
