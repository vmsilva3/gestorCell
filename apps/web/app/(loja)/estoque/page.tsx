import type { Metadata } from 'next';
import { SemResultado } from '@/components/SemResultado.tsx';
import Link from 'next/link';
import { estaEmEstoque, formatarReais, margemBps, markupBps, pode, ROTULO_STATUS } from '@gestorcell/core';
import { AbasEstoque } from '@/components/AbasEstoque.tsx';
import { EtiquetaImei } from '@/components/EtiquetaImei.tsx';
import { Sensivel, ValoresSensiveis } from '@/components/ValoresSensiveis.tsx';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { pagamentoDaEntrada } from '@/lib/entrada/salvar.ts';
import { consultarEstoque } from '@/lib/estoque/consulta.ts';
import { enderecoEstoque, enderecoMudarPrecos, etiquetasDosFiltros, lerFiltros, POR_PAGINA, SEM_FILTROS, SITUACOES } from '@/lib/estoque/filtros.ts';
import { formatarPercentual, nomeAparelho, ROTULO_CONDICAO } from '@/lib/formato.ts';
import { FiltrosEstoque } from './FiltrosEstoque.tsx';

export const metadata: Metadata = { title: 'Estoque · Givtec' };

type Params = Promise<Record<string, string | string[] | undefined>>;

