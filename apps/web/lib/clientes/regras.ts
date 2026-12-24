// Cadastro do cliente: conferência do que foi digitado (ou veio da planilha). Puro.
import { cnpjValido, ErroDominio, lerAniversario, lerCpf, lerWhatsapp } from '@gestorcell/core';

export interface DadosCliente {
  nome: string; tipoPessoa: 'PF' | 'PJ'; documento: string | null; whatsapp: string | null; email: string | null;
  aniversario: string | null; endereco: string | null; origem: string | null; observacao: string | null;
}

/** Só o cadastro, para o formulário (que vai ao navegador): sem gasto, dívida nem histórico. */
export function soCadastro(c: DadosCliente): DadosCliente {
  return {
    nome: c.nome, tipoPessoa: c.tipoPessoa, documento: c.documento, whatsapp: c.whatsapp, email: c.email,
    aniversario: c.aniversario, endereco: c.endereco, origem: c.origem, observacao: c.observacao,
  };
}

/** Confere e normaliza o que veio do formulário. Nome e WhatsApp obrigatórios. */
export function lerDadosCliente(f: Record<string, string>, hoje: string, exigirWhatsapp = true): DadosCliente {
  const nome = (f.nome ?? '').replace(/\s+/g, ' ').trim();
  if (nome.length < 2 || nome.length > 160) throw new ErroDominio('NOME_INVALIDO', 'Informe o nome do cliente.');
  const zap = (f.whatsapp ?? '').trim();
  if (!zap && exigirWhatsapp) throw new ErroDominio('WHATSAPP_OBRIGATORIO', 'Informe o WhatsApp do cliente.');
  const tipoPessoa = f.tipoPessoa === 'PJ' ? 'PJ' : 'PF';
  const docTexto = (f.documento ?? '').trim();
  let documento: string | null = null;
  if (docTexto) {
    if (tipoPessoa === 'PF') documento = lerCpf(docTexto);
    else {
      const d = docTexto.replace(/[.\-/\s]/g, '').toUpperCase();
      if (!cnpjValido(d)) throw new ErroDominio('CNPJ_INVALIDO', 'CNPJ inválido. Confira os números e letras.');
      documento = d;
    }
  }
  const email = (f.email ?? '').trim().toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ErroDominio('EMAIL_INVALIDO', 'E-mail inválido.');
  const limpo = (v: string | undefined, max: number) => (v ?? '').replace(/\s+/g, ' ').trim().slice(0, max) || null;
  return {
    nome, tipoPessoa, documento, whatsapp: zap ? lerWhatsapp(zap) : null, email: email || null,
    aniversario: lerAniversario(f.aniversario ?? '', hoje), endereco: limpo(f.endereco, 200), origem: limpo(f.origem, 60), observacao: limpo(f.observacao, 500),
  };
}


/** Cor do selo da origem, como no protótipo: indicação e redes em azul, anúncio pago em amarelo. */
export function tomOrigem(origem: string | null): 'azul' | 'leve' | '' {
  if (!origem) return '';
  if (/indica|instagram|facebook|tiktok/i.test(origem)) return 'azul';
  if (/tr[aá]fego|an[uú]ncio|pago/i.test(origem)) return 'leve';
  return '';
}

/** Coluna "Crediário" da lista: o que está atrasado ou quantas parcelas já pagou; sem crediário aberto, nada. */
export function situacaoCrediarioCliente(c: { atrasado: number; pagas: number; parcelas: number; abertas: number }, formatar: (centavos: number) => string): { texto: string; atraso: boolean } | null {
  if (c.atrasado > 0) return { texto: `${formatar(c.atrasado)} em atraso`, atraso: true };
  if (c.abertas > 0) return { texto: `${c.pagas} de ${c.parcelas} pagas`, atraso: false };
  return null;
}

/** Link de avaliação no Google da loja: só https, sem espaço, até 300 caracteres. Vazio = sem link. */
export function lerLinkAvaliacao(texto: string): string | null {
  const t = texto.trim();
  if (!t) return null;
  let url: URL;
  try { url = new URL(t); } catch { throw new ErroDominio('LINK_AVALIACAO_INVALIDO', 'Cole o link completo da avaliação, começando com https://'); }
  if (url.protocol !== 'https:' || /\s/.test(t) || t.length > 300) throw new ErroDominio('LINK_AVALIACAO_INVALIDO', 'Cole o link completo da avaliação, começando com https://');
  return t;
}

/** A busca de cliente só começa com 2 letras do nome ou 4 dígitos do WhatsApp. */
export function buscaDeClienteValida(texto: string): boolean {
  const t = texto.trim();
  return t.length >= 2 && (/\p{L}/u.test(t) || t.replace(/\D/g, '').length >= 4);
}

/**
 * Como achar quem indicou pelo que foi digitado: WhatsApp (8 dígitos ou mais)
 * ou o nome do cliente. Vazio = sem indicação.
 */
export function lerIndicadoPor(texto: string): { whatsapp: string } | { nome: string } | null {
  const t = texto.replace(/\s+/g, ' ').trim().slice(0, 160);
  if (!t) return null;
  const digitos = t.replace(/\D/g, '');
  if (digitos.length >= 8 && digitos.length >= t.replace(/[\s()+.-]/g, '').length) return { whatsapp: digitos.replace(/^55(?=\d{10,11}$)/, '') };
  return { nome: t };
}
