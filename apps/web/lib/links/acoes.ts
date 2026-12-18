'use server';

import { headers } from 'next/headers';
import { ehTipoLinkCliente, ErroDominio } from '@gestorcell/core';
import { contexto, exigirPermissao } from '@/lib/auth/sessao.ts';
import { origemDoApp } from '@/lib/cadastro/regras.ts';
import { comEmpresa, ErroBancoInesperado } from '@/lib/db/index.ts';
import { tokenDaOs } from '@/lib/os/dados.ts';
import { tokenDoOrcamento } from '@/lib/orcamentos/dados.ts';
import { tokenDoRecibo } from '@/lib/recibo/dados.ts';

export interface EstadoLinkNovo { link?: string; erro?: string }

const CAMINHO = { recibo: 'r', os: 'acompanhar', orcamento: 'o' } as const;

/**
 * "Gerar link novo" (recibo, acompanhamento da OS ou orçamento): troca o
 * código do link. O anterior para de abrir na hora (mandou para o número
 * errado, por exemplo). Quem pode: quem vende (recibo e orçamento) ou quem
 * abre OS.
 */
export async function gerarLinkNovoAcao(_a: EstadoLinkNovo, form: FormData): Promise<EstadoLinkNovo> {
  const tipo = String(form.get('tipo') ?? '');
  const id = String(form.get('id') ?? '');
  if (!ehTipoLinkCliente(tipo)) return { erro: 'Link desconhecido. Recarregue a página e tente de novo.' };
  const s = await exigirPermissao(tipo === 'os' ? 'os.criar' : 'venda.criar');
  if (form.get('confirmar') !== 'sim') return { erro: 'Confirme para gerar o link novo.' };
  try {
    const token = await comEmpresa(contexto(s), (tx) =>
      tipo === 'recibo' ? tokenDoRecibo(tx, id, true) : tipo === 'os' ? tokenDaOs(tx, id, true) : tokenDoOrcamento(tx, id, true));
    const h = await headers();
    const origem = origemDoApp(process.env, h.get('x-forwarded-host') ?? h.get('host'), h.get('x-forwarded-proto'));
    return { link: `${origem}/${CAMINHO[tipo]}/${token}` };
  } catch (e) {
    if (e instanceof ErroDominio) return { erro: e.message };
    if (e instanceof ErroBancoInesperado) { console.error(e.cause); return { erro: e.message }; }
    throw e;
  }
}
