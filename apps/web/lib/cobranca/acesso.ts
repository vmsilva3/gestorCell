import 'server-only';
import { cache } from 'react';
import { acessoDaLoja, hojeNoFuso, type AcessoAssinatura } from '@gestorcell/core';
import { comEmpresa, type ContextoBanco } from '@/lib/db/index.ts';
import { lerAssinatura } from './dados.ts';

// O acesso da loja pela assinatura (C5): tudo, ou só ver e exportar. Uma
// leitura por requisição (cache do React), usada pela casca (o aviso) e por
// exigirPermissao (a trava das ações que gravam).

const lerAcesso = cache(async (empresaId: string, usuarioId: string): Promise<AcessoAssinatura> => {
  const a = await comEmpresa({ empresaId, usuarioId }, lerAssinatura);
  return acessoDaLoja({ situacao: a.situacao, testeAte: a.testeAte, atrasadaDesde: a.atrasadaDesde, assinou: a.stripeAssinatura !== null }, hojeNoFuso());
});

/** O acesso da loja da sessão hoje, com o aviso que a casca mostra. */
export function acessoAtual(ctx: ContextoBanco): Promise<AcessoAssinatura> {
  return lerAcesso(ctx.empresaId, ctx.usuarioId);
}
