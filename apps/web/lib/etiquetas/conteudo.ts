// Monta o conteúdo de cada etiqueta no servidor: textos formatados, código de
// barras e QR Code (que abre a ficha no sistema, com login).
import 'server-only';
import { formatarImei, formatarReais, parcelaDaEtiqueta, type CampoEtiqueta, type TabelaTaxas } from '@gestorcell/core';
import type { ConteudoEtiqueta } from '@/components/Etiqueta.tsx';
import { nomeAparelho, ROTULO_CONDICAO } from '../formato.ts';
import { svgCodigoDeBarras, svgQrCode } from './codigo.ts';
import type { Etiqueta } from './dados.ts';

export interface Opcoes {
  campos: readonly CampoEtiqueta[];
  parcelas: number;
  tabela: TabelaTaxas | null;
  /** Endereço do app (https://…), para o QR Code. */
  origem: string;
}

const barrasSeguro = (t: string | null) => {
  if (!t) return null;
  try { return svgCodigoDeBarras(t); } catch { return null; }
};

export function conteudoDe(e: Etiqueta, o: Opcoes): ConteudoEtiqueta {
  const tem = (x: CampoEtiqueta) => o.campos.includes(x);
  const p = tem('parcelado') ? parcelaDaEtiqueta(e.preco, o.tabela, o.parcelas) : null;
  const comum = {
    preco: e.preco !== null ? formatarReais(e.preco) : null,
    parcela: p ? `ou ${p.parcelas}x de ${formatarReais(p.valorParcela)}` : null,
  };
  if (e.tipo === 'aparelho') {
    const codigo = e.imei1 ?? e.serial;
    return {
      ...comum,
      nome: nomeAparelho({ nome: e.nome, capacidade_gb: e.capacidadeGb, cor: e.cor }),
      condicao: ROTULO_CONDICAO[e.condicao] ?? e.condicao,
      bateria: e.bateria !== null ? `Bateria ${e.bateria}%` : null,
      numero: e.imei1 ? formatarImei(e.imei1) : e.serial ? `Série ${e.serial}` : null,
      barras: tem('codigo_barras') ? barrasSeguro(codigo) : null,
      qr: tem('qr') ? svgQrCode(`${o.origem}/estoque/${e.id}`) : null,
    };
  }
  return {
    ...comum,
    nome: e.nome,
    condicao: null,
    bateria: null,
    numero: e.codigoBarras,
    barras: tem('codigo_barras') ? barrasSeguro(e.codigoBarras) : null,
    qr: tem('qr') ? svgQrCode(`${o.origem}/estoque/produtos/${e.id}`) : null,
  };
}

/** Exemplos para a prévia e o "Imprimir teste" (o QR abre o Estoque). */
export const EXEMPLO_APARELHO: Etiqueta = {
  tipo: 'aparelho', id: '', nome: 'iPhone 15', capacidadeGb: 128, cor: 'Preto', condicao: 'seminovo', bateria: 91, preco: 339000, imei1: '356938035643809', serial: null,
};
export const EXEMPLO_PRODUTO: Etiqueta = { tipo: 'produto', id: '', nome: 'Capinha de silicone', preco: 4990, codigoBarras: '7891234567895' };

export function conteudoExemplo(e: Etiqueta, o: Opcoes): ConteudoEtiqueta {
  const c = conteudoDe(e, o);
  return { ...c, qr: o.campos.includes('qr') ? svgQrCode(`${o.origem}/estoque`) : null };
}
