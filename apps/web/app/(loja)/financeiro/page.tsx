import type { Metadata } from 'next';
import Link from 'next/link';
import { camposEditaveis, formatarReais, hojeNoFuso, mensagemCobranca, pode, podeCancelarLancamento, situacaoLancamento, textoForaDoSaldo, vencimentosDoFiltro, type FiltroContas } from '@gestorcell/core';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { Icone } from '@/components/Icone.tsx';
import { foraDoSaldoNoCaixa } from '@/lib/caixa/dados.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { contaPadraoDaBaixa, listarContasFinanceiras } from '@/lib/financeiro/contas.ts';
import { descricaoConta, origemConta, SITUACAO_CONTA } from '@/lib/financeiro/contas-regras.ts';
import { listarContas, MAX_CONTAS, resumoFinanceiro, totalDasContas, type ContaNaLista } from '@/lib/financeiro/dados.ts';
import { descricaoBase } from '@/lib/financeiro/edicao.ts';
import { dataDaConta, enderecoContas, filtroEscolhido, FILTROS_CONTAS, lerFiltrosContas, textoResumoContas, type AbaContas } from '@/lib/financeiro/filtros.ts';
import { opcoesDePessoa } from '@/lib/fornecedores/dados.ts';
import { linkWhatsapp } from '@/lib/recibo/regras.ts';
import { BaixarConta } from './AcoesConta.tsx';
import { EditarConta } from './EditarConta.tsx';
import { ExplicacaoCartao } from './ExplicacaoCartao.tsx';

export const metadata: Metadata = { title: 'Financeiro · Givtec' };

const ABAS: [AbaContas, string][] = [['pagar', 'Contas a pagar'], ['receber', 'Contas a receber'], ['crediario', 'Crediário']];
const FILTROS = Object.entries(FILTROS_CONTAS) as [FiltroContas, string][];
/** O cartão "A receber" soma as duas abas: cada uma mostra quanto está na outra. */
const OUTRA_PARTE = { pagar: null, receber: { aba: 'crediario', texto: 'No Crediário, mais' }, crediario: { aba: 'receber', texto: 'Em Contas a receber, mais' } } as const;
const data = (iso: string) => iso.split('-').reverse().join('/');
const emReais = (centavos: number) => ({ centavos, texto: formatarReais(centavos) });

/** Explica os campos que não aparecem no formulário de editar. */
function travadoNaConta(c: ContaNaLista): string | null {
  if (c.origem !== 'manual' && c.origem !== 'migracao') return `Esta conta veio de ${{ entrada: 'uma entrada de aparelhos', venda: 'uma venda', os: 'uma OS' }[c.origem]}: valor e nome se corrigem por lá.`;
  return c.pagoEm ? 'Conta paga: valor e vencimento não mudam.' : null;
}

