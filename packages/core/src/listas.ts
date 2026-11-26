import { MOTIVOS_BAIXA_PADRAO } from './estoque.ts';

/**
 * Listas que cada loja edita em Configurações. A loja nova nasce com estes
 * padrões (gatilho da migração 0010); o teste `listas.test.ts` confere que a
 * migração e este arquivo têm os mesmos itens. Mudou um, mude o outro.
 */
export const TIPOS_LISTA = ['motivo_baixa', 'origem_cliente', 'defeito'] as const;
export type TipoLista = (typeof TIPOS_LISTA)[number];

export const ROTULO_LISTA: Readonly<Record<TipoLista, { titulo: string; ajuda: string }>> = {
  motivo_baixa: { titulo: 'Motivos de baixa', ajuda: 'Aparecem ao dar baixa num aparelho que saiu sem venda.' },
  origem_cliente: { titulo: 'Origens de cliente', ajuda: 'Como o cliente conheceu a loja (cadastro de clientes).' },
  defeito: { titulo: 'Defeitos', ajuda: 'Atalhos ao abrir uma ordem de serviço.' },
};

export const LISTAS_PADRAO: Readonly<Record<TipoLista, readonly string[]>> = {
  motivo_baixa: MOTIVOS_BAIXA_PADRAO,
  origem_cliente: ['Instagram', 'Indicação', 'Google', 'WhatsApp', 'Passou na loja', 'Facebook', 'Outro'],
  defeito: ['Tela quebrada', 'Bateria', 'Não carrega', 'Câmera', 'Áudio', 'Botões', 'Face ID', 'Molhou', 'Não liga', 'Outro'],
};

export function ehTipoLista(v: unknown): v is TipoLista {
  return typeof v === 'string' && (TIPOS_LISTA as readonly string[]).includes(v);
}

/** Nome de item: espaços limpos, de 1 a 60 caracteres. Devolve null se inválido. */
export function limparNomeItem(v: unknown): string | null {
  const s = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '';
  return s.length >= 1 && s.length <= 60 ? s : null;
}
