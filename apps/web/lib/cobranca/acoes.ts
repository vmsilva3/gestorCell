'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { ErroDominio } from '@gestorcell/core';
import { contexto, exigirPermissao, type Sessao } from '@/lib/auth/sessao.ts';
import { origemDoApp } from '@/lib/cadastro/regras.ts';
import { comEmpresa, ErroBancoInesperado } from '@/lib/db/index.ts';
import { ligarClienteStripe, lerAssinatura } from './dados.ts';
import { fimDoTesteParaCheckout } from './regras.ts';
import { abrirCheckout, abrirPortal, criarClienteStripe } from './stripe.ts';

// Botões da tela Assinatura (C4): assinar (página de pagamento da Stripe) e
// gerenciar pagamento (portal da Stripe). Só quem tem config.assinatura (o
// Dono, por padrão). Funcionam também com a loja só com consulta: é por aqui
// que ela volta a ficar em dia.

/** Para onde a Stripe devolve a pessoa. */
const TELA = '/configuracoes?aba=assinatura';

export interface EstadoAssinaturaAcao { erro?: string }

async function voltar(): Promise<string> {
  const h = await headers();
  return `${origemDoApp(process.env, h.get('x-forwarded-host') ?? h.get('host'), h.get('x-forwarded-proto'))}${TELA}`;
}

function tratar(e: unknown): EstadoAssinaturaAcao {
  if (e instanceof ErroDominio) return { erro: e.message };
  if (e instanceof ErroBancoInesperado) {
    console.error(e.cause);
    return { erro: e.message };
  }
  console.error('Falha ao falar com a Stripe', e);
  return { erro: 'Não deu para abrir a página de pagamento agora. Tente de novo em instantes; se continuar, fale com o suporte.' };
}

/** Cliente da Stripe da loja: o que já está ligado, ou cria e liga agora. */
async function clienteDaLoja(s: Sessao, ligado: string | null): Promise<string> {
  if (ligado) return ligado;
  const novo = await criarClienteStripe({ empresaId: s.empresaId, nome: s.empresaNome, email: s.email });
  await comEmpresa(contexto(s), (tx) => ligarClienteStripe(tx, novo));
  return novo;
}

export async function assinarAcao(_a: EstadoAssinaturaAcao, _f: FormData): Promise<EstadoAssinaturaAcao> {
  const s = await exigirPermissao('config.assinatura');
  let destino: string;
  try {
    const a = await comEmpresa(contexto(s), lerAssinatura);
    if (a.situacao === 'cortesia') return { erro: 'Esta loja não paga assinatura (cortesia).' };
    const cliente = await clienteDaLoja(s, a.stripeCliente);
    // já assinou: troca de cartão, faturas e cancelamento ficam no portal
    const assinou = a.stripeAssinatura !== null && (a.situacao === 'em_teste' || a.situacao === 'ativa' || a.situacao === 'atrasada');
    destino = assinou
      ? await abrirPortal({ cliente, voltar: await voltar() })
      : await abrirCheckout({
        cliente,
        empresaId: s.empresaId,
        fimDoTeste: a.situacao === 'em_teste' ? fimDoTesteParaCheckout(a.testeAte, new Date()) : null,
        voltar: await voltar(),
      });
  } catch (e) {
    return tratar(e);
  }
  redirect(destino);
}

export async function gerenciarPagamentoAcao(_a: EstadoAssinaturaAcao, _f: FormData): Promise<EstadoAssinaturaAcao> {
  const s = await exigirPermissao('config.assinatura');
  let destino: string;
  try {
    const a = await comEmpresa(contexto(s), lerAssinatura);
    if (!a.stripeCliente) return { erro: 'A loja ainda não assinou. Use "Assinar" para cadastrar o cartão.' };
    destino = await abrirPortal({ cliente: a.stripeCliente, voltar: await voltar() });
  } catch (e) {
    return tratar(e);
  }
  redirect(destino);
}
