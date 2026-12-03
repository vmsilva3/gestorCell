import { MOTIVOS_BAIXA_PADRAO } from './estoque.ts';

/**
 * Listas que cada loja edita em Configurações. A loja nova nasce com estes
 * padrões (função listas_padrao, hoje na migração 0047); o teste `listas.test.ts` confere que a
 * migração e este arquivo têm os mesmos itens. Mudou um, mude o outro.
 */
export const TIPOS_LISTA = ['origem_cliente', 'motivo_baixa', 'defeito', 'marcador', 'categoria_produto'] as const;
export type TipoLista = (typeof TIPOS_LISTA)[number];

export const ROTULO_LISTA: Readonly<Record<TipoLista, { titulo: string; ajuda: string }>> = {
  origem_cliente: { titulo: 'Origens de cliente', ajuda: 'Como o cliente conheceu a loja (cadastro de clientes).' },
  motivo_baixa: { titulo: 'Motivos de baixa', ajuda: 'Usados quando um aparelho sai sem venda.' },
  defeito: { titulo: 'Defeitos de OS', ajuda: 'Atalhos ao abrir uma ordem de serviço.' },
  marcador: { titulo: 'Etiquetas de aparelho', ajuda: 'Sugeridas ao marcar um aparelho na ficha. Servem para achar e agrupar o estoque.' },
  categoria_produto: { titulo: 'Categorias de produto', ajuda: 'Sugeridas no cadastro de produto (caixa de som, bicicleta elétrica…). Servem para achar e filtrar o estoque.' },
};

export const LISTAS_PADRAO: Readonly<Record<TipoLista, readonly string[]>> = {
  origem_cliente: ['Instagram', 'Indicação', 'Google', 'WhatsApp', 'Passou na loja', 'Facebook', 'Outro'],
  motivo_baixa: MOTIVOS_BAIXA_PADRAO,
  defeito: ['Tela quebrada', 'Bateria', 'Não carrega', 'Câmera', 'Áudio', 'Botões', 'Face ID', 'Molhou', 'Não liga', 'Outro'],
  marcador: ['Vitrine', 'Anunciado no Instagram', 'Bateria trocada', 'Tela trocada'],
  categoria_produto: ['Capas e películas', 'Carregadores e cabos', 'Fones e caixas de som', 'Informática', 'Games', 'Mobilidade elétrica'],
};

export function ehTipoLista(v: unknown): v is TipoLista {
  return typeof v === 'string' && (TIPOS_LISTA as readonly string[]).includes(v);
}

/** Tamanho máximo do nome: etiqueta de aparelho vira marcador (até 30); categoria de produto, até 40. */
export function maximoNomeItem(tipo: TipoLista): number {
  return tipo === 'marcador' ? 30 : tipo === 'categoria_produto' ? 40 : 60;
}

/** Nome de item: espaços limpos, de 1 ao máximo do tipo (60 por padrão). Devolve null se inválido. */
export function limparNomeItem(v: unknown, maximo = 60): string | null {
  const s = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '';
  return s.length >= 1 && s.length <= maximo ? s : null;
}
