// O que a tela Assinatura (Configurações > Assinatura, C4) mostra em cada
// situação da loja. Puro: a página só lê a assinatura e desenha isto. Textos
// aprovados pelo dono do produto na prévia de 16/12/2026.
import { acessoDaLoja, formatarReais, PRECO_FUNDADOR, type AvisoAssinatura, type SituacaoAssinatura } from '@gestorcell/core';

/** Preço mostrado na tela (o plano único, preço de loja parceira). */
export const PRECO = formatarReais(PRECO_FUNDADOR);

/** Qual botão aparece: os de assinar abrem a página de pagamento; os outros, o portal da Stripe. */
export type BotaoAssinatura = 'assinar' | 'assinar_de_novo' | 'gerenciar' | 'atualizar_cartao';

export interface TelaAssinatura {
  selo: { texto: string; tom: 'neutro' | 'ok' | 'atencao' | 'grave' };
  titulo: string;
  /** Faixa de destaque logo abaixo do título. */
  aviso: { texto: string; tom: 'atencao' | 'erro' } | null;
  texto: string | null;
  botao: BotaoAssinatura | null;
  /** Mostra o preço (não aparece para a cortesia). */
  preco: boolean;
}

export interface AssinaturaParaTela {
  situacao: SituacaoAssinatura;
  testeAte: string | null;
  atrasadaDesde: string | null;
  stripeAssinatura: string | null;
}

/** AAAA-MM-DD → dd/mm. */
export function diaMes(data: string): string {
  return `${data.slice(8, 10)}/${data.slice(5, 7)}`;
}

