import type { Metadata } from 'next';
import Link from 'next/link';
import { formatarImei, formatarReais } from '@gestorcell/core';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { svgCodigoDeBarras } from '@/lib/etiquetas/codigo.ts';
import { montarEtiquetas, type Etiqueta } from '@/lib/etiquetas/dados.ts';
import { FORMATOS, lerPedido, pedidoVazio } from '@/lib/etiquetas/pedido.ts';
import { nomeAparelho, ROTULO_CONDICAO } from '@/lib/formato.ts';
import { BotaoImprimir } from './BotaoImprimir.tsx';

export const metadata: Metadata = { title: 'Etiquetas · GestorCell' };

function Codigo({ texto }: { texto: string }) {
  // SVG gerado no servidor a partir de texto validado (só [0-9A-Z.-])
  return <div className="etq-barras" aria-hidden="true" dangerouslySetInnerHTML={{ __html: svgCodigoDeBarras(texto) }} />;
}

function UmaEtiqueta({ e }: { e: Etiqueta }) {
  if (e.tipo === 'aparelho') {
    const codigo = e.imei1 ?? e.serial;
    const detalhes = [ROTULO_CONDICAO[e.condicao] ?? e.condicao, e.bateria !== null ? `Bateria ${e.bateria}%` : null].filter(Boolean).join(' · ');
    return (
      <div className="etq">
        <div className="etq-topo">
          <strong className="etq-nome">{nomeAparelho({ nome: e.nome, capacidade_gb: e.capacidadeGb, cor: e.cor })}</strong>
          {e.preco !== null ? <strong className="etq-preco">{formatarReais(e.preco)}</strong> : null}
        </div>
        <span className="etq-detalhe">{detalhes}</span>
        {codigo ? <Codigo texto={codigo} /> : null}
        <span className="etq-numero">{e.imei1 ? `IMEI ${formatarImei(e.imei1)}` : e.serial ? `Série ${e.serial}` : ''}</span>
      </div>
    );
  }
  return (
    <div className="etq">
      <div className="etq-topo">
        <strong className="etq-nome">{e.nome}</strong>
        {e.preco !== null ? <strong className="etq-preco">{formatarReais(e.preco)}</strong> : null}
      </div>
      {e.codigoBarras ? <Codigo texto={e.codigoBarras} /> : null}
      <span className="etq-numero">{e.codigoBarras ?? ''}</span>
    </div>
  );
}

export default async function Etiquetas({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const s = await exigirPermissaoTela('estoque.ver');
  const pedido = lerPedido(await searchParams);
  const etiquetas = pedidoVazio(pedido) ? [] : await comEmpresa(contexto(s), (tx) => montarEtiquetas(tx, pedido));
  const termica = pedido.formato === 'termica';

  return (
    <div className={termica ? 'impressao impressao-termica' : 'impressao impressao-a4'}>
      {/* tamanho da página na impressão, conforme o formato escolhido */}
      <style>{termica ? '@page { size: 50mm 30mm; margin: 0; }' : '@page { size: A4; margin: 12.7mm 4.7mm; }'}</style>
      <header className="barra-impressao">
        <Link href="/estoque/etiquetas" className="voltar">‹ Escolher etiquetas</Link>
        <span className="discreto">{etiquetas.length} {etiquetas.length === 1 ? 'etiqueta' : 'etiquetas'} · {FORMATOS[pedido.formato].rotulo}</span>
        {etiquetas.length > 0 ? <BotaoImprimir /> : null}
      </header>
      {etiquetas.length === 0 ? (
        <p className="estado-vazio">Nada para imprimir. <Link href="/estoque/etiquetas">Escolha os itens</Link>.</p>
      ) : (
        <div className="folha-etiquetas">{etiquetas.map((e, n) => <UmaEtiqueta key={n} e={e} />)}</div>
      )}
    </div>
  );
}
