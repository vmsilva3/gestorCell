import type { TransactionSql } from 'postgres';
import { ErroDominio } from '@gestorcell/core';
import type { Cliente } from './conexao.ts';
import { traduzirErroBanco } from './erros.ts';

/** Quem está agindo. Vem sempre da sessão conferida no servidor, nunca do navegador. */
export interface ContextoBanco {
  empresaId: string;
  usuarioId: string;
}

export type Transacao = TransactionSql;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function exigirUuid(valor: string, campo: string): string {
  if (!UUID.test(valor)) {
    throw new ErroDominio('CONTEXTO_INVALIDO', `O ${campo} da sessão é inválido. Entre de novo.`);
  }
  return valor;
}

export function criarAcesso(sql: Cliente) {
  /**
   * Única porta de entrada para os dados de uma empresa. Abre uma transação,
   * define empresa e usuário só para ela (`set_config(..., true)`: seguro com
   * pool, some no fim da transação) e roda `fn`. Erro dentro de `fn` desfaz
   * tudo. Erros do banco com código (`IMEI_DUPLICADO: ...`) viram ErroDominio.
   */
  async function comEmpresa<T>(contexto: ContextoBanco, fn: (tx: Transacao) => Promise<T>): Promise<T> {
    const empresaId = exigirUuid(contexto.empresaId, 'empresa');
    const usuarioId = exigirUuid(contexto.usuarioId, 'usuário');
    try {
      const resultado = await sql.begin(async (tx) => {
        await tx`select set_config('app.empresa_id', ${empresaId}, true), set_config('app.usuario_id', ${usuarioId}, true)`;
        return fn(tx);
      });
      return resultado as T;
    } catch (e) {
      throw traduzirErroBanco(e);
    }
  }

  return { comEmpresa };
}

export type Acesso = ReturnType<typeof criarAcesso>;