export default async function Estoque({ searchParams }: { searchParams: Params }) {
  const s = await exigirPermissaoTela('estoque.ver');
  const brutos = await searchParams;
  const filtros = lerFiltros(brutos);
  const verCusto = pode(s.permissoes, 'dados.custo_lucro');
  const entradaSalva = typeof brutos.entrada === 'string' && /^\d{1,9}$/.test(brutos.entrada) ? Number(brutos.entrada) : null;
  const verFinanceiro = pode(s.permissoes, 'financeiro.ver');
  const [{ itens, total, contagem, resumo }, pagamento] = await comEmpresa(contexto(s), async (tx) => [
    await consultarEstoque(tx, filtros, verCusto),
    entradaSalva && verFinanceiro ? await pagamentoDaEntrada(tx, entradaSalva) : null,
  ] as const);
  const { textoBusca } = filtros;
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const filtrado = etiquetasDosFiltros(filtros).length > 0;
  const temFiltro = filtros.situacao !== 'estoque' || textoBusca !== '' || filtrado;
  const podeEntrada = pode(s.permissoes, 'estoque.entrada');
  const podeMudarPrecos = pode(s.permissoes, 'estoque.editar') && itens.length > 0 && SITUACOES[filtros.situacao].status.some(estaEmEstoque);
  const precosSalvos = typeof brutos.precos === 'string' && /^\d{1,3}$/.test(brutos.precos) ? Number(brutos.precos) : 0;

  const conteudo = (
    <>
      <section aria-label="Resumo do estoque" className="cartoes-resumo cartoes-estoque">
        <div className="cartao-numero"><span className="discreto">Aparelhos disponíveis</span><strong className="numero">{resumo.disponiveis}</strong></div>
        {verCusto ? <div className="cartao-numero"><span className="discreto">Valor em custo</span><strong className="numero"><Sensivel>{formatarReais(resumo.valorCusto ?? 0)}</Sensivel></strong></div> : null}
        <div className="cartao-numero"><span className="discreto">Valor de venda</span><strong className="numero">{formatarReais(resumo.valorVenda)}</strong></div>
        {verCusto ? (
          <>
            <div className="cartao-numero"><span className="discreto">Markup médio</span><strong className="numero"><Sensivel>{resumo.markupMedioBps === null ? '—' : formatarPercentual(resumo.markupMedioBps)}</Sensivel></strong></div>
            <div className="cartao-numero"><span className="discreto">Margem média</span><strong className="numero"><Sensivel>{resumo.margemMediaBps === null ? '—' : formatarPercentual(resumo.margemMediaBps)}</Sensivel></strong></div>
          </>
        ) : null}
      </section>

      <section className="painel" aria-labelledby="titulo-lista">
        <h2 id="titulo-lista" className="visualmente-oculto">Aparelhos</h2>
        <FiltrosEstoque filtros={filtros} contagem={contagem} />
        {podeMudarPrecos ? <Link href={enderecoMudarPrecos(filtros)} className="botao-neutro botao-pequeno botao-mudar-precos">Mudar preços</Link> : null}

        <ListaAparelhos itens={itens} verCusto={verCusto} mostrarDias={filtros.ordem === 'parado'} />

        {itens.length === 0 ? (
          temFiltro ? (
            <SemResultado titulo={`Nenhum aparelho ${textoBusca ? `com “${textoBusca}”` : filtrado ? 'com esses filtros' : 'nesta situação'}${textoBusca && filtrado ? ' e esses filtros' : ''}`}
              dica={filtrado ? 'Tire algum filtro para ver mais aparelhos.'
                : textoBusca ? `Confira o nome ou bipe o IMEI.${podeEntrada ? ' Se o aparelho acabou de chegar, faça a entrada.' : ''}` : 'Escolha outra situação ou veja todo o estoque.'}>
              {filtrado ? <Link href={enderecoEstoque({ ...filtros, ...SEM_FILTROS })} className="botao-neutro botao-pequeno">Tirar os filtros</Link>
                : <Link href="/estoque" className="botao-neutro botao-pequeno">Limpar busca</Link>}
              {podeEntrada ? <Link href="/estoque/entrada" className="botao-principal botao-pequeno">Fazer entrada</Link> : null}
            </SemResultado>
          ) : (
            <SemResultado titulo="Nenhum aparelho no estoque ainda"
              dica={podeEntrada ? 'Faça a entrada dos aparelhos que chegaram, ou traga o estoque que você já tem por planilha.' : 'Os aparelhos aparecem aqui depois da entrada no estoque.'}>
              {podeEntrada ? <Link href="/estoque/entrada" className="botao-principal botao-pequeno">Fazer entrada</Link> : null}
            </SemResultado>
          )
        ) : (
          <footer className="rodape-lista">
            <span className="discreto numero">{total} {total === 1 ? 'aparelho nesta lista' : 'aparelhos nesta lista'}{paginas > 1 ? ` · página ${filtros.pagina} de ${paginas}` : ''}</span>
            {paginas > 1 ? (
              <span className="paginacao">
                {filtros.pagina > 1 ? <Link href={enderecoEstoque({ ...filtros, pagina: filtros.pagina - 1 })}>Anterior</Link> : null}
                {filtros.pagina < paginas ? <Link href={enderecoEstoque({ ...filtros, pagina: filtros.pagina + 1 })}>Próxima</Link> : null}
              </span>
            ) : null}
          </footer>
        )}
      </section>
    </>
  );

  return (
    <div className="pagina pagina-estoque">
      <header className="cabecalho-pagina cabecalho-com-acoes">
        <div>
          <h1>Estoque</h1>
          <p className="discreto">{verCusto ? 'Cada aparelho com seu IMEI, custo, condição e margem.' : 'Cada aparelho com seu IMEI, condição, preço e situação.'}</p>
        </div>
        <div className="acoes-cabecalho">
          {podeEntrada ? <Link href="/estoque/entrada?importar=1" className="botao-neutro">Importar planilha</Link> : null}
          <Link href="/estoque/etiquetas" className="botao-neutro">Imprimir etiquetas</Link>
          {podeEntrada ? <Link href="/estoque/produtos/novo" className="botao-neutro">Novo produto</Link> : null}
          {podeEntrada ? <Link href="/estoque/entrada" className="botao-principal">Entrada de aparelhos</Link> : null}
        </div>
      </header>
      <AbasEstoque atual="aparelhos" />
      {precosSalvos ? <p className="aviso-ok" role="status">{precosSalvos === 1 ? '1 preço salvo' : `${precosSalvos} preços salvos`}. O preço antigo fica no histórico de cada aparelho.</p> : null}
      {entradaSalva ? (
        <p className="aviso-ok" role="status">
          Entrada EN {String(entradaSalva).padStart(6, '0')} salva. Os aparelhos já estão na lista.{' '}
          {pagamento ? (
            pagamento.pago
              ? <>Pagamento de {formatarReais(pagamento.valor)} ao fornecedor lançado{pagamento.conta ? `: saiu de ${pagamento.conta}` : ''}. </>
              : <>Conta de {formatarReais(pagamento.valor)} em aberto, vence em {pagamento.vencimento}. <Link href="/financeiro?tipo=pagar&filtro=todas">Ver em Contas a pagar</Link>. </>
          ) : null}
          <Link href={`/etiquetas?entrada=${entradaSalva}`}>Imprimir etiquetas desta entrada</Link>
        </p>
      ) : null}
      {verCusto ? <ValoresSensiveis rotulo="custo e margem">{conteudo}</ValoresSensiveis> : conteudo}
    </div>
  );
}

