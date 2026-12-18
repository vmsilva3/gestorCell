import type { Metadata } from 'next';
import { ComprovanteOs } from '@/components/ComprovanteOs.tsx';
import { BotaoImprimir } from '@/app/etiquetas/BotaoImprimir.tsx';
import { TabelaOrcamento } from '@/components/OrcamentoOs.tsx';
import { lerLogoDoLink, lerOsPublica } from '@/lib/db/index.ts';
import { linkDaLogo } from '@/lib/etiquetas/logo.ts';
import { DecidirOrcamento } from './DecidirOrcamento.tsx';
import { CopiarPix } from './CopiarPix.tsx';
import { formatarReais, pixCopiaECola, valorDoSinal } from '@gestorcell/core';

// Acompanhamento da OS pelo link que a loja mandou: sem login, só com o token.
export const metadata: Metadata = { title: 'Acompanhe seu conserto', robots: { index: false, follow: false } };

export default async function Acompanhar({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [os, caminhoLogo] = await Promise.all([lerOsPublica(token), lerLogoDoLink('os', token)]);
  if (!os) {
    return (
      <main className="pagina">
        <h1>Ordem de serviço não encontrada</h1>
        <p className="discreto">Confira o link que a loja mandou. Link vencido ou trocado não abre mais: peça um novo à loja.</p>
      </main>
    );
  }
  const logo = await linkDaLogo(caminhoLogo);
  return (
    <div className="impressao impressao-recibo-a4">
      <style>{'@page { size: A4; margin: 15mm; }'}</style>
      <header className="barra-impressao">
        <span className="discreto">Esta página mostra o andamento do seu conserto.</span>
        <BotaoImprimir />
      </header>
      {os.orcamento ? (
        <section className="recibo recibo-a4 orcamento-cliente" aria-labelledby="t-orcamento-cliente">
          <h2 id="t-orcamento-cliente" className="recibo-titulo">Orçamento do conserto</h2>
          <p className="recibo-meta">Enviado em {os.orcamento.enviado_em}</p>
          <TabelaOrcamento orcamento={os.orcamento} />
          {os.orcamento.aprovado_em ? <p className="aviso-ok" role="status">Aprovado em {os.orcamento.aprovado_em}.</p>
            : os.orcamento.recusado_em ? <p className="aviso" role="status">Recusado em {os.orcamento.recusado_em}. A loja vai entrar em contato.</p>
            : os.status === 'aguardando_aprovacao' ? <DecidirOrcamento token={token} total={os.orcamento.total ?? 0} /> : null}
          {os.sinal ? <p className="sinal-cliente">Sinal recebido pela loja: <strong>{formatarReais(os.sinal.valor)}</strong> em {os.sinal.quando}.</p>
            : os.pix && os.status !== 'entregue' && os.status !== 'sem_conserto' && os.status !== 'cancelada' && !os.orcamento.recusado_em && (os.orcamento.total ?? 0) > 0 ? (() => {
              const valor = valorDoSinal(os.orcamento.total ?? 0, os.pix.sinal_bps);
              if (valor <= 0) return null;
              return (
                <div className="sinal-cliente">
                  <p>Para começar o conserto, a loja pede um sinal de <strong>{formatarReais(valor)}</strong>. Pague pelo Pix e mande o comprovante para a loja pelo WhatsApp.</p>
                  <p className="recibo-meta">Chave Pix: <strong>{os.pix.chave}</strong></p>
                  <CopiarPix codigo={pixCopiaECola({ chave: os.pix.chave, nome: os.pix.nome, cidade: os.pix.cidade, valor, identificador: `OS${os.numero}` })} />
                </div>
              );
            })() : null}
        </section>
      ) : null}
      <ComprovanteOs os={os} formato="a4" mostrarHistorico logo={logo} />
    </div>
  );
}
