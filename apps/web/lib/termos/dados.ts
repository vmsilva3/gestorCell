// Aceite dos termos no próximo acesso (B2), na transação do comEmpresa.
// O usuário é sempre o da sessão: o banco põe usuario_atual() e a regra da
// tabela não deixa gravar em nome de outro.
import type { Transacao } from '../db/acesso.ts';
import { DOCUMENTOS_ACEITOS, VERSAO_TERMOS } from './regras.ts';

/** Documentos que a loja já aceitou nesta versão (por qualquer pessoa da loja). */
export async function documentosAceitos(tx: Transacao, versao: string = VERSAO_TERMOS): Promise<string[]> {
  const linhas = await tx<{ documento: string }[]>`
    select distinct documento from aceite_termos where versao = ${versao} order by documento`;
  return linhas.map((l) => l.documento);
}

export interface AceiteAcesso {
  empresaId: string;
  /** ISO 8601, hora do servidor quando a pessoa enviou. */
  aceitoEm: string;
  ip: string | null;
  navegador: string | null;
}

/**
 * Grava o aceite dos dois documentos da versão em vigor, com origem
 * 'acesso'. Enviar duas vezes não duplica (um aceite por pessoa, documento
 * e versão) e não muda o primeiro registro.
 */
export async function registrarAceiteAcesso(tx: Transacao, a: AceiteAcesso): Promise<void> {
  await tx`insert into aceite_termos (empresa_id, documento, versao, origem, aceito_em, ip, navegador)
           select ${a.empresaId}, d, ${VERSAO_TERMOS}, 'acesso', ${a.aceitoEm}, ${a.ip}, ${a.navegador}
           from unnest(${tx.array([...DOCUMENTOS_ACEITOS])}::text[]) as d
           on conflict (empresa_id, usuario_id, documento, versao) do nothing`;
}
