'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { contexto, exigirPermissao } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { registrarAceiteAcesso } from './dados.ts';
import {
  aceitouNoFormulario, ipDaRequisicao, MENSAGEM_ACEITE_ACESSO, navegadorDaRequisicao, PERMISSAO_ACEITE_LOJA,
} from './regras.ts';

export interface EstadoAceitar {
  erro?: string;
}

/**
 * Aceite no próximo acesso (B2): quem cuida da conta da loja aceita a versão
 * em vigor pela loja. Usuário e empresa vêm da sessão; IP e navegador, desta
 * requisição.
 */
export async function aceitarTermos(_anterior: EstadoAceitar, form: FormData): Promise<EstadoAceitar> {
  const sessao = await exigirPermissao(PERMISSAO_ACEITE_LOJA);
  if (!aceitouNoFormulario(form.get('aceite'))) return { erro: MENSAGEM_ACEITE_ACESSO };
  const h = await headers();
  await comEmpresa(contexto(sessao), (tx) => registrarAceiteAcesso(tx, {
    empresaId: sessao.empresaId,
    aceitoEm: new Date().toISOString(),
    ip: ipDaRequisicao(h.get('x-forwarded-for'), h.get('x-real-ip')),
    navegador: navegadorDaRequisicao(h.get('user-agent')),
  }));
  redirect('/');
}
