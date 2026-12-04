import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { abaixoDaMargemAlvo, formatarReais, pode, ROTULO_CATEGORIA, ROTULO_MOVIMENTO, situacaoSaldo } from '@gestorcell/core';
import { Sensivel, ValoresSensiveis } from '@/components/ValoresSensiveis.tsx';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { formatarPercentual } from '@/lib/formato.ts';
import { lerMargensAlvo } from '@/lib/checklist/dados.ts';
import { opcoesAtivas } from '@/lib/listas/dados.ts';
import { categoriasDaLoja, lerProduto } from '@/lib/produtos/dados.ts';
import { FormularioAjusteProduto, FormularioBaixaProduto, FormularioEditarProduto, FormularioEntradaProduto } from '../Formularios.tsx';

export const metadata: Metadata = { title: 'Produto · GestorCell' };

function dataHora(t: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/.exec(t);
  return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}` : t;
}

export default async function Produto({ params }: { params: Promise<{ id: string }> }) {
  const s = await exigirPermissaoTela('estoque.ver');
  const { id } = await params;
  const verCusto = pode(s.permissoes, 'dados.custo_lucro');
  const podeBaixa = pode(s.permissoes, 'estoque.baixa');
  const podeEditar = pode(s.permissoes, 'estoque.editar');
  const [p, motivos, categorias, margens] = await comEmpresa(contexto(s), async (tx) =>
    [await lerProduto(tx, id, verCusto), podeBaixa ? await opcoesAtivas(tx, 'motivo_baixa') : [], podeEditar ? await categoriasDaLoja(tx) : [],
      verCusto ? await lerMargensAlvo(tx) : null] as const);
  if (!p) notFound();
  const sit = situacaoSaldo(p.saldo, p.estoqueMinimo);

  const conteudo = (
    <>
      <section className="painel faixa-aparelho" aria-label="Resumo do produto">
        <span className="situacao">{ROTULO_CATEGORIA[p.categoria]}</span>
        {p.grupo ? <span className="situacao">{p.grupo}</span> : null}
        {p.codigoBarras ? <span className="numero discreto">Código {p.codigoBarras}</span> : null}
        <span className="forte numero">Saldo: {p.saldo}</span>
        {sit === 'zerado' ? <span className="situacao situacao-baixado">Zerado</span> : null}
        {sit === 'abaixo' ? <span className="situacao situacao-em_revisao">Abaixo do mínimo ({p.estoqueMinimo})</span> : null}
        <span className="numero">Preço: {p.preco === null ? 'sem preço' : formatarReais(p.preco)}</span>
        {verCusto ? <span className="numero">Custo médio: <Sensivel>{formatarReais(p.custoMedio ?? 0)}</Sensivel></span> : null}
        {margens && abaixoDaMargemAlvo(p.preco, p.custoMedio, margens[p.categoria]) ? (
          <span className="situacao situacao-em_revisao">Abaixo da margem-alvo ({formatarPercentual(margens[p.categoria])})</span>
        ) : null}
        {p.ativo ? null : <span className="situacao situacao-baixado">Inativo</span>}
      </section>

      <div className="colunas">
        <section className="painel painel-largo" aria-labelledby="t-mov">
          <h2 id="t-mov">Movimentos</h2>
          {p.movimentos.length === 0 ? <p className="estado-vazio">Nenhum movimento ainda.</p> : (
            <div className="tabela-rolavel">
              <table className="tabela">
                <thead><tr><th scope="col">Data</th><th scope="col">Tipo</th><th scope="col" className="direita">Qtd.</th>{verCusto ? <th scope="col" className="direita">Custo un.</th> : null}<th scope="col">Motivo</th><th scope="col">Quem</th></tr></thead>
                <tbody>
                  {p.movimentos.map((m, n) => (
                    <tr key={n}>
                      <td data-rotulo="Data" className="numero">{dataHora(m.quando)}</td>
                      <td data-rotulo="Tipo">{ROTULO_MOVIMENTO[m.tipo]}</td>
                      <td data-rotulo="Qtd." className="direita numero forte">{m.quantidade > 0 ? `+${m.quantidade}` : m.quantidade}</td>
                      {verCusto ? <td data-rotulo="Custo un." className="direita numero">{m.custoUnitario === null ? '—' : <Sensivel>{formatarReais(m.custoUnitario)}</Sensivel>}</td> : null}
                      <td data-rotulo="Motivo">{m.motivo ?? '—'}</td>
                      <td data-rotulo="Quem">{m.quem ?? 'Sistema'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <section className="painel coluna-acoes" aria-labelledby="t-acoes">
          <h2 id="t-acoes">Movimentar</h2>
          {pode(s.permissoes, 'estoque.entrada') ? <FormularioEntradaProduto id={p.id} /> : null}
          {podeEditar ? <FormularioAjusteProduto id={p.id} saldo={p.saldo} /> : null}
          {podeBaixa && p.saldo > 0 ? <FormularioBaixaProduto id={p.id} motivos={motivos} /> : null}
        </section>
      </div>

      {podeEditar ? (
        <section className="painel" aria-labelledby="t-editar">
          <h2 id="t-editar">Dados do produto</h2>
          <FormularioEditarProduto id={p.id} inicial={{
            nome: p.nome, categoria: p.categoria, grupo: p.grupo ?? '', codigoBarras: p.codigoBarras ?? '',
            preco: p.preco === null ? '' : formatarReais(p.preco).replace('R$ ', ''), estoqueMinimo: String(p.estoqueMinimo), ativo: p.ativo,
          }} categorias={categorias} />
        </section>
      ) : null}
    </>
  );

  return (
    <div className="pagina">
      <header className="cabecalho-pagina">
        <Link href="/estoque/produtos" className="voltar">‹ Produtos</Link>
        <h1>{p.nome}</h1>
        <p><Link href={`/etiquetas?p_${p.id}=${Math.max(p.saldo, 1)}`} className="botao-neutro botao-pequeno">Imprimir etiquetas ({Math.max(p.saldo, 1)})</Link></p>
      </header>
      {verCusto ? <ValoresSensiveis rotulo="custo">{conteudo}</ValoresSensiveis> : conteudo}
    </div>
  );
}
