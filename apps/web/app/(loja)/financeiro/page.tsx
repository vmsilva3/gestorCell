import type { Metadata } from 'next';
import Link from 'next/link';
import { camposEditaveis, formatarReais, hojeNoFuso, mensagemCobranca, pode, podeCancelarLancamento, situacaoLancamento } from '@gestorcell/core';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { contaPadraoDaBaixa, listarContasFinanceiras } from '@/lib/financeiro/contas.ts';
import { descricaoConta, lerAba, origemConta, SITUACAO_CONTA } from '@/lib/financeiro/contas-regras.ts';
import { listarContas, resumoFinanceiro, type AbaContas, type ContaNaLista, type FiltroContas } from '@/lib/financeiro/dados.ts';
import { descricaoBase } from '@/lib/financeiro/edicao.ts';
import { opcoesDePessoa } from '@/lib/fornecedores/dados.ts';
import { linkWhatsapp } from '@/lib/recibo/regras.ts';
import { BaixarConta } from './AcoesConta.tsx';
import { EditarConta } from './EditarConta.tsx';

export const metadata: Metadata = { title: 'Financeiro · GestorCell' };

const ABAS: [AbaContas, string][] = [['pagar', 'Contas a pagar'], ['receber', 'Contas a receber'], ['crediario', 'Crediário']];
const FILTROS: [FiltroContas, string][] = [['abertas', 'Em aberto'], ['vencidas', 'Vencidas'], ['semana', 'Próximos 7 dias'], ['mes', 'Este mês'], ['pagas', 'Pagas']];
const data = (iso: string) => iso.split('-').reverse().join('/');
const diaMes = (iso: string) => data(iso).slice(0, 5);

/** Explica os campos que não aparecem no formulário de editar. */
function travadoNaConta(c: ContaNaLista): string | null {
  if (c.origem !== 'manual' && c.origem !== 'migracao') return `Esta conta veio de ${{ entrada: 'uma entrada de aparelhos', venda: 'uma venda', os: 'uma OS' }[c.origem]}: valor e nome se corrigem por lá.`;
  return c.pagoEm ? 'Conta paga: valor e vencimento não mudam.' : null;
}

/** ⓘ do cartão: diz o que entra no total, sem sair da tela. */
function Explicacao({ nome, total, vencido, ate, children }: { nome: string; total: number; vencido: number; ate: string; children: React.ReactNode }) {
  return (
    <details className="ajuda-cartao">
      <summary aria-label={`O que é o valor ${nome}`} title="O que é este valor?">ⓘ</summary>
      <p>{children}</p>
      <p>Já vencido: <strong className="numero">{formatarReais(vencido)}</strong><br />Vence até {ate}: <strong className="numero">{formatarReais(total - vencido)}</strong></p>
      <p>Conta paga em parte entra só com o que falta. Pagas e canceladas não entram.</p>
    </details>
  );
}

