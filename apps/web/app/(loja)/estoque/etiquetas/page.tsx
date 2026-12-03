import type { Metadata } from 'next';
import Link from 'next/link';
import { headers } from 'next/headers';
import { CAMPOS_ETIQUETA, formatarReais, MEDIDA_ETIQUETA, MODELOS_ETIQUETA_PADRAO, pode, type UsoEtiqueta } from '@gestorcell/core';
import { EtiquetaImei } from '@/components/EtiquetaImei.tsx';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { origemDoApp } from '@/lib/cadastro/regras.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { tornarPadraoAcao } from '@/lib/etiquetas/acoes.ts';
import { conteudoExemplo, EXEMPLO_APARELHO, EXEMPLO_PRODUTO } from '@/lib/etiquetas/conteudo.ts';
import { opcoesEtiquetas } from '@/lib/etiquetas/dados.ts';
import { linkDaLogo } from '@/lib/etiquetas/logo.ts';
import { caminhoDaLogo, escolherModelo, listarModelos, tabelaDaMaquininhaPadrao, type ModeloSalvo } from '@/lib/etiquetas/modelos.ts';
import { MAX_ETIQUETAS } from '@/lib/etiquetas/pedido.ts';
import { nomeAparelho } from '@/lib/formato.ts';
import { EditorModelo, type ModeloNaTela } from './EditorModelo.tsx';
import { PainelLogo } from './PainelLogo.tsx';

export const metadata: Metadata = { title: 'Etiquetas · GestorCell' };

const ROTULO_USO: Record<UsoEtiqueta, string> = { aparelho: 'Aparelhos', produto: 'Por quantidade' };

