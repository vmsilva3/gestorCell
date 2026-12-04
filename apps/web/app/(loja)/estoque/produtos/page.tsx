import type { Metadata } from 'next';
import { SemResultado } from '@/components/SemResultado.tsx';
import Link from 'next/link';
import { CATEGORIAS_PRODUTO, formatarReais, pode, ROTULO_CATEGORIA, situacaoSaldo, type CategoriaProduto } from '@gestorcell/core';
import { AbasEstoque } from '@/components/AbasEstoque.tsx';
import { Sensivel, ValoresSensiveis } from '@/components/ValoresSensiveis.tsx';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { listarProdutos } from '@/lib/produtos/dados.ts';

export const metadata: Metadata = { title: 'Produtos · GestorCell' };

type Params = Promise<Record<string, string | string[] | undefined>>;
const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

export default async function Produtos({ searchParams }: { searchParams: Params }) {
  const s = await exigirPermissaoTela('estoque.ver');
  const p = await searchParams;
  const categoria: CategoriaProduto | 'todas' = (CATEGORIAS_PRODUTO as readonly string[]).includes(um(p.categoria)) ? (um(p.categoria) as CategoriaProduto) : 'todas';
  const busca = um(p.busca).slice(0, 80);
  const filtros = { categoria, busca, soAbaixoDoMinimo: um(p.abaixo) === '1', inativos: um(p.inativos) === '1' };
  const verCusto = pode(s.permissoes, 'dados.custo_lucro');
  const produtos = await comEmpresa(contexto(s), (tx) => listarProdutos(tx, filtros, verCusto));
  const temFiltro = categoria !== 'todas' || busca !== '' || filtros.soAbaixoDoMinimo || filtros.inativos;

  const lista = (
    <section className="painel" aria-labelledby="t-produtos">
      <h2 id="t-produtos" className="visualmente-oculto">Produtos</h2>
      <form role="search" action="/estoque/produtos" className="barra-filtros filtros-produtos">
        <div className="busca-estoque">
          <label htmlFor="busca" className="visualmente-oculto">Buscar produto</label>
          <input id="busca" name="busca" type="search" defaultValue={busca} placeholder="Nome, categoria ou código" autoComplete="off" />
        </div>
        <label className="visualmente-oculto" htmlFor="categoria">Tipo</label>
        <select id="categoria" name="categoria" defaultValue={categoria}>
          <option value="todas">Todos os tipos</option>
          <option value="acessorio">Acessórios</option>
          <option value="peca">Peças</option>
          <option value="outro">Outros produtos</option>
        </select>
        <label className="opcao"><input type="checkbox" name="abaixo" value="1" defaultChecked={filtros.soAbaixoDoMinimo} /> Só abaixo do mínimo</label>
        <label className="opcao"><input type="checkbox" name="inativos" value="1" defaultChecked={filtros.inativos} /> Mostrar inativos</label>
        <button type="submit" className="botao-neutro botao-pequeno">Filtrar</button>
      </form>
      {produtos.length === 0 ? (
        temFiltro ? (
          <SemResultado titulo={busca ? `Nenhum produto com “${busca}”` : 'Nenhum produto com esses filtros'}
            dica={busca ? 'Confira o nome ou bipe o código de barras. Produto novo? Cadastre.' : 'Tire algum filtro para ver mais produtos.'}>
            <Link href="/estoque/produtos" className="botao-neutro botao-pequeno">Limpar busca</Link>
            {pode(s.permissoes, 'estoque.entrada') ? <Link href={`/estoque/produtos/novo${busca ? `?nome=${encodeURIComponent(busca)}` : ''}`} className="botao-principal botao-pequeno">Novo produto</Link> : null}
          </SemResultado>
        ) : (
          <SemResultado titulo="Nenhum produto ainda" dica="Cadastre acessórios, peças e o que mais a loja vender, ou importe de uma planilha.">
            {pode(s.permissoes, 'estoque.entrada') ? (
              <>
                <Link href="/estoque/produtos/importar" className="botao-neutro botao-pequeno">Importar planilha</Link>
                <Link href="/estoque/produtos/novo" className="botao-principal botao-pequeno">Novo produto</Link>
              </>
            ) : null}
          </SemResultado>
        )
      ) : (
        <div className="tabela-rolavel">
          <table className="tabela">
            <thead>
              <tr>
                <th scope="col">Produto</th><th scope="col">Código</th><th scope="col">Categoria</th>
                <th scope="col" className="direita">Saldo</th><th scope="col" className="direita">Mínimo</th>
                <th scope="col" className="direita">Preço</th>{verCusto ? <th scope="col" className="direita">Custo médio</th> : null}
              </tr>
            </thead>
            <tbody>
              {produtos.map((x) => {
                const sit = situacaoSaldo(x.saldo, x.estoqueMinimo);
                return (
                  <tr key={x.id}>
                    <td data-rotulo="Produto" className="forte"><Link href={`/estoque/produtos/${x.id}`} className="link-aparelho">{x.nome}</Link>{x.ativo ? '' : ' (inativo)'}{x.exemplo ? <span className="selo-exemplo">Exemplo</span> : null}</td>
                    <td data-rotulo="Código" className="numero discreto">{x.codigoBarras ?? '—'}</td>
                    <td data-rotulo="Categoria">{x.grupo ?? ROTULO_CATEGORIA[x.categoria]}{x.grupo ? <span className="discreto"> · {ROTULO_CATEGORIA[x.categoria]}</span> : null}</td>
                    <td data-rotulo="Saldo" className="direita numero">
                      <span className={sit === 'ok' ? 'forte' : 'forte texto-alerta'}>{x.saldo}</span>
                      {sit === 'zerado' ? <span className="situacao situacao-baixado selo-saldo">Zerado</span> : null}
                      {sit === 'abaixo' ? <span className="situacao situacao-em_revisao selo-saldo">Abaixo do mínimo</span> : null}
                    </td>
                    <td data-rotulo="Mínimo" className="direita numero">{x.estoqueMinimo || '—'}</td>
                    <td data-rotulo="Preço" className="direita numero">{x.preco === null ? 'Sem preço' : formatarReais(x.preco)}</td>
                    {verCusto ? <td data-rotulo="Custo médio" className="direita numero"><Sensivel>{formatarReais(x.custoMedio ?? 0)}</Sensivel></td> : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );

  return (
    <div className="pagina">
      <header className="cabecalho-pagina cabecalho-com-acoes">
        <div>
          <h1>Estoque</h1>
          <p className="discreto">Acessórios, peças e outros produtos por quantidade, com saldo e estoque mínimo.</p>
        </div>
        {pode(s.permissoes, 'estoque.entrada') ? (
          <div className="acoes-cabecalho">
            <Link href="/estoque/produtos/importar" className="botao-neutro botao-pequeno">Importar planilha</Link>
            <Link href="/estoque/produtos/novo" className="botao-principal botao-pequeno">Novo produto</Link>
          </div>
        ) : null}
      </header>
      <AbasEstoque atual="produtos" />
      {verCusto ? <ValoresSensiveis rotulo="custo">{lista}</ValoresSensiveis> : lista}
    </div>
  );
}