export default async function Financeiro({ searchParams }: {
  searchParams: Promise<{ tipo?: string; filtro?: string; busca?: string; criada?: string; baixar?: string; editar?: string; editada?: string; quitada?: string; cancelada?: string }>;
}) {
  const s = await exigirPermissaoTela('financeiro.ver');
  const q = await searchParams;
  const filtros = lerFiltrosContas(q);
  const { aba, filtro, busca } = filtros;
  const outra = filtro === 'pagas' || busca ? null : OUTRA_PARTE[aba];
  const hoje = hojeNoFuso();
  const [contas, total, totalOutra, resumo, contasDinheiro, contaPadrao, noCaixa] = await comEmpresa(contexto(s), async (tx) => [
    await listarContas(tx, aba, filtro, hoje, busca), await totalDasContas(tx, aba, filtro, hoje, busca),
    outra ? (await totalDasContas(tx, outra.aba, filtro, hoje, '')).total : 0, await resumoFinanceiro(tx, hoje), await listarContasFinanceiras(tx, true), await contaPadraoDaBaixa(tx),
    await foraDoSaldoNoCaixa(tx),
  ] as const);
  const saldo = contasDinheiro.reduce((a, c) => a + c.saldo, 0);
  const opcoesConta = contasDinheiro.map((c) => ({ id: c.id, nome: c.nome }));
  const podeEditar = pode(s.permissoes, 'financeiro.editar');
  const podeFechar = pode(s.permissoes, 'venda.criar');
  const avisoCaixa = noCaixa ? textoForaDoSaldo(noCaixa) : null;
  const verTaxas = pode(s.permissoes, 'dados.custo_lucro');
  const url = (m: Record<string, string> = {}) => enderecoContas(filtros, m);
  const ate = dataDaConta(vencimentosDoFiltro('proximos', hoje).ate!, hoje);
  const escolhido = filtroEscolhido(filtros);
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
          {podeFechar && !avisoCaixa ? <Link href="/caixa#t-fechar" className="botao-neutro">Fechar caixa</Link> : null}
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
          <ExplicacaoCartao
            nome="A receber" ate={ate} frase="O que ainda falta entrar: crediário, cartão e contas a receber."
            vencido={emReais(resumo.receberVencido)} aVencer={emReais(resumo.aReceber - resumo.receberVencido)}
          />
        </div>
        <div className="cartao-numero cartao-com-ajuda">
          <span className="discreto">A pagar</span><strong className="numero valor-saida">{formatarReais(resumo.aPagar)}</strong>
          <ExplicacaoCartao
            nome="A pagar" ate={ate} frase="O que a loja ainda precisa pagar."
            vencido={emReais(resumo.pagarVencido)} aVencer={emReais(resumo.aPagar - resumo.pagarVencido)}
          />
        </div>
        {verTaxas ? <div className="cartao-numero"><span className="discreto">Taxas de cartão no mês</span><strong className="numero">{formatarReais(resumo.taxasMes)}</strong></div> : null}
      </div>

      {avisoCaixa ? (
        <section className="aviso-caixa-aberto" aria-label="Valor no caixa aberto">
          <Icone nome="caixa" />
          <p><strong className="numero">{avisoCaixa.replaceAll('R$ ', 'R$\u00a0')}</strong>Ainda não está no saldo. {podeFechar ? 'Entra quando você fechar o caixa.' : 'Entra quando o caixa for fechado.'}</p>
          {podeFechar ? <Link href="/caixa#t-fechar" className="botao-neutro">Fechar caixa</Link> : null}
        </section>
      ) : null}

      <section className="painel painel-contas" id="contas" aria-labelledby="t-contas">
        <h2 id="t-contas" className="visualmente-oculto">{ABAS.find((a) => a[0] === aba)![1]}</h2>
        <nav className="abas-contas" aria-label="Tipo de conta">
          {ABAS.map(([v, r]) => <Link key={v} href={`/financeiro?tipo=${v}`} className="pilula" aria-current={aba === v ? 'page' : undefined}>{r}</Link>)}
        </nav>
        <div className="barra-filtros">
          <nav className="filtros-situacao" aria-label="Filtrar contas">
            {FILTROS.map(([v, r]) => <Link key={v} href={enderecoContas({ ...filtros, filtro: v })} className="filtro-conta" aria-current={filtro === v ? 'page' : undefined}>{r}</Link>)}
          </nav>
          <form className="busca-estoque" action="/financeiro">
            <input type="hidden" name="tipo" value={aba} />
            {escolhido ? <input type="hidden" name="filtro" value={escolhido} /> : null}
            <label htmlFor="busca-contas" className="visualmente-oculto">Buscar conta</label>
            <input id="busca-contas" name="busca" defaultValue={busca} placeholder="Descrição, categoria ou pessoa" />
            <button type="submit" className="botao-neutro botao-pequeno">Buscar</button>
          </form>
        </div>
        {q.editada ? <p className="aviso-ok" role="status">Conta alterada.</p> : null}
        {q.quitada ? <p className="aviso-ok" role="status">Conta quitada.</p> : null}
        {q.cancelada ? <p className="aviso-ok" role="status">Conta cancelada.</p> : null}
        {total.quantidade > 0 || totalOutra > 0 ? (
          <div className="resumo-contas">
            <p><span>{textoResumoContas(total.quantidade, filtro, hoje)}</span><strong className="numero">{formatarReais(total.total)}</strong></p>
            {outra && totalOutra > 0 ? <p className="outra-parte"><Link href={enderecoContas({ ...filtros, aba: outra.aba })}>{outra.texto}</Link><span className="numero">{formatarReais(totalOutra)}</span></p> : null}
          </div>
        ) : null}
        {contas.length === 0 ? (
          <p className="estado-vazio">{filtro === 'proximos' ? 'Nenhuma conta vencida nem para os próximos 30 dias. As de outras datas ficam em Todas.' : 'Nenhuma conta aqui.'}{podeEditar && (filtro === 'proximos' || filtro === 'todas') && !busca && aba !== 'crediario' ? ' Lance o aluguel, a internet e as outras contas da loja.' : ''}</p>
        ) : (
          <div className="tabela-rolavel">
            <table className="tabela tabela-curta tabela-contas">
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
                  // celular: categoria e origem vão junto da data ("Manual" e "Crediário" são o esperado, não repetem)
                  const detalhes = [c.categoria, c.origem === 'manual' || (aba === 'crediario' && c.origem !== 'migracao') ? null : origemConta(c, aba)].filter(Boolean).join(' · ');
                  const aberta = !c.pagoEm && !c.canceladoEm;
                  const zap = aba === 'crediario' && aberta && c.pessoa
                    ? linkWhatsapp(c.whatsapp, mensagemCobranca({ cliente: c.pessoa, loja: s.empresaNome, formatar: formatarReais, parcelas: [{ vencimento: data(c.vencimento), valor: falta }] }))
                    : null;
                  return (
                    <tr key={c.id} aria-current={baixar?.id === c.id || editar?.id === c.id ? 'true' : undefined}>
                      <td data-rotulo="Vencimento" className="numero">
                        <span>{dataDaConta(c.vencimento, hoje)}{detalhes ? <span className="so-celular detalhes-conta"> · {detalhes}</span> : null}</span>
                      </td>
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
        {total.quantidade > contas.length ? <p className="discreto nota-aba">Mostrando {MAX_CONTAS} de {total.quantidade.toLocaleString('pt-BR')} contas. Para ver as outras, use a busca ou outro filtro.</p> : null}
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