function TabelaModelos({ modelos, atual, podeEditar }: { modelos: ModeloSalvo[]; atual: string | null; podeEditar: boolean }) {
  return (
    <div className="tabela-rolavel">
      <table className="tabela tabela-modelos-etiqueta">
        <caption className="visualmente-oculto">Modelos de etiqueta da loja</caption>
        <thead>
          <tr><th scope="col">Modelo</th><th scope="col">Uso</th><th scope="col">Tamanho</th><th scope="col" className="direita"><span className="visualmente-oculto">Padrão</span></th></tr>
        </thead>
        <tbody>
          {modelos.map((m) => (
            <tr key={m.id} aria-current={m.id === atual ? 'true' : undefined}>
              <td><Link href={`/estoque/etiquetas?modelo=${m.id}`} className="forte">{m.nome}</Link></td>
              <td>{ROTULO_USO[m.uso]}</td>
              <td className="numero">{MEDIDA_ETIQUETA[m.tamanho].rotulo.replace(' mm', '')}</td>
              <td className="direita">
                {m.padrao ? <span className="selo-padrao">Padrão</span> : podeEditar ? (
                  <form action={tornarPadraoAcao}>
                    <input type="hidden" name="id" value={m.id} />
                    <button type="submit" className="link-acao" aria-label={`Tornar ${m.nome} o modelo padrão`}>Tornar padrão</button>
                  </form>
                ) : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {podeEditar ? (
        <p className="linha-novo-modelo">
          <Link href="/estoque/etiquetas?novo=aparelho" className="link-acao">+ Modelo para aparelhos</Link>
          <Link href="/estoque/etiquetas?novo=produto" className="link-acao">+ Modelo para produtos</Link>
        </p>
      ) : null}
    </div>
  );
}

export default async function Etiquetas({ searchParams }: { searchParams: Promise<{ modelo?: string; novo?: string; salvo?: string }> }) {
  const s = await exigirPermissaoTela('estoque.ver');
  const podeEditar = pode(s.permissoes, 'config.loja');
  const { modelo: modeloPedido, novo, salvo } = await searchParams;
  const [modelos, tabela, caminhoLogo, { aparelhos, produtos }] = await comEmpresa(contexto(s), async (tx) =>
    [await listarModelos(tx), await tabelaDaMaquininhaPadrao(tx), await caminhoDaLogo(tx), await opcoesEtiquetas(tx)] as const);
  const logo = await linkDaLogo(caminhoLogo);
  const h = await headers();
  const origem = origemDoApp(process.env, h.get('x-forwarded-host') ?? h.get('host'), h.get('x-forwarded-proto'));

  const usoNovo: UsoEtiqueta | null = podeEditar && (novo === 'aparelho' || novo === 'produto') ? novo : null;
  const salvoModelo = modelos.find((m) => m.id === modeloPedido) ?? escolherModelo(modelos, 'aparelho', null);
  const base = MODELOS_ETIQUETA_PADRAO.find((m) => m.uso === (usoNovo ?? 'aparelho'))!;
  const naTela: ModeloNaTela = usoNovo !== null || !salvoModelo
    ? { id: null, nome: '', uso: usoNovo ?? 'aparelho', tamanho: base.tamanho, campos: [...base.campos], parcelas: base.parcelas, copias: 1 }
    : { id: salvoModelo.id, nome: salvoModelo.nome, uso: salvoModelo.uso, tamanho: salvoModelo.tamanho, campos: salvoModelo.campos, parcelas: salvoModelo.parcelas, copias: salvoModelo.copias };
  const exemploEtq = naTela.uso === 'aparelho' ? EXEMPLO_APARELHO : EXEMPLO_PRODUTO;
  const exemplo = conteudoExemplo(exemploEtq, { campos: CAMPOS_ETIQUETA, parcelas: naTela.parcelas, tabela: null, origem });
  const modelosAparelho = modelos.filter((m) => m.uso === 'aparelho');
  const modelosProduto = modelos.filter((m) => m.uso === 'produto');

  return (
    <div className="pagina pagina-etiquetas">
      <EditorModelo
        key={naTela.id ?? `novo-${naTela.uso}`}
        modelo={naTela}
        exemplo={exemplo}
        precoExemplo={exemploEtq.preco ?? 0}
        tabela={tabela}
        logo={logo}
        podeEditar={podeEditar}
        salvo={salvo === '1'}
        tabelaModelos={<TabelaModelos modelos={modelos} atual={naTela.id} podeEditar={podeEditar} />}
        painelLogo={<PainelLogo logo={logo} podeEditar={podeEditar} />}
      />

      <form action="/etiquetas" className="pagina" aria-labelledby="t-lote">
        <header className="cabecalho-secao">
          <h2 id="t-lote">Imprimir em lote</h2>
          <p className="discreto">Marque os aparelhos e diga quantas etiquetas de cada produto. Até {MAX_ETIQUETAS} por vez.</p>
        </header>
        <section className="painel" aria-labelledby="t-aparelhos">
          <div className="titulo-com-campo">
            <h3 id="t-aparelhos">Aparelhos em estoque</h3>
            <label className="campo-modelo-lote">
              <span>Modelo</span>
              <select name="modelo" defaultValue={escolherModelo(modelos, 'aparelho', null)?.id ?? ''}>
                {modelosAparelho.map((m) => <option key={m.id} value={m.id}>{m.nome} · {MEDIDA_ETIQUETA[m.tamanho].rotulo}</option>)}
              </select>
            </label>
          </div>
          {aparelhos.length === 0 ? <p className="estado-vazio">Nenhum aparelho em estoque.</p> : (
            <ul className="lista-escolha">
              {aparelhos.map((a) => (
                <li key={a.id}>
                  <label className="opcao">
                    <input type="checkbox" name="a" value={a.id} />
                    <span className="forte">{nomeAparelho({ nome: a.nome, capacidade_gb: a.capacidadeGb, cor: a.cor })}</span>
                    <EtiquetaImei imei={a.imei1} serial={a.serial} />
                    <span className="discreto numero">{a.preco === null ? 'sem preço' : formatarReais(a.preco)}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="painel" aria-labelledby="t-produtos">
          <div className="titulo-com-campo">
            <h3 id="t-produtos">Produtos</h3>
            <label className="campo-modelo-lote">
              <span>Modelo</span>
              <select name="modelo_p" defaultValue={escolherModelo(modelos, 'produto', null)?.id ?? ''}>
                {modelosProduto.map((m) => <option key={m.id} value={m.id}>{m.nome} · {MEDIDA_ETIQUETA[m.tamanho].rotulo}</option>)}
              </select>
            </label>
          </div>
          {produtos.length === 0 ? <p className="estado-vazio">Nenhum produto ativo.</p> : (
            <ul className="lista-escolha">
              {produtos.map((p) => (
                <li key={p.id} className="linha-produto-etiqueta">
                  <label htmlFor={`q-${p.id}`} className="forte">{p.nome}</label>
                  <span className="discreto numero">{p.codigoBarras ?? 'sem código'} · saldo {p.saldo}</span>
                  <input id={`q-${p.id}`} name={`p_${p.id}`} inputMode="numeric" placeholder="0" className="numero campo-qtd" aria-label={`Etiquetas de ${p.nome}`} />
                </li>
              ))}
            </ul>
          )}
        </section>
        <div className="linha-acao"><button type="submit" className="botao-principal botao-pequeno">Ver etiquetas para imprimir</button></div>
      </form>
    </div>
  );
}
