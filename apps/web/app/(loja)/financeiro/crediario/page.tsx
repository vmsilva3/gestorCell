import type { Metadata } from 'next';
import { Fragment } from 'react';
import Link from 'next/link';
import { encargosAtraso, formatarPercentualBps, formatarReais, hojeNoFuso, mensagemCobranca, pode } from '@gestorcell/core';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { contaPadraoDaBaixa, listarContasFinanceiras } from '@/lib/financeiro/contas.ts';
import { clientesComLimite, configCrediario, crediarioEmAberto, fichaCrediario, recebidoNoMes } from '@/lib/financeiro/crediario.ts';
import {
  agruparCrediarios, linhaCliente, nomeParcela, numeroParcela, primeiraAberta, resumirClientes, rotuloCrediario, rotuloSituacao, situacaoParcela, textoEncargos, tomAtraso,
  type CrediarioDaFicha, type SituacaoParcela,
} from '@/lib/financeiro/crediario-regras.ts';
import { linkWhatsapp } from '@/lib/recibo/regras.ts';
import { ConfigCrediario, DefinirLimite, ReceberParcela } from './Formularios.tsx';

export const metadata: Metadata = { title: 'Crediário · GestorCell' };
const data = (iso: string) => iso.split('-').reverse().join('/');
const diaMes = (iso: string) => data(iso).slice(0, 5);
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

function Selo({ s }: { s: SituacaoParcela }) {
  const classe = s.tipo === 'atraso' ? `selo-cred-${s.tom}` : s.tipo === 'hoje' ? 'selo-cred-leve' : s.tipo === 'paga' ? 'selo-cred-paga' : '';
  return <span className={`selo-cred ${classe}`}>{rotuloSituacao(s)}</span>;
}

