import type { Metadata } from 'next';
import Link from 'next/link';
import { formatarReais } from '@gestorcell/core';
import { EtiquetaImei } from '@/components/EtiquetaImei.tsx';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { opcoesEtiquetas } from '@/lib/etiquetas/dados.ts';
import { FORMATOS, MAX_ETIQUETAS } from '@/lib/etiquetas/pedido.ts';
import { nomeAparelho } from '@/lib/formato.ts';

export const metadata: Metadata = { title: 'Imprimir etiquetas · GestorCell' };

export default async function EscolherEtiquetas() {
  const s = await exigirPermissaoTela('estoque.ver');
  const { aparelhos, produtos } = await comEmpresa(contexto(s), (tx) => opcoesEtiquetas(tx));
  return (
    <div className="pagina">
      <header className="cabecalho-pagina">
        <Link href="/estoque" className="voltar">‹ Estoque</Link>
        <h1>Imprimir etiquetas</h1>
        <p className="discreto">Marque os aparelhos e diga quantas etiquetas de cada acessório. Até {MAX_ETIQUETAS} por vez.</p>
      </header>
      <form action="/etiquetas" className="pagina">
        <section className="painel" aria-labelledby="t-formato">
          <h2 id="t-formato">Formato</h2>
          {(Object.keys(FORMATOS) as (keyof typeof FORMATOS)[]).map((f, i) => (
            <label key={f} className="opcao">
              <input type="radio" name="formato" value={f} defaultChecked={i === 0} />
              <span><strong>{FORMATOS[f].rotulo}</strong> <span className="discreto">· {FORMATOS[f].ajuda}</span></span>
            </label>
          ))}
        </section>
        <section className="painel" aria-labelledby="t-aparelhos">
          <h2 id="t-aparelhos">Aparelhos em estoque</h2>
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
          <h2 id="t-produtos">Acessórios e peças</h2>
          {produtos.length === 0 ? <p className="estado-vazio">Nenhum acessório ou peça ativo.</p> : (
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
