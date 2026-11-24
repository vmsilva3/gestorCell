import { PostgresError } from 'postgres';
import { ErroDominio } from '@gestorcell/core';

/**
 * Mensagens para códigos que o banco levanta sem texto. O banco escreve
 * `CODIGO: mensagem`; quando só vem o código, usamos estas.
 */
const MENSAGENS_PADRAO: Record<string, string> = {
  SEM_EMPRESA: 'Sua sessão não tem empresa definida. Entre de novo.',
  PERFIS_OBRIGATORIOS: 'O cadastro precisa dos perfis de acesso. Tente de novo ou fale com o suporte.',
  PERFIL_DONO_OBRIGATORIO: 'O cadastro precisa de um perfil de dono. Tente de novo ou fale com o suporte.',
  STATUS_INICIAL_INVALIDO: 'Aparelho novo entra como disponível ou em revisão. Escolha um desses.',
};

/** Erro do banco que não é regra de negócio: o lojista vê só a mensagem genérica. */
export class ErroBancoInesperado extends Error {
  readonly codigo = 'ERRO_INESPERADO';

  constructor(causa: unknown) {
    super('Não foi possível concluir agora. Tente de novo em instantes; se continuar, fale com o suporte.', {
      cause: causa,
    });
    this.name = 'ErroBancoInesperado';
  }
}

const COM_CODIGO = /^([A-Z][A-Z0-9_]{2,})(?::\s*([\s\S]*))?$/;

/**
 * Converte erros do Postgres: `IMEI_DUPLICADO: ...` vira ErroDominio com o
 * código estável; qualquer outro vira ErroBancoInesperado (sem vazar SQL nem
 * detalhes para a tela). Erros que não vieram do banco passam como estão.
 */
export function traduzirErroBanco(e: unknown): unknown {
  if (!(e instanceof PostgresError)) return e;
  const m = COM_CODIGO.exec(e.message.trim());
  if (!m || !m[1]) return new ErroBancoInesperado(e);
  const codigo = m[1];
  const texto = m[2]?.trim();
  const mensagem = texto ? texto.charAt(0).toUpperCase() + texto.slice(1) : MENSAGENS_PADRAO[codigo];
  return new ErroDominio(codigo, mensagem ?? 'Não foi possível concluir a operação. Confira os dados e tente de novo.');
}
