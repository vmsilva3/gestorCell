import type { Metadata } from 'next';
import Link from 'next/link';
import { headers } from 'next/headers';
import { MEDIDA_ETIQUETA, repetirCopias, type CampoEtiqueta, type TamanhoEtiqueta } from '@gestorcell/core';
import { Etiqueta, type ConteudoEtiqueta } from '@/components/Etiqueta.tsx';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { origemDoApp } from '@/lib/cadastro/regras.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { conteudoDe, conteudoExemplo, EXEMPLO_APARELHO, EXEMPLO_PRODUTO } from '@/lib/etiquetas/conteudo.ts';
import { montarEtiquetas } from '@/lib/etiquetas/dados.ts';
import { linkDaLogo } from '@/lib/etiquetas/logo.ts';
import { caminhoDaLogo, escolherModelo, listarModelos, tabelaDaMaquininhaPadrao } from '@/lib/etiquetas/modelos.ts';
import { lerPedido, MAX_ETIQUETAS, pedidoVazio } from '@/lib/etiquetas/pedido.ts';
import { BotaoImprimir } from './BotaoImprimir.tsx';

export const metadata: Metadata = { title: 'Etiquetas · GestorCell' };

interface Grupo { nome: string; tamanho: TamanhoEtiqueta; campos: readonly CampoEtiqueta[]; itens: ConteudoEtiqueta[] }

/** Tamanho da página na impressão: cada grupo usa a sua página nomeada. */
function regraPagina(t: TamanhoEtiqueta): string {
  if (t === 'a4') return '@page etq-a4 { size: A4; margin: 12.7mm 4.7mm; }';
  const m = MEDIDA_ETIQUETA[t];
  return `@page etq-${t} { size: ${m.largura}mm ${m.altura}mm; margin: 0; }`;
}

export default async function Etiquetas({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const s = await exigirPermissaoTela('estoque.ver');
  const pedido = lerPedido(await searchParams);
  const h = await headers();
  const origem = origemDoApp(process.env, h.get('x-forwarded-host') ?? h.get('host'), h.get('x-forwarded-proto'));
  const { etiquetas, modelos, tabela, caminhoLogo } = await comEmpresa(contexto(s), async (tx) => ({
    etiquetas: pedidoVazio(pedido) || pedido.teste ? [] : await montarEtiquetas(tx, pedido),
    modelos: await listarModelos(tx),
    tabela: await tabelaDaMaquininhaPadrao(tx),
    caminhoLogo: await caminhoDaLogo(tx),
  }));

  const grupos: Grupo[] = [];
  if (pedido.teste) {
    const t = pedido.teste;
    const ex = t.uso === 'aparelho' ? EXEMPLO_APARELHO : EXEMPLO_PRODUTO;
    grupos.push({ nome: 'Teste', tamanho: t.tamanho, campos: t.campos, itens: [conteudoExemplo(ex, { campos: t.campos, parcelas: t.parcelas, tabela, origem })] });
  } else {
    const mA = escolherModelo(modelos, 'aparelho', pedido.modelo);
    const mP = escolherModelo(modelos, 'produto', pedido.modeloProduto);
    const aparelhos = etiquetas.filter((e) => e.tipo === 'aparelho');
    const produtos = etiquetas.filter((e) => e.tipo === 'produto');
    if (mA && aparelhos.length > 0) {
      const itens = repetirCopias(aparelhos, mA.copias, MAX_ETIQUETAS).map((e) => conteudoDe(e, { campos: mA.campos, parcelas: mA.parcelas, tabela, origem }));
      grupos.push({ nome: mA.nome, tamanho: mA.tamanho, campos: mA.campos, itens });
    }
    if (mP && produtos.length > 0) {
      grupos.push({ nome: mP.nome, tamanho: mP.tamanho, campos: mP.campos, itens: produtos.map((e) => conteudoDe(e, { campos: mP.campos, parcelas: mP.parcelas, tabela, origem })) });
    }
  }
  const usaLogo = grupos.some((g) => g.campos.includes('logo'));
  const logo = usaLogo ? await linkDaLogo(caminhoLogo) : null;
  const total = grupos.reduce((n, g) => n + g.itens.length, 0);
  const tamanhos = [...new Set(grupos.map((g) => g.tamanho))];
  const primeiro = tamanhos[0];
  // página padrão = a do primeiro grupo (navegador sem página nomeada)
  const estilo = [...tamanhos.map(regraPagina), primeiro ? regraPagina(primeiro).replace(`@page etq-${primeiro}`, '@page') : ''].join('\n');
  const resumo = grupos.map((g) => `${g.nome} · ${MEDIDA_ETIQUETA[g.tamanho].rotulo}`).join(' + ');

  return (
    <div className="impressao">
      <style>{estilo}</style>
      <header className="barra-impressao">
        <Link href="/estoque/etiquetas" className="voltar">‹ Etiquetas</Link>
        <span className="discreto">{total} {total === 1 ? 'etiqueta' : 'etiquetas'}{resumo ? ` · ${resumo}` : ''}</span>
        {total > 0 ? <BotaoImprimir /> : null}
      </header>
      {total === 0 ? (
        <p className="estado-vazio">Nada para imprimir. <Link href="/estoque/etiquetas">Escolha os itens</Link>.</p>
      ) : (
        grupos.map((g, i) => (
          <div key={i} className={`folha-etiquetas folha-${g.tamanho === 'a4' ? 'a4' : 'termica'}`} style={{ page: `etq-${g.tamanho}` }}>
            {g.itens.map((c, n) => <Etiqueta key={n} c={c} campos={g.campos} tamanho={g.tamanho} logo={logo} />)}
          </div>
        ))
      )}
    </div>
  );
}