type Itens = Awaited<ReturnType<typeof consultarEstoque>>['itens'];

/** No celular (tabela-curta) são 2 linhas por aparelho; fornecedor, custo, markup e margem ficam na ficha. */
function ListaAparelhos({ itens, verCusto, mostrarDias }: { itens: Itens; verCusto: boolean; mostrarDias: boolean }) {
  if (itens.length === 0) return null;
  return (
    <>
    <div className="tabela-rolavel">
      <table className="tabela tabela-curta tabela-estoque">
        <thead>
          <tr>
            <th scope="col">Aparelho</th>
            <th scope="col">IMEI</th>
            <th scope="col">Condição</th>
            <th scope="col" className="direita">Bateria</th>
            <th scope="col">Fornecedor</th>
            {verCusto ? <th scope="col" className="direita">Custo</th> : null}
            <th scope="col" className="direita">Preço</th>
            {verCusto ? <><th scope="col" className="direita">Markup</th><th scope="col" className="direita">Margem</th></> : null}
            <th scope="col">Situação</th>
          </tr>
        </thead>
        <tbody>
          {itens.map((i) => (
            <tr key={i.id}>
              <td data-rotulo="Aparelho" className="forte"><Link href={`/estoque/${i.id}`} className="link-aparelho">{nomeAparelho({ nome: i.modelo, capacidade_gb: i.capacidadeGb, cor: i.cor })}</Link>{i.exemplo ? <span className="selo-exemplo">Exemplo</span> : null}{i.marcadores.length ? <span className="marcadores-linha">{i.marcadores.join(' · ')}</span> : null}{mostrarDias ? <span className="marcadores-linha">{i.dias === 0 ? 'Entrou hoje' : `No estoque há ${i.dias} ${i.dias === 1 ? 'dia' : 'dias'}`}</span> : null}</td>
              <td data-rotulo="IMEI"><EtiquetaImei imei={i.imei1} serial={i.serial} curta /></td>
              <td data-rotulo="Condição">{ROTULO_CONDICAO[i.condicao] ?? i.condicao}</td>
              <td data-rotulo="Bateria" className={`direita numero ${i.bateria === null ? 'sem-valor' : tomBateria(i.bateria)}`}>{i.bateria === null ? '—' : `${i.bateria}%`}</td>
              <td data-rotulo="Fornecedor" className="discreto">{i.fornecedor ?? '—'}</td>
              {verCusto ? <td data-rotulo="Custo" className="direita numero"><Sensivel>{i.custoTotal === null ? '—' : formatarReais(i.custoTotal)}</Sensivel></td> : null}
              <td data-rotulo="Preço" className="direita numero forte">{i.preco === null ? 'Sem preço' : formatarReais(i.preco)}</td>
              {verCusto ? (
                <>
                  <td data-rotulo="Markup" className="direita numero">
                    <Sensivel>{(() => { const m = i.preco === null || i.custoTotal === null ? null : markupBps(i.preco, i.custoTotal); return m === null ? '—' : formatarPercentual(m); })()}</Sensivel>
                  </td>
                  <td data-rotulo="Margem" className="direita numero">
                    <Sensivel>{i.preco === null || i.custoTotal === null ? '—' : formatarPercentual(margemBps(i.preco, i.custoTotal))}</Sensivel>
                  </td>
                </>
              ) : null}
              <td data-rotulo="Situação"><span className={`situacao situacao-${i.status}`}>{ROTULO_STATUS[i.status]}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    <p className="discreto dica-lista so-celular">{verCusto ? 'Toque no aparelho para ver fornecedor, custo e margem.' : 'Toque no aparelho para ver o fornecedor e o histórico.'}</p>
    </>
  );
}

/** Cor da bateria como no protótipo: 90% ou mais em verde, abaixo de 85% em laranja. */
function tomBateria(b: number | null): string {
  if (b === null) return '';
  return b >= 90 ? 'bateria-boa' : b < 85 ? 'bateria-baixa' : '';
}
