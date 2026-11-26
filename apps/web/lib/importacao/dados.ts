// Mapa da importação por planilha, na transação do comEmpresa.
import type { Transacao } from '../db/acesso.ts';
import { CAMPOS_APARELHO, type MapaSalvo } from './aparelhos.ts';

export type TipoImportacao = 'entrada_aparelhos' | 'produtos';

/** Quantos textos de modelo guardar (os mais recentes ficam). */
export const LIMITE_MODELOS_SALVOS = 1000;

export async function lerMapa(tx: Transacao, tipo: TipoImportacao): Promise<MapaSalvo | null> {
  const [m] = await tx<{ colunas: MapaSalvo['colunas']; modelos: MapaSalvo['modelos'] }[]>`
    select colunas, modelos from importacao_mapa where tipo = ${tipo}`;
  return m ? { colunas: m.colunas, modelos: m.modelos } : null;
}

/** Só aceita campos conhecidos, textos curtos e modelos que existem no catálogo. */
export async function limparMapa(tx: Transacao, bruto: unknown): Promise<MapaSalvo> {
  const b = (typeof bruto === 'object' && bruto !== null ? bruto : {}) as { colunas?: unknown; modelos?: unknown };
  const colunas: MapaSalvo['colunas'] = {};
  if (typeof b.colunas === 'object' && b.colunas !== null) {
    for (const campo of CAMPOS_APARELHO) {
      const v = (b.colunas as Record<string, unknown>)[campo];
      if (typeof v === 'string' && v.length >= 1 && v.length <= 80) colunas[campo] = v;
    }
  }
  const pares: [string, string][] = [];
  if (typeof b.modelos === 'object' && b.modelos !== null) {
    for (const [k, v] of Object.entries(b.modelos as Record<string, unknown>)) {
      if (k.length >= 1 && k.length <= 100 && typeof v === 'string' && /^[a-z0-9-]{1,80}$/.test(v)) pares.push([k, v]);
    }
  }
  const ids = [...new Set(pares.map(([, v]) => v))];
  const existentes = ids.length === 0 ? new Set<string>()
    : new Set((await tx<{ id: string }[]>`select id from modelo where id = any(${ids}::text[])`).map((r) => r.id));
  const modelos = Object.fromEntries(pares.filter(([, v]) => existentes.has(v)));
  return { colunas, modelos };
}

/**
 * Junta com o que já estava salvo e grava. Passando do limite, os textos
 * desta importação ficam e os antigos completam até o limite (o jsonb não
 * guarda a ordem das chaves, então não dá para saber qual antigo é o mais velho).
 */
export async function salvarMapa(tx: Transacao, tipo: TipoImportacao, novo: MapaSalvo, empresaId: string): Promise<void> {
  const antes = await lerMapa(tx, tipo);
  const novos = Object.entries(novo.modelos).slice(0, LIMITE_MODELOS_SALVOS);
  const chaves = new Set(novos.map(([k]) => k));
  const antigos = Object.entries(antes?.modelos ?? {}).filter(([k]) => !chaves.has(k)).slice(0, LIMITE_MODELOS_SALVOS - novos.length);
  const modelos = Object.fromEntries([...novos, ...antigos]);
  await tx`
    insert into importacao_mapa (empresa_id, tipo, colunas, modelos)
    values (${empresaId}, ${tipo}, ${tx.json(novo.colunas)}, ${tx.json(modelos)})
    on conflict (empresa_id, tipo) do update
       set colunas = excluded.colunas, modelos = excluded.modelos, atualizado_em = now()`;
}