export default async function Crediario({ searchParams }: { searchParams: Promise<{ cliente?: string; receber?: string; parcial?: string; quitada?: string }> }) {
  const s = await exigirPermissaoTela('financeiro.ver');
  const q = await searchParams;
  const hoje = hojeNoFuso();
  const [clientes, recebido, limites, cfg, contas, contaPadrao] = await comEmpresa(contexto(s), async (tx) => [
    await crediarioEmAberto(tx), await recebidoNoMes(tx, hoje), await clientesComLimite(tx), await configCrediario(tx),
    await listarContasFinanceiras(tx, true), await contaPadraoDaBaixa(tx),
  ] as const);
  const linhas = clientes.map((c) => ({ ...c, linha: linhaCliente(c.parcelas, hoje) }));
  const resumo = resumirClientes(linhas.map((l) => l.linha));
  const escolhidoId = q.cliente ?? linhas[0]?.id;
  const ficha = escolhidoId ? await comEmpresa(contexto(s), (tx) => fichaCrediario(tx, escolhidoId)) : null;
  const crediarios = ficha ? agruparCrediarios(ficha.parcelas) : [];

  const podeEditar = pode(s.permissoes, 'financeiro.editar');
  const opcoes = contas.map((c) => ({ id: c.id, nome: c.nome }));
  const urlFicha = (m: Record<string, string> = {}) => `/financeiro/crediario?${new URLSearchParams({ ...(ficha ? { cliente: ficha.id } : {}), ...m })}`;
  const encargosDe = (p: { valor: number; valorPago: number; vencimento: string }) =>
    encargosAtraso({ falta: p.valor - p.valorPago, vencimento: p.vencimento, hoje, multaBps: cfg.multaBps, jurosMesBps: cfg.jurosMesBps }).total;

  const abertas = crediarios.flatMap((g) => g.parcelas.filter((p) => !p.pagoEm).map((p) => ({ p, g })));
  const proxima = abertas.length ? abertas.reduce((a, b) => (b.p.vencimento < a.p.vencimento ? b : a)) : null;
  const receber = podeEditar && q.receber ? abertas.find((x) => x.p.id === q.receber) ?? null : null;
  const cobrar = abertas.filter((x) => x.p.vencimento <= hoje);
  const zap = ficha ? linkWhatsapp(ficha.whatsapp, mensagemCobranca({
    cliente: ficha.nome, loja: s.empresaNome, formatar: formatarReais,
    parcelas: (cobrar.length ? cobrar : proxima ? [proxima] : []).map(({ p }) => ({ vencimento: data(p.vencimento), valor: p.valor - p.valorPago })),
  })) : null;

  // Com mais de um crediário, o botão único do fim da ficha só alcançava a parcela
  // mais antiga: a baixa parcial vai para cada parcela que pode receber. Dois botões
  // não cabem numa coluna da tabela: eles ficam numa linha própria, logo abaixo.
  const parcialNaLinha = crediarios.length > 1;

  const tabelaParcelas = (g: CrediarioDaFicha) => {
    const primeira = primeiraAberta(g);
    return (
      <div className="tabela-rolavel">
        <table className="tabela tabela-parcelas">
          <thead><tr><th scope="col">Parcela</th><th scope="col">Vencimento</th><th scope="col" className="direita">Valor</th><th scope="col">Situação</th>{parcialNaLinha ? null : <th scope="col"><span className="visualmente-oculto">Ação</span></th>}</tr></thead>
          <tbody>
            {g.parcelas.map((p) => {
              const falta = p.valor - p.valorPago;
              const enc = p.pagoEm ? 0 : encargosDe(p);
              const n = numeroParcela(p);
              const podeReceber = podeEditar && primeira?.id === p.id;
              const receberLink = (
                <Link href={`${urlFicha({ receber: p.id })}#receber`} className="botao-principal botao-pequeno">Receber<span className="visualmente-oculto"> {nomeParcela(p)} de {ficha!.nome}</span></Link>
              );
              return (
                <Fragment key={p.id}>
                  <tr className={parcialNaLinha && podeReceber ? 'parcela-com-acoes' : undefined}>
                    <td data-rotulo="Parcela">{n}</td>
                    <td data-rotulo="Vencimento" className="numero">{data(p.vencimento)}</td>
                    <td data-rotulo="Valor" className="direita numero">
                      <span>
                        {formatarReais(p.pagoEm ? p.valor : falta)}{enc ? ` + juros ${formatarReais(enc)}` : ''}
                        {!p.pagoEm && p.valorPago > 0 ? <span className="discreto"> (de {formatarReais(p.valor)})</span> : null}
                      </span>
                    </td>
                    <td data-rotulo="Situação"><Selo s={situacaoParcela(p, hoje)} /></td>
                    {parcialNaLinha ? null : <td data-rotulo="" className="direita celula-acao">{podeReceber ? receberLink : null}</td>}
                  </tr>
                  {parcialNaLinha && podeReceber ? (
                    <tr className="linha-acoes-parcela">
                      <td data-rotulo="" colSpan={4} className="celula-acao">
                        <div className="acoes-parcela">
                          <Link href={`${urlFicha({ receber: p.id, parcial: '1' })}#receber`} className="botao-neutro botao-pequeno">Baixa parcial<span className="visualmente-oculto"> da {nomeParcela(p)} de {ficha!.nome}</span></Link>
                          {receberLink}
                        </div>
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="pagina pagina-crediario">
      <header className="cabecalho-pagina cabecalho-com-acoes">
        <div>
          <h1>Crediário</h1>
          <p className="discreto">Quem comprou parcelado na loja, quanto falta e quem está atrasado.</p>
        </div>
        {podeEditar || pode(s.permissoes, 'venda.criar') ? (
          <div className="acoes-cabecalho">
            {podeEditar ? <Link href="/financeiro/crediario/importar" className="botao-neutro" title="Parcelas de crediário de outro sistema ou do caderno">Importar crediário</Link> : null}
            {pode(s.permissoes, 'venda.criar') ? <Link href="/vender" className="botao-principal">Novo crediário</Link> : null}
          </div>
        ) : null}
      </header>

      <div className="cartoes-crediario">
        <div className="cartao-numero"><span className="discreto">Em aberto</span><strong className="numero">{formatarReais(resumo.emAberto)}</strong><span className="cartao-sub">{plural(resumo.clientes, 'cliente', 'clientes')}</span></div>
        <div className="cartao-numero"><span className="discreto">Em atraso</span><strong className={resumo.emAtraso ? 'numero texto-alerta' : 'numero'}>{formatarReais(resumo.emAtraso)}</strong><span className="cartao-sub">{plural(resumo.clientesAtraso, 'cliente', 'clientes')}</span></div>
        <div className="cartao-numero"><span className="discreto">Recebido no mês</span><strong className="numero">{formatarReais(recebido.valor)}</strong><span className="cartao-sub">{plural(recebido.parcelas, 'parcela', 'parcelas')}</span></div>
      </div>

      <div className="colunas colunas-crediario">
        <section className="painel crediario-lista" aria-labelledby="t-clientes-cred">
          <h2 id="t-clientes-cred">Clientes com crediário</h2>
          {linhas.length === 0 ? <p className="estado-vazio">Ninguém devendo no crediário.</p> : (
            <div className="tabela-rolavel">
              <table className="tabela">
                <thead><tr><th scope="col">Cliente</th><th scope="col" className="direita">Em aberto</th><th scope="col">Atraso</th><th scope="col">Próximo vencimento</th></tr></thead>
                <tbody>
                  {linhas.map((c) => (
                    <tr key={c.id} aria-current={c.id === ficha?.id ? 'true' : undefined}>
                      <td data-rotulo="Cliente"><Link href={`/financeiro/crediario?cliente=${c.id}#ficha`} className="link-cliente">{c.nome}</Link></td>
                      <td data-rotulo="Em aberto" className="direita numero">{formatarReais(c.linha.emAberto)}</td>
                      <td data-rotulo="Atraso">{c.linha.diasAtraso ? <span className={`selo-cred selo-cred-${tomAtraso(c.linha.diasAtraso)}`}>{plural(c.linha.diasAtraso, 'dia', 'dias')}</span> : '—'}</td>
                      <td data-rotulo="Próximo vencimento" className="numero">{c.linha.proximo ? diaMes(c.linha.proximo) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {ficha ? (
          <section className="painel crediario-ficha" id="ficha" aria-labelledby="t-ficha-cred">
            <h2 id="t-ficha-cred">{ficha.nome}</h2>
            {q.quitada !== undefined ? (
              <p className="aviso-ok" role="status">Parcela quitada{Number(q.quitada) > 0 ? ` (com ${formatarReais(Number(q.quitada))} de multa e juros)` : ''}.</p>
            ) : null}
            <dl className="lista-dados">
              {crediarios.length === 1 ? (
                <>
                  <dt>Venda</dt>
                  <dd>{crediarios[0]!.venda ? <Link href={`/vendas/${crediarios[0]!.venda.id}`}>{rotuloCrediario(crediarios[0]!)}</Link> : rotuloCrediario(crediarios[0]!)}</dd>
                </>
              ) : null}
              <dt>Limite do cliente</dt><dd className="numero">{ficha.limite !== null ? formatarReais(ficha.limite) : 'Sem limite'}</dd>
              <dt>Juros após vencimento</dt><dd>{textoEncargos(cfg.multaBps, cfg.jurosMesBps)}</dd>
            </dl>
            {crediarios.length === 0 ? <p className="estado-vazio">Nada em aberto no crediário deste cliente.</p> : crediarios.length === 1 ? tabelaParcelas(crediarios[0]!) : crediarios.map((g) => (
              <div key={g.chave} className="crediario-grupo">
                <h3>{g.venda ? <Link href={`/vendas/${g.venda.id}`}>{rotuloCrediario(g)}</Link> : rotuloCrediario(g)}</h3>
                {tabelaParcelas(g)}
              </div>
            ))}
            {abertas.length ? (
              <div className="linha-acao">
                {zap ? <a href={zap} target="_blank" rel="noreferrer" className="botao-neutro">Abrir WhatsApp para cobrar</a> : <span className="discreto">Cliente sem WhatsApp no cadastro.</span>}
                {podeEditar && proxima && !parcialNaLinha ? <Link href={`${urlFicha({ receber: proxima.p.id, parcial: '1' })}#receber`} className="botao-neutro">Baixa parcial</Link> : null}
              </div>
            ) : null}
            {receber ? (
              <ReceberParcela
                key={`${receber.p.id}-${q.parcial ? 'p' : 't'}`}
                id={receber.p.id}
                titulo={`${q.parcial ? 'Baixa parcial' : 'Receber'} · ${nomeParcela(receber.p)}${crediarios.length > 1 ? ` · ${rotuloCrediario(receber.g)}` : ''}`}
                parcial={Boolean(q.parcial)}
                falta={receber.p.valor - receber.p.valorPago}
                encargos={encargosDe(receber.p)}
                hoje={hoje} contas={opcoes} contaPadrao={contaPadrao ?? opcoes[0]?.id ?? ''}
                voltar={`${urlFicha()}#ficha`}
              />
            ) : null}
          </section>
        ) : null}
      </div>

      <section className="painel" aria-labelledby="t-limites">
        <h2 id="t-limites">Limites por cliente</h2>
        <p className="discreto">Só compra no crediário quem tem limite. O disponível é o limite menos o que o cliente ainda deve.</p>
        {podeEditar ? <DefinirLimite /> : null}
        {limites.length === 0 ? <p className="estado-vazio">Nenhum cliente com limite ainda.</p> : (
          <div className="tabela-rolavel">
            <table className="tabela">
              <thead><tr><th scope="col">Cliente</th><th scope="col" className="direita">Limite</th><th scope="col" className="direita">Devendo</th><th scope="col" className="direita">Disponível</th></tr></thead>
              <tbody>
                {limites.map((l) => (
                  <tr key={l.id}>
                    <td data-rotulo="Cliente">{l.nome}</td>
                    <td data-rotulo="Limite" className="direita numero">{formatarReais(l.limite)}</td>
                    <td data-rotulo="Devendo" className="direita numero">{formatarReais(l.devendo)}</td>
                    <td data-rotulo="Disponível" className="direita numero forte">{formatarReais(l.disponivel)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="painel" aria-labelledby="t-encargos">
        <h2 id="t-encargos">Multa e juros do atraso</h2>
        <p className="discreto">Hoje: multa de {formatarPercentualBps(cfg.multaBps)}% e juros de {formatarPercentualBps(cfg.jurosMesBps)}% ao mês, proporcionais aos dias. No recebimento, dá para dispensar.</p>
        {pode(s.permissoes, 'config.loja') ? <ConfigCrediario multaBps={cfg.multaBps} jurosMesBps={cfg.jurosMesBps} /> : null}
      </section>
    </div>
  );
}
