// Perfis de acesso: criar e mudar permissões. Puras.
// Sem escalar privilégio: ninguém dá a um perfil permissão que não tem, nem
// mexe num perfil com permissão que não tem, nem muda o perfil que usa (senão
// poderia tirar o próprio acesso de gerenciar a equipe).
import { PERMISSOES, type Permissao } from '@gestorcell/core';
import { podeAtribuirPerfil } from '../equipe/regras.ts';

export interface DadosPerfil { nome: string; permissoes: Permissao[] }

export function validarPerfil(e: { nome: unknown; permissoes: readonly unknown[] }): {
  dados: DadosPerfil;
  erros: Partial<Record<keyof DadosPerfil, string>>;
} {
  const nome = typeof e.nome === 'string' ? e.nome.replace(/\s+/g, ' ').trim() : '';
  const marcadas = new Set(e.permissoes.filter((p): p is string => typeof p === 'string'));
  // na ordem da lista de permissões, sem repetir
  const permissoes = (Object.keys(PERMISSOES) as Permissao[]).filter((p) => marcadas.has(p));
  const erros: Partial<Record<keyof DadosPerfil, string>> = {};
  if (!nome) erros.nome = 'Dê um nome ao perfil, como "Caixa" ou "Gerente da tarde".';
  else if (nome.length > 60) erros.nome = 'Use no máximo 60 caracteres.';
  if (marcadas.size !== permissoes.length) erros.permissoes = 'Permissão desconhecida. Recarregue a página e tente de novo.';
  else if (permissoes.length === 0) erros.permissoes = 'Marque pelo menos uma permissão.';
  return { dados: { nome, permissoes }, erros };
}

export interface EuNoPerfil { permissoes: readonly string[]; perfilId: string }

/** Motivo para não poder mudar este perfil, ou null se pode. */
export function motivoParaNaoEditarPerfil(eu: EuNoPerfil, perfil: { id: string; permissoes: readonly string[] }): string | null {
  if (eu.perfilId === perfil.id) return 'Este é o seu perfil: só outra pessoa com permissão pode mudá-lo.';
  if (!podeAtribuirPerfil(eu.permissoes, perfil.permissoes)) return 'Este perfil tem permissões que você não tem; só quem tem todas elas pode mudá-lo.';
  return null;
}

/** Permissões novas que eu não tenho (não posso dá-las). */
export function permissoesAcimaDe(minhas: readonly string[], novas: readonly string[]): string[] {
  return novas.filter((p) => !minhas.includes(p));
}
