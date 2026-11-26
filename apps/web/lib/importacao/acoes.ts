'use server';

import { contexto, exigirPermissao } from '@/lib/auth/sessao.ts';
import { comEmpresa, ErroBancoInesperado } from '@/lib/db/index.ts';
import { limparMapa, salvarMapa } from './dados.ts';

/** Guarda o mapa de colunas e modelos da planilha de aparelhos para a próxima importação. */
export async function salvarMapaAparelhosAcao(mapa: unknown): Promise<{ ok: boolean }> {
  const s = await exigirPermissao('estoque.entrada');
  try {
    await comEmpresa(contexto(s), async (tx) => salvarMapa(tx, 'entrada_aparelhos', await limparMapa(tx, mapa), s.empresaId));
    return { ok: true };
  } catch (e) {
    // não guardar o mapa não impede a entrada: só não fica lembrado
    if (e instanceof ErroBancoInesperado) { console.error(e.cause); return { ok: false }; }
    throw e;
  }
}
