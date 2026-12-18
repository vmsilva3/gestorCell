import type { Metadata } from 'next';
import { formatarReais, situacaoDoOrcamentoVenda, hojeNoFuso } from '@gestorcell/core';
import { LinhasOrcamento } from '@/components/LinhasOrcamento.tsx';
import { lerLogoDoLink, lerOrcamentoPublico } from '@/lib/db/index.ts';
import { linkDaLogo } from '@/lib/etiquetas/logo.ts';
import { TopoLoja } from '@/components/TopoLoja.tsx';
import { dataBr, numeroOv, textoParcelado } from '@/lib/orcamentos/regras.ts';
import { linkWhatsapp } from '@/lib/recibo/regras.ts';
import { QueroComprar } from './QueroComprar.tsx';

// Orçamento pelo link que a loja mandou: sem login, só com o token.
export const metadata: Metadata = { title: 'Seu orçamento', robots: { index: false, follow: false } };

export default async function OrcamentoDoCliente({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [o, caminhoLogo] = await Promise.all([lerOrcamentoPublico(token), lerLogoDoLink('orcamento', token)]);
  if (!o) {
    return (
      <main className="pagina">
        <h1>Orçamento não encontrado</h1>
        <p className="discreto">Confira o link que a loja mandou. Link vencido ou trocado não abre mais: peça um novo à loja.</p>
      </main>
    );
  }
  const logo = await linkDaLogo(caminhoLogo);
  const situacao = situacaoDoOrcamentoVenda(o.status, o.validade, hojeNoFuso());
  const parcelado = textoParcelado(o.resumo);
  return (
    <div className="impressao impressao-recibo-a4">
      <main className="recibo recibo-a4 orcamento-cliente">
        <TopoLoja loja={o.loja} logo={logo} />
        <h1 className="recibo-titulo">Orçamento {numeroOv(o.numero)}</h1>
        <p className="recibo-meta">{o.cliente ? `Para ${o.cliente.trim().split(/\s+/)[0]} · v` : 'V'}álido até {dataBr(o.validade)}</p>
        <LinhasOrcamento resumo={o.resumo} rotuloTroca="Seu aparelho na troca" />
        {o.resumo.total > 0 ? <p className="recibo-meta">{formatarReais(o.resumo.total)} à vista no Pix{parcelado ? ` ou ${parcelado} no crédito` : ''}</p> : null}
        {situacao === 'aberto' ? <QueroComprar token={token} />
          : situacao === 'aceito' ? <p className="aviso-ok" role="status">A loja já sabe que você quer comprar e vai chamar você no WhatsApp.</p>
          : situacao === 'vendido' ? <p className="aviso-ok" role="status">Compra concluída. Obrigado!</p>
          : situacao === 'vencido' ? <p className="aviso" role="status">Este orçamento venceu. Peça um novo à loja.</p>
          : <p className="aviso" role="status">Este orçamento foi cancelado. Fale com a loja.</p>}
        {o.loja.whatsapp ? <p className="recibo-meta"><a href={linkWhatsapp(o.loja.whatsapp, `Olá! É sobre o orçamento ${numeroOv(o.numero)}.`)}>Falar com a loja no WhatsApp</a></p> : null}
        {situacao === 'aberto' || situacao === 'aceito' ? <p className="recibo-meta discreto">O orçamento não reserva os itens: depende do estoque da loja.</p> : null}
      </main>
    </div>
  );
}
