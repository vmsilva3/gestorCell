// Modelo cadastrado pela loja (quando falta no catálogo). Puro, para testar.
import { ErroDominio } from '@gestorcell/core';

export const CATEGORIAS_MODELO = ['celular', 'tablet', 'notebook', 'relogio', 'outro'] as const;
export type CategoriaModelo = (typeof CATEGORIAS_MODELO)[number];
export const ROTULO_CATEGORIA_MODELO: Readonly<Record<CategoriaModelo, string>> = {
  celular: 'Celular', tablet: 'Tablet', notebook: 'Notebook', relogio: 'Relógio', outro: 'Outro com nº de série (fone, console, bicicleta elétrica…)',
};

export interface DadosModelo { marca: string; categoria: CategoriaModelo; nome: string; capacidadeGb: number | null; cor: string | null }

/** Capacidade digitada: "128", "128 GB", "1 TB", "1TB". Vazio: sem capacidade. */
export function lerCapacidade(texto: string): number | null {
  const t = texto.trim().toUpperCase().replace(/\s+/g, '');
  if (!t) return null;
  const m = /^(\d{1,5})(GB|G|TB|T)?$/.exec(t);
  if (!m) throw new ErroDominio('MODELO_CAPACIDADE', 'Capacidade em GB ou TB, como 128 ou 1 TB.');
  const gb = Number(m[1]) * (m[2]?.startsWith('T') ? 1024 : 1);
  if (gb < 1 || gb > 16384) throw new ErroDominio('MODELO_CAPACIDADE', 'A capacidade vai de 1 GB a 16 TB.');
  return gb;
}

export function lerDadosModelo(f: { marca: unknown; categoria: unknown; nome: unknown; capacidade: unknown; cor: unknown }, marcas: readonly string[]): DadosModelo {
  const texto = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
  const marca = texto(f.marca);
  if (!marcas.includes(marca)) throw new ErroDominio('MODELO_MARCA', 'Escolha a marca da lista.');
  const categoria = (CATEGORIAS_MODELO as readonly string[]).includes(texto(f.categoria)) ? (texto(f.categoria) as CategoriaModelo) : 'celular';
  const nome = texto(f.nome);
  if (nome.length < 2 || nome.length > 80) throw new ErroDominio('MODELO_NOME', 'Informe o nome do modelo, como Galaxy S23.');
  const cor = texto(f.cor).slice(0, 40) || null;
  return { marca, categoria, nome, capacidadeGb: lerCapacidade(texto(f.capacidade)), cor };
}
