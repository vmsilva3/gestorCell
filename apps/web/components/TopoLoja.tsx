import { formatarCnpj, formatarWhatsapp } from '@gestorcell/core';

/**
 * Topo dos documentos da loja (recibo, comprovante da OS, termo de compra e
 * orçamento): logo acima do nome, quando a loja tem logo. `logo` é o link
 * assinado gerado no servidor (lib/etiquetas/logo.ts).
 */
export function TopoLoja({ loja, logo }: {
  loja: { nome: string; cnpj?: string | null | undefined; endereco: string | null; whatsapp: string | null };
  logo?: string | null | undefined;
}) {
  return (
    <header className="recibo-topo">
      {logo ? <img src={logo} alt={`Logo da ${loja.nome}`} className="recibo-logo" /> : null}
      <strong className="recibo-loja">{loja.nome}</strong>
      {loja.cnpj ? <span>CNPJ {formatarCnpj(loja.cnpj)}</span> : null}
      {loja.endereco ? <span>{loja.endereco}</span> : null}
      {loja.whatsapp ? <span>WhatsApp {formatarWhatsapp(loja.whatsapp)}</span> : null}
    </header>
  );
}
