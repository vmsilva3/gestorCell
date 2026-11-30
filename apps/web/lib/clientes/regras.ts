// Cadastro do cliente: conferência do que foi digitado (ou veio da planilha). Puro.
import { cnpjValido, ErroDominio, lerAniversario, lerCpf, lerWhatsapp } from '@gestorcell/core';

export interface DadosCliente {
  nome: string; tipoPessoa: 'PF' | 'PJ'; documento: string | null; whatsapp: string | null; email: string | null;
  aniversario: string | null; endereco: string | null; origem: string | null; observacao: string | null;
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