function somarDias(data: string, dias: number): string {
  const d = new Date(`${data}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

function diasEntre(de: string, ate: string): number {
  return Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000);
}

const SO_LEITURA = { texto: 'Só ver e exportar', tom: 'grave' } as const;

/** A tela Assinatura para a situação da loja hoje (AAAA-MM-DD, em São Paulo). */
export function telaAssinatura(a: AssinaturaParaTela, hoje: string): TelaAssinatura {
  switch (a.situacao) {
    case 'cortesia':
      return { selo: { texto: 'Cortesia', tom: 'ok' }, titulo: 'Sua loja não paga assinatura', aviso: null, texto: 'Esta loja foi liberada sem cobrança. Não precisa cadastrar cartão.', botao: null, preco: false };
    case 'ativa':
      return { selo: { texto: 'Em dia', tom: 'ok' }, titulo: 'Assinatura ativa', aviso: null, texto: 'A cobrança é feita todo mês no cartão cadastrado. O recibo chega no seu e-mail.', botao: 'gerenciar', preco: true };
    case 'em_teste': {
      const ate = a.testeAte;
      if (a.stripeAssinatura !== null) {
        return {
          selo: { texto: 'Teste grátis · cartão cadastrado', tom: 'ok' },
          titulo: 'Tudo certo para continuar',
          aviso: null,
          texto: ate
            ? `Seu teste vai até ${diaMes(ate)}. A primeira cobrança de ${PRECO} é feita no cartão quando o teste acabar, e depois todo mês.`
            : `A primeira cobrança de ${PRECO} é feita no cartão quando o teste acabar, e depois todo mês.`,
          botao: 'gerenciar',
          preco: true,
        };
      }
      const dias = ate ? diasEntre(hoje, ate) : null;
      if (ate && dias !== null && dias < 0) return testeAcabou();
      if (ate && dias !== null && dias <= 1) {
        // menos de 48 h: a Stripe não aceita adiar a cobrança para o fim do teste
        return {
          selo: { texto: 'Teste grátis', tom: 'atencao' },
          titulo: dias === 0 ? 'Seu teste acaba hoje' : 'Seu teste acaba amanhã',
          aviso: { texto: `O teste vai até ${diaMes(ate)}. Depois disso, sem assinatura, a loja fica só para ver e exportar. Nada é apagado.`, tom: 'atencao' },
          texto: 'Como falta menos de 2 dias, a primeira cobrança é feita na hora em que você assina.',
          botao: 'assinar',
          preco: true,
        };
      }
      return {
        selo: { texto: 'Teste grátis', tom: 'neutro' },
        titulo: dias === null ? 'Você está no teste grátis' : `Faltam ${dias} dias de teste`,
        aviso: null,
        texto: `${ate ? `Seu teste grátis vai até ${diaMes(ate)}. ` : ''}Para continuar usando depois disso, cadastre o cartão. A primeira cobrança só acontece quando o teste acabar.`,
        botao: 'assinar',
        preco: true,
      };
    }
    case 'sem_assinatura':
      return testeAcabou();
    case 'atrasada': {
      const acesso = acessoDaLoja({ situacao: 'atrasada', atrasadaDesde: a.atrasadaDesde }, hoje);
      if (acesso.aviso?.tipo === 'pagamento_atrasado') {
        // o último dia liberado é a véspera do dia em que trava
        const limite = somarDias(hoje, acesso.aviso.diasParaTravar - 1);
        return {
          selo: { texto: 'Pagamento pendente', tom: 'grave' },
          titulo: 'O pagamento não passou',
          aviso: { texto: `A cobrança de ${PRECO} foi recusada pelo cartão. Atualize o cartão até ${diaMes(limite)} para a loja não ficar só para ver e exportar.`, tom: 'erro' },
          texto: 'A Stripe vai tentar cobrar de novo nos próximos dias. Se você atualizar o cartão, a cobrança é refeita na hora.',
          botao: 'atualizar_cartao',
          preco: true,
        };
      }
      return {
        selo: SO_LEITURA,
        titulo: 'O pagamento não passou',
        aviso: { texto: 'Sua loja está só para ver e exportar porque a assinatura não foi paga. Nada foi apagado: atualize o cartão e tudo volta a funcionar.', tom: 'erro' },
        texto: null,
        botao: 'atualizar_cartao',
        preco: true,
      };
    }
    case 'cancelada':
      return {
        selo: SO_LEITURA,
        titulo: 'Assinatura cancelada',
        aviso: { texto: 'A assinatura foi cancelada e a loja está só para ver e exportar. Nada foi apagado: assine de novo e tudo volta na hora.', tom: 'erro' },
        texto: null,
        botao: 'assinar_de_novo',
        preco: true,
      };
  }
}

function testeAcabou(): TelaAssinatura {
  return {
    selo: SO_LEITURA,
    titulo: 'O teste grátis acabou',
    aviso: { texto: 'Sua loja está só para ver e exportar. Nada foi apagado: assine e tudo volta a funcionar na hora.', tom: 'erro' },
    texto: null,
    botao: 'assinar',
    preco: true,
  };
}

/** Recado de quem volta da página de pagamento da Stripe (?assinatura=...). */
export function recadoDaVolta(valor: unknown): { texto: string; tom: 'ok' | 'neutro' } | null {
  if (valor === 'ok') return { texto: 'Pronto! Recebemos seu cartão. Pode levar alguns segundos para a situação abaixo mudar.', tom: 'ok' };
  if (valor === 'cancelada') return { texto: 'Você saiu da página de pagamento sem assinar. Nada foi cobrado.', tom: 'neutro' };
  return null;
}

/** A faixa de aviso no topo das telas da loja (C5). */
export interface FaixaAssinatura {
  texto: string;
  tom: 'atencao' | 'erro';
  /** Só para quem pode cuidar da assinatura; os outros são orientados a avisar. */
  link: { rotulo: string } | null;
}

const AVISE = 'Avise quem cuida da conta da loja.';

/** A faixa para o aviso do acesso da loja; null quando não há o que avisar. */
export function faixaAssinatura(aviso: AvisoAssinatura | null, podeCuidar: boolean): FaixaAssinatura | null {
  if (!aviso) return null;
  const com = (texto: string, tom: 'atencao' | 'erro', rotulo: string): FaixaAssinatura =>
    podeCuidar ? { texto, tom, link: { rotulo } } : { texto: `${texto} ${AVISE}`, tom, link: null };
  switch (aviso.tipo) {
    case 'fim_do_teste': {
      if (aviso.assinou) return null;
      const quando = aviso.dias === 0 ? 'hoje' : aviso.dias === 1 ? 'amanhã' : `em ${aviso.dias} dias (${diaMes(aviso.ate)})`;
      return com(`Seu teste grátis acaba ${quando}. Assine para continuar usando sem parar.`, 'atencao', 'Assinar');
    }
    case 'pagamento_atrasado': {
      const prazo = aviso.diasParaTravar === 1 ? 'até hoje' : `em até ${aviso.diasParaTravar} dias`;
      return com(`O pagamento da assinatura não passou. Atualize o cartão ${prazo} para a loja não ficar só para ver e exportar.`, 'erro', 'Atualizar cartão');
    }
    case 'so_leitura': {
      const nada = 'Nada foi apagado.';
      if (aviso.motivo === 'teste_acabou') return com(`O teste grátis acabou: a loja está só para ver e exportar. ${nada}`, 'erro', 'Assinar');
      if (aviso.motivo === 'atraso') return com(`A assinatura não foi paga: a loja está só para ver e exportar. ${nada}`, 'erro', 'Atualizar cartão');
      return com(`A assinatura foi cancelada: a loja está só para ver e exportar. ${nada}`, 'erro', 'Assinar de novo');
    }
  }
}
