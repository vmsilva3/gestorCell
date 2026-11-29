'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { ErroDominio, hojeNoFuso, lerBaixa, lerReais, type Repeticao } from '@gestorcell/core';
import { contexto, exigirPermissao } from '@/lib/auth/sessao.ts';
import { comEmpresa, ErroBancoInesperado } from '@/lib/db/index.ts';
import { baixarConta, cancelarConta, criarContas, faltaDaConta } from './dados.ts';

export interface EstadoConta { ok?: string; erro?: string }

function mensagem(e: unknown): string {
  if (e instanceof ErroDominio) return e.message;
  if (e instanceof ErroBancoInesperado) { console.error(e.cause); return e.message; }
  throw e;
}
const txt = (f: FormData, k: string) => String(f.get(k) ?? '');

export async function criarContaAcao(_a: EstadoConta, f: FormData): Promise<EstadoConta> {
  const s = await exigirPermissao('financeiro.editar');
  const tipo = txt(f, 'tipo') === 'receber' ? 'receber' : 'pagar';
  try {
    const vezes = Number(txt(f, 'vezes') || '0');
    const rep = txt(f, 'repeticao');
    const repeticao: Repeticao = rep === 'parcelas' ? { tipo: 'parcelas', vezes } : rep === 'mensal' ? { tipo: 'mensal', vezes } : { tipo: 'unica' };
    const natureza = txt(f, 'natureza');
    if (!txt(f, 'valor').trim()) throw new ErroDominio('VALOR_INVALIDO', 'Informe o valor.');
    await comEmpresa(contexto(s), (tx) => criarContas(tx, {
      tipo, descricao: txt(f, 'descricao'),
      categoria: txt(f, 'categoria').replace(/\s+/g, ' ').trim().slice(0, 60) || null,
      natureza: natureza === 'fixa' || natureza === 'variavel' ? natureza : null,
      valor: lerReais(txt(f, 'valor')), vencimento: txt(f, 'vencimento'), repeticao,
      observacao: txt(f, 'observacao').trim().slice(0, 300) || null,
    }, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  } catch (e) {
    return { erro: mensagem(e) };
  }
  revalidatePath('/financeiro');
  redirect(`/financeiro?tipo=${tipo}&criada=1`);
}

export async function baixarContaAcao(_a: EstadoConta, f: FormData): Promise<EstadoConta> {
  const s = await exigirPermissao('financeiro.editar');
  try {
    const id = txt(f, 'id');
    const data = txt(f, 'data') || hojeNoFuso();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) throw new ErroDominio('BAIXA_DATA', 'Data da baixa inválida.');
    const quitado = await comEmpresa(contexto(s), async (tx) => {
      const valor = lerBaixa(txt(f, 'valor'), await faltaDaConta(tx, id));
      return baixarConta(tx, id, valor, data, txt(f, 'observacao').trim());
    });
    revalidatePath('/financeiro');
    return { ok: quitado ? 'Conta quitada.' : 'Baixa parcial registrada.' };
  } catch (e) {
    return { erro: mensagem(e) };
  }
}

export async function cancelarContaAcao(_a: EstadoConta, f: FormData): Promise<EstadoConta> {
  const s = await exigirPermissao('financeiro.editar');
  try {
    await comEmpresa(contexto(s), (tx) => cancelarConta(tx, txt(f, 'id')));
  } catch (e) {
    return { erro: mensagem(e) };
  }
  revalidatePath('/financeiro');
  return { ok: 'Conta cancelada.' };
}
