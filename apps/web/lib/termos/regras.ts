// Termos de uso e política de privacidade: versão em vigor e o aceite.
// Funções puras: o servidor confere antes de gravar e o banco confere de novo.
import type { Permissao } from '@gestorcell/core';

/**
 * Versão em vigor dos Termos de uso e da Política de privacidade (data da
 * publicação). Mudou o texto de um dos dois? Troque a versão: quem aceitou a
 * anterior precisa aceitar de novo (o banco guarda cada aceite com a versão).
 */
export const VERSAO_TERMOS = '2026-12-09';

/** Os dois documentos aceitos juntos no cadastro. */
export const DOCUMENTOS_ACEITOS = ['termos', 'privacidade'] as const;
export type DocumentoAceito = (typeof DOCUMENTOS_ACEITOS)[number];

/** Aceite guardado no login (user_metadata) entre o cadastro e a criação da loja. */
export interface AceiteGuardado {
  versao: string;
  /** ISO 8601, hora do servidor quando a pessoa marcou e enviou. */
  aceito_em: string;
}

export const MENSAGEM_ACEITE_OBRIGATORIO =
  'Para criar a conta, leia e aceite os Termos de uso e a Política de privacidade.';

/** A caixa "Li e aceito" vem do formulário como "sim" quando marcada. */
export function aceitouNoFormulario(valor: unknown): boolean {
  return valor === 'sim';
}

/** Aceite que vai para o login no cadastro, com a hora do servidor. */
export function novoAceite(agora: Date): AceiteGuardado {
  return { versao: VERSAO_TERMOS, aceito_em: agora.toISOString() };
}

/**
 * Lê o aceite guardado no login. Só vale o da versão em vigor e com data
 * válida que não esteja no futuro; qualquer outra coisa pede o aceite de novo.
 */
export function lerAceiteGuardado(metadados: unknown, agora: Date): AceiteGuardado | null {
  const m = (metadados && typeof metadados === 'object' ? metadados : {}) as Record<string, unknown>;
  const t = m.termos;
  if (!t || typeof t !== 'object') return null;
  const { versao, aceito_em } = t as Record<string, unknown>;
  if (versao !== VERSAO_TERMOS || typeof aceito_em !== 'string') return null;
  const quando = new Date(aceito_em);
  if (Number.isNaN(quando.getTime()) || quando.getTime() > agora.getTime() + 5 * 60_000) return null;
  return { versao, aceito_em: quando.toISOString() };
}

/** Primeiro IP do cabeçalho x-forwarded-for (posto pela Vercel), para registro do aceite. */
export function ipDaRequisicao(encaminhado: string | null, real: string | null): string | null {
  const ip = (encaminhado?.split(',')[0] ?? real ?? '').trim();
  return /^[0-9a-fA-F.:]{3,64}$/.test(ip) ? ip : null;
}

/** Navegador do aceite, cortado no tamanho que o banco aceita. */
export function navegadorDaRequisicao(agente: string | null): string | null {
  const a = agente?.trim();
  return a ? a.slice(0, 300) : null;
}

const DATA_ACEITE = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' });

/** Data do aceite no horário de Brasília, como "03/12/2026". */
export function dataDoAceite(iso: string): string {
  return DATA_ACEITE.format(new Date(iso));
}

/** Versão (AAAA-MM-DD) por extenso curto, como "04/12/2026", para o topo dos documentos. */
export function versaoPorExtenso(versao: string = VERSAO_TERMOS): string {
  const [a, m, d] = versao.split('-');
  return `${d}/${m}/${a}`;
}

/**
 * Quem aceita os termos pela loja no próximo acesso: quem cuida da assinatura
 * (por padrão, só o Dono). O resto da equipe usa normalmente (decisão do dono
 * do produto, B2).
 */
export const PERMISSAO_ACEITE_LOJA: Permissao = 'config.assinatura';

export function aceitaPelaLoja(permissoes: readonly string[]): boolean {
  return permissoes.includes(PERMISSAO_ACEITE_LOJA);
}

/** Falta aceite enquanto a loja não tiver os dois documentos da versão em vigor. */
export function faltaAceite(documentosAceitos: readonly string[]): boolean {
  return DOCUMENTOS_ACEITOS.some((d) => !documentosAceitos.includes(d));
}

export const MENSAGEM_ACEITE_ACESSO =
  'Para continuar, leia e aceite os Termos de uso e a Política de privacidade.';
