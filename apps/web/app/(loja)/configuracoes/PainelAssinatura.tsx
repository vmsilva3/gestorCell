'use client';

import { useActionState } from 'react';
import { assinarAcao, gerenciarPagamentoAcao, type EstadoAssinaturaAcao } from '@/lib/cobranca/acoes.ts';
import type { BotaoAssinatura } from '@/lib/cobranca/tela.ts';

const BOTOES: Record<BotaoAssinatura, { rotulo: string; principal: boolean; ajuda: string }> = {
  assinar: { rotulo: 'Assinar com cartão', principal: true, ajuda: 'Você vai para a página de pagamento da Stripe e volta para cá.' },
  assinar_de_novo: { rotulo: 'Assinar de novo', principal: true, ajuda: 'Você vai para a página de pagamento da Stripe e volta para cá.' },
  gerenciar: { rotulo: 'Gerenciar pagamento', principal: false, ajuda: 'Troque o cartão, veja e baixe as faturas ou cancele.' },
  atualizar_cartao: { rotulo: 'Atualizar cartão', principal: true, ajuda: 'Troque o cartão, veja e baixe as faturas ou cancele.' },
};

/** O botão da tela Assinatura: os de assinar abrem a página de pagamento; os outros, o portal da Stripe. */
export function BotaoDaAssinatura({ botao }: { botao: BotaoAssinatura }) {
  const assinar = botao === 'assinar' || botao === 'assinar_de_novo';
  const [estado, acao, enviando] = useActionState<EstadoAssinaturaAcao, FormData>(assinar ? assinarAcao : gerenciarPagamentoAcao, {});
  const b = BOTOES[botao];
  return (
    <form action={acao} className="acoes-assinatura">
      <button type="submit" className={b.principal ? 'botao-principal' : 'botao-neutro'} disabled={enviando}>
        {enviando ? 'Abrindo…' : b.rotulo}
      </button>
      <p className="ajuda">{b.ajuda}</p>
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
    </form>
  );
}
