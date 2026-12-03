import type { CampoEtiqueta, TamanhoEtiqueta } from '@gestorcell/core';

/** O que pode sair numa etiqueta, já formatado (o servidor monta). */
export interface ConteudoEtiqueta {
  nome: string;
  condicao: string | null;
  bateria: string | null;
  preco: string | null;
  parcela: string | null;
  /** Texto embaixo do código de barras (IMEI, série ou código do produto). */
  numero: string | null;
  /** SVGs gerados no servidor a partir de texto validado (codigo.ts). */
  barras: string | null;
  qr: string | null;
}

/**
 * Uma etiqueta no tamanho real (mm). Serve para a impressão e para a prévia
 * do modelo: mostra só os campos marcados no modelo.
 */
export function Etiqueta({ c, campos, tamanho, logo }: { c: ConteudoEtiqueta; campos: readonly CampoEtiqueta[]; tamanho: TamanhoEtiqueta; logo: string | null }) {
  const tem = (x: CampoEtiqueta) => campos.includes(x);
  const detalhe = [tem('condicao') ? c.condicao : null, tem('bateria') ? c.bateria : null].filter(Boolean).join(' · ');
  const qr = tem('qr') && c.qr;
  const barras = tem('codigo_barras') && c.barras;
  return (
    <div className={`etq etq-${tamanho}${qr ? ' etq-com-qr' : ''}`}>
      <div className="etq-texto">
        {tem('logo') && logo ? <img className="etq-logo" src={logo} alt="" /> : null}
        {tem('modelo') ? <strong className="etq-nome">{c.nome}</strong> : null}
        {detalhe ? <span className="etq-detalhe">{detalhe}</span> : null}
        {tem('preco') && c.preco ? <strong className="etq-preco">{c.preco}</strong> : null}
        {tem('parcelado') && c.parcela ? <span className="etq-parcela">{c.parcela}</span> : null}
        {barras ? (
          <span className="etq-codigo">
            {/* SVG do servidor, de texto validado (só [0-9A-Z.-]) */}
            <span className="etq-barras" aria-hidden="true" dangerouslySetInnerHTML={{ __html: barras }} />
            <span className="etq-numero">{c.numero}</span>
          </span>
        ) : null}
      </div>
      {qr ? <span className="etq-qr" aria-hidden="true" dangerouslySetInnerHTML={{ __html: qr }} /> : null}
    </div>
  );
}
