'use server';

import { ErroDominio } from '@gestorcell/core';
import { contexto, exigirPermissao } from '@/lib/auth/sessao.ts';
import { comEmpresa, ErroBancoInesperado } from '@/lib/db/index.ts';
import { criarModelo, listarMarcas } from './dados.ts';
import { lerDadosModelo } from './regras.ts';

export type RespostaModelo =
  | { ok: true; modelo: { id: string; nome: string; capacidadeGb: number | null; cor: string | null } }
  | { ok: false; erro: string };

/** Modelo que falta no catálogo, cadastrado pela loja na hora da entrada. Só ela enxerga. */
export async function criarModeloAcao(f: { marca: string; categoria: string; nome: string; capacidade: string; cor: string }): Promise<RespostaModelo> {
  const s = await exigirPermissao('estoque.entrada');
  try {
    return await comEmpresa(contexto(s), async (tx) => {
      const d = lerDadosModelo(f, await listarMarcas(tx));
      const id = await criarModelo(tx, d);
      const [m] = await tx<{ id: string; nome: string; capacidadeGb: number | null; cor: string | null }[]>`
        select id, nome, capacidade_gb as "capacidadeGb", cor from modelo where id = ${id}`;
      return { ok: true as const, modelo: m! };
    });
  } catch (e) {
    if (e instanceof ErroDominio) return { ok: false, erro: e.message };
    if (e instanceof ErroBancoInesperado) { console.error(e.cause); return { ok: false, erro: e.message }; }
    throw e;
  }
}
