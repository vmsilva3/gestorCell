import type { Metadata } from 'next';
import { ComprovanteOs } from '@/components/ComprovanteOs.tsx';
import { BotaoImprimir } from '@/app/etiquetas/BotaoImprimir.tsx';
import { TabelaOrcamento } from '@/components/OrcamentoOs.tsx';
import { lerOsPublica } from '@/lib/db/index.ts';
import { DecidirOrcamento } from './DecidirOrcamento.tsx';

// Acompanhamento da OS pelo link que a loja mandou: sem login, só com o token.
export const metadata: Metadata = { title: 'Acompanhe seu conserto', robots: { index: false, follow: false } };

export default async function Acompanhar({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const os = await lerOsPublica(token);
  if (!os) {
    return (
      <main className="pagina">
        <h1>Ordem de serviço não encontrada</h1>
        <p className="discreto">Confira o link que a loja mandou ou peça um novo.</p>
      </main>
    );
  }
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
        </section>
      ) : null}
      <ComprovanteOs os={os} formato="a4" mostrarHistorico />
    </div>
  );
}