export default async function Financeiro({ searchParams }: {
  searchParams: Promise<{ tipo?: string; filtro?: string; busca?: string; criada?: string; baixar?: string; editar?: string; editada?: string; quitada?: string; cancelada?: string }>;
}) {
  const s = await exigirPermissaoTela('financeiro.ver');
  const q = await searchParams;
  const aba = lerAba(q.tipo);
  const filtro: FiltroContas = (FILTROS.map((f) => f[0]) as string[]).includes(q.filtro ?? '') ? (q.filtro as FiltroContas) : 'abertas';
  const busca = (q.busca ?? '').slice(0, 80);
  const hoje = hojeNoFuso();
  const [contas, resumo, contasDinheiro, contaPadrao] = await comEmpresa(contexto(s), async (tx) => [
    await listarContas(tx, aba, filtro, hoje, busca), await resumoFinanceiro(tx, hoje), await listarContasFinanceiras(tx, true), await contaPadraoDaBaixa(tx),
  ] as const);
  const saldo = contasDinheiro.reduce((a, c) => a + c.saldo, 0);
  const opcoesConta = contasDinheiro.map((c) => ({ id: c.id, nome: c.nome }));
  const podeEditar = pode(s.permissoes, 'financeiro.editar');
  const verTaxas = pode(s.permissoes, 'dados.custo_lucro');
  const lista = { tipo: aba, filtro, ...(busca ? { busca } : {}) };
  const url = (m: Record<string, string> = {}) => `/financeiro?${new URLSearchParams({ ...lista, ...m })}`;
  const verbo = aba === 'pagar' ? 'pagar' : 'receber';
  const editar = podeEditar && q.editar ? contas.find((c) => c.id === q.editar && camposEditaveis(c).length > 0) ?? null : null;
  const pessoas = editar ? (await comEmpresa(contexto(s), (tx) => opcoesDePessoa(tx)))[editar.tipo] : [];
  const baixar = !editar && podeEditar && q.baixar ? contas.find((c) => c.id === q.baixar && !c.pagoEm && !c.canceladoEm) ?? null : null;

  return (
    <div className="pagina pagina-financeiro">
      <header className="cabecalho-pagina cabecalho-com-acoes">
        <div>
          <h1>Financeiro</h1>
          <p className="discreto">Contas, crediário e taxas de maquininha · próximos 30 dias</p>
        </div>
        <div className="acoes-cabecalho">
          <a href="/financeiro/contador" className="botao-neutro" download>Exportar para o contador</a>
          {podeEditar ? <Link href={`/financeiro/nova?tipo=${verbo}`} className="botao-principal">Novo lançamento</Link> : null}
          {pode(s.permissoes, 'venda.criar') ? <Link href="/caixa#t-fechar" className="botao-neutro">Fechar caixa</Link> : null}
          <Link href="/financeiro/crediario" className="botao-neutro">Crediário</Link>
          <Link href="/financeiro/resultado" className="botao-neutro" title="Quanto sobrou no mês e fluxo de caixa previsto">Quanto sobrou</Link>
        </div>
      </header>
      {q.criada ? <p className="aviso-ok" role="status">Conta lançada.</p> : null}

      <div className="cartoes-financeiro">
        <Link href="/financeiro/contas" className="cartao-numero cartao-link">
          <span className="discreto">Saldo em caixa e bancos</span><strong className="numero">{formatarReais(saldo)}</strong>
          <span className="visualmente-oculto">: ver contas e saldos</span>
        </Link>
        <div className="cartao-numero cartao-com-ajuda">
          <span className="discreto">A receber</span><strong className="numero valor-entrada">{formatarReais(resumo.aReceber)}</strong>
          <Explicacao nome="A receber" total={resumo.aReceber} vencido={resumo.receberVencido} ate={resumo.ate}>
            O que ainda falta entrar: crediário, cartão e contas a receber.
          </Explicacao>
        </div>
        <div className="cartao-numero cartao-com-ajuda">
          <span className="discreto">A pagar</span><strong className="numero valor-saida">{formatarReais(resumo.aPagar)}</strong>
          <Explicacao nome="A pagar" total={resumo.aPagar} vencido={resumo.pagarVencido} ate={resumo.ate}>
            O que a loja ainda precisa pagar.
          </Explicacao>
        </div>
        {verTaxas ? <div className="cartao-numero"><span className="discreto">Taxas de cartão no mês</span><strong className="numero">{formatarReais(resumo.taxasMes)}</strong></div> : null}
      </div>

      <section className="painel painel-contas" id="contas" aria-labelledby="t-contas">
        <h2 id="t-contas" className="visualmente-oculto">{ABAS.find((a) => a[0] === aba)![1]}</h2>
        <nav className="abas-contas" aria-label="Tipo de conta">
          {ABAS.map(([v, r]) => <Link key={v} href={`/financeiro?tipo=${v}`} className="pilula" aria-current={aba === v ? 'page' : undefined}>{r}</Link>)}
        </nav>
        <div className="barra-filtros">
          <nav className="filtros-situacao filtros-rolaveis" aria-label="Filtrar contas">
            {FILTROS.map(([v, r]) => <Link key={v} href={url({ filtro: v })} className="filtro-conta" aria-current={filtro === v ? 'page' : undefined}>{r}</Link>)}
          </nav>
          <form className="busca-estoque" action="/financeiro">
            <input type="hidden" name="tipo" value={aba} />
            <input type="hidden" name="filtro" value={filtro} />
            <label htmlFor="busca-contas" className="visualmente-oculto">Buscar conta</label>
            <input id="busca-contas" name="busca" defaultValue={busca} placeholder="Descrição, categoria ou pessoa" />
            <button type="submit" className="botao-neutro botao-pequeno">Buscar</button>
          </form>
        </div>
        {q.editada ? <p className="aviso-ok" role="status">Conta alterada.</p> : null}
        {q.quitada ? <p className="aviso-ok" role="status">Conta quitada.</p> : null}
        {q.cancelada ? <p className="aviso-ok" role="status">Conta cancelada.</p> : null}
        {contas.length === 0 ? (
          <p className="estado-vazio">Nenhuma conta aqui.{podeEditar && filtro === 'abertas' && aba !== 'crediario' ? ' Lance o aluguel, a internet e as outras contas da loja.' : ''}</p>
        ) : (
          <div className="tabela-rolavel">
            <table className="tabela tabela-contas">
              <thead>
                <tr>
                  <th scope="col">Vencimento</th><th scope="col">Descrição</th><th scope="col">Categoria</th><th scope="col">Origem</th>
                  <th scope="col" className="direita">Valor</th><th scope="col">Situação</th><th scope="col"><span className="visualmente-oculto">Ação</span></th>
                </tr>
              </thead>
              <tbody>
                {contas.map((c) => {
                  const sit = situacaoLancamento(c, hoje);
                  const falta = c.valor - c.valorPago;
                  const descricao = descricaoConta(c, aba);
                  const aberta = !c.pagoEm && !c.canceladoEm;
                  const zap = aba === 'crediario' && aberta && c.pessoa
                    ? linkWhatsapp(c.whatsapp, mensagemCobranca({ cliente: c.pessoa, loja: s.empresaNome, formatar: formatarReais, parcelas: [{ vencimento: data(c.vencimento), valor: falta }] }))
                    : null;
                  return (
                    <tr key={c.id} aria-current={baixar?.id === c.id || editar?.id === c.id ? 'true' : undefined}>
                      <td data-rotulo="Vencimento" className="numero">{diaMes(c.vencimento)}</td>
                      <td data-rotulo="Descrição" className="forte">
                        <span>
                          {descricao}
                          {aba !== 'crediario' && c.pessoa ? <span className="falta-conta">{c.pessoa}</span> : null}
                        </span>
                      </td>
                      <td data-rotulo="Categoria" className="discreto">{c.categoria ?? '—'}</td>
                      <td data-rotulo="Origem" className="discreto">{origemConta(c, aba)}</td>
                      <td data-rotulo="Valor" className="direita numero forte">
                        <span>
                          {formatarReais(c.valor)}
                          {c.valorPago > 0 && aberta ? <span className="falta-conta">falta {formatarReais(falta)}</span> : null}
                        </span>
                      </td>
                      <td data-rotulo="Situação"><span className={`situacao situacao-conta-${sit}`}>{SITUACAO_CONTA[sit]}</span></td>
                      <td data-rotulo="" className="direita celula-acao">
                        <span className="acoes-conta">
                          {zap ? <a href={zap} target="_blank" rel="noreferrer" className="botao-linha">Cobrar<span className="visualmente-oculto"> {descricao}</span></a>
                            : podeEditar && aberta && aba !== 'crediario' ? (
                              <Link href={`${url({ baixar: c.id })}#baixar`} className="botao-linha">{aba === 'pagar' ? 'Pagar' : 'Receber'}<span className="visualmente-oculto"> {descricao}</span></Link>
                            ) : null}
                          {podeEditar && camposEditaveis(c).length > 0 ? (
                            <Link href={`${url({ editar: c.id })}#editar`} className="botao-linha">Editar<span className="visualmente-oculto"> {descricao}</span></Link>
                          ) : null}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {baixar ? (
          <BaixarConta key={baixar.id} id={baixar.id} descricao={baixar.pessoa && aba !== 'crediario' ? `${baixar.descricao} · ${baixar.pessoa}` : baixar.descricao} falta={baixar.valor - baixar.valorPago} hoje={hoje} verbo={verbo}
            podeCancelar={podeCancelarLancamento(baixar)} contas={opcoesConta} contaPadrao={contaPadrao ?? opcoesConta[0]?.id ?? ''}
            voltar={url()} />
        ) : null}
        {editar ? (
          <EditarConta key={editar.id} campos={camposEditaveis(editar)} travado={travadoNaConta(editar)} voltar={url()} pessoas={pessoas}
            podeCancelar={podeCancelarLancamento(editar)} temProximas={editar.origem === 'manual' && editar.grupoId !== null}
            conta={{
              id: editar.id, tipo: editar.tipo, descricao: descricaoBase(editar), valor: editar.valor, vencimento: editar.vencimento,
              pessoa: editar.pessoa ?? '', pessoaId: editar.pessoaId ?? '', categoria: editar.categoria ?? '', natureza: editar.natureza ?? '', observacao: editar.observacao ?? '',
            }} />
        ) : null}
        {aba === 'crediario' ? <p className="discreto nota-aba">Para receber parcela, abra o <Link href="/financeiro/crediario">Crediário</Link>.</p> : null}
      </section>
    </div>
  );
}
