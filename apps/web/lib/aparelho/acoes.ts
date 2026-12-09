'use server';

import { revalidatePath } from 'next/cache';
import { ErroDominio, lerIdentificacao, pode, type Permissao } from '@gestorcell/core';
import { contexto, exigirPermissao, exigirSessao } from '@/lib/auth/sessao.ts';
import { comEmpresa, ErroBancoInesperado, type Transacao } from '@/lib/db/index.ts';
import { alterarPreco, darBaixa, estornarBaixa, informarIdentificacao, mudarMarcador, mudarSituacao, type Quem } from './ficha.ts';
import { opcoesAtivas } from '@/lib/listas/dados.ts';
import { lerPrecoNovo, lerStatusManual, montarMotivoBaixa } from './regras.ts';

export interface EstadoAcao {
  ok?: string;
  erro?: string;
}

async function executar(
  permissao: Permissao, form: FormData, sucesso: string,
  fn: (tx: Transacao, id: string, q: Quem) => Promise<void>,
): Promise<EstadoAcao> {
  const s = await exigirPermissao(permissao);
  const id = String(form.get('id') ?? '');
  try {
    await comEmpresa(contexto(s), (tx) => fn(tx, id, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  } catch (e) {
    if (e instanceof ErroDominio) return { erro: e.message };
    if (e instanceof ErroBancoInesperado) {
      console.error(e.cause);
      return { erro: e.message };
    }
    throw e;
  }
  revalidatePath(`/estoque/${id}`);
  return { ok: sucesso };
}

export async function mudarSituacaoAcao(_a: EstadoAcao, form: FormData): Promise<EstadoAcao> {
  return executar('estoque.editar', form, 'Situação alterada.', async (tx, id, q) => {
    const [a] = await tx<{ status: Parameters<typeof lerStatusManual>[0] }[]>`select status from item_serializado where id = ${/^[0-9a-f-]{36}$/i.test(id) ? id : null}`;
    if (!a) throw new ErroDominio('APARELHO_NAO_ENCONTRADO', 'Aparelho não encontrado.');
    await mudarSituacao(tx, id, lerStatusManual(a.status, form.get('para')), q);
  });
}

export async function alterarPrecoAcao(_a: EstadoAcao, form: FormData): Promise<EstadoAcao> {
  return executar('estoque.editar', form, 'Preço salvo.', (tx, id, q) => alterarPreco(tx, id, lerPrecoNovo(form.get('preco')), q));
}

export async function darBaixaAcao(_a: EstadoAcao, form: FormData): Promise<EstadoAcao> {
  return executar('estoque.baixa', form, 'Baixa registrada.', async (tx, id, q) => {
    const motivos = await opcoesAtivas(tx, 'motivo_baixa');
    await darBaixa(tx, id, montarMotivoBaixa(form.get('motivo'), form.get('observacao'), motivos), q);
  });
}

export async function estornarBaixaAcao(_a: EstadoAcao, form: FormData): Promise<EstadoAcao> {
  return executar('estoque.estornar_baixa', form, 'Baixa estornada: o aparelho voltou ao estoque como "Em revisão".', (tx, id) =>
    estornarBaixa(tx, id, form.get('motivo')));
}

export type RespostaImei = { ok: true; detalhe: string } | { ok: false; erro: string };

/**
 * Informa o IMEI de um aparelho com IMEI pendente. Vale na ficha (quem mexe
 * no estoque) e no PDV (quem vende), por isso aceita as duas permissões.
 */
export async function informarImeiAcao(id: string, imei: string, serial: string): Promise<RespostaImei> {
  const s = await exigirSessao();
  if (!pode(s.permissoes, 'estoque.editar') && !pode(s.permissoes, 'venda.criar')) {
    return { ok: false, erro: 'Seu perfil não pode informar o IMEI. Peça a quem vende ou cuida do estoque.' };
  }
  try {
    const ids = lerIdentificacao(String(imei ?? '').slice(0, 40), String(serial ?? '').slice(0, 40));
    await comEmpresa(contexto(s), (tx) => informarIdentificacao(tx, String(id ?? ''), ids, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
    revalidatePath(`/estoque/${id}`);
    revalidatePath('/estoque');
    return { ok: true, detalhe: ids.imei1 ? `IMEI ${ids.imei1}` : `Série ${ids.serial}` };
  } catch (e) {
    if (e instanceof ErroDominio) return { ok: false, erro: e.message };
    if (e instanceof ErroBancoInesperado) { console.error(e.cause); return { ok: false, erro: e.message }; }
    throw e;
  }
}

export async function marcadorAcao(_a: EstadoAcao, form: FormData): Promise<EstadoAcao> {
  const op = form.get('op') === 'tirar' ? 'tirar' : 'incluir';
  return executar('estoque.editar', form, op === 'tirar' ? 'Marcador tirado.' : 'Marcador incluído.',
    (tx, id, q) => mudarMarcador(tx, id, op, form.get('marcador'), q));
}
