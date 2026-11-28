import 'server-only';
import { ErroDominio } from '@gestorcell/core';
import { cifrar, decifrar, derivarChave } from './cifra.ts';

// Senha ou desenho de desbloqueio do aparelho da OS. A chave sai da chave
// secreta do servidor: só o servidor decifra, nunca o banco nem o navegador.

function chave(): Buffer {
  const base = process.env.SUPABASE_SECRET_KEY;
  if (!base) throw new ErroDominio('SENHA_INDISPONIVEL', 'Guardar senha do aparelho não está configurado neste ambiente. Avise o suporte.');
  return derivarChave(base);
}

export const cifrarSenha = (texto: string) => cifrar(texto, chave());
export const decifrarSenha = (guardado: string) => decifrar(guardado, chave());
