import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { ErroDominio } from '@gestorcell/core';
import type { Convidador, SituacaoAuth } from '@/lib/equipe/dados.ts';
import { mensagemErroConvite } from '@/lib/equipe/regras.ts';

// Cliente de administração do Supabase Auth (chave secreta). Só no servidor
// e só para login: convidar, bloquear e ler a situação dos convites.
let cliente: SupabaseClient | undefined;

function admin(): SupabaseClient {
  if (cliente) return cliente;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SECRET_KEY;
  if (!url || !chave) {
    throw new ErroDominio('CONVITE_INDISPONIVEL', 'O convite por e-mail não está configurado neste ambiente. Avise o suporte.');
  }
  cliente = createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } });
  return cliente;
}

function falhou(error: { code?: string | undefined; message: string }): never {
  console.error('supabase auth admin:', error.code, error.message);
  throw new ErroDominio('CONVITE_FALHOU', mensagemErroConvite(error.code));
}

export const convidadorSupabase: Convidador = {
  async convidar(email, nome, voltarPara) {
    const { data, error } = await admin().auth.admin.inviteUserByEmail(email, { redirectTo: voltarPara, data: { nome } });
    if (error || !data.user) falhou(error ?? { message: 'convite sem usuário' });
    return { authId: data.user.id };
  },
  async reenviar(email, voltarPara) {
    // Convite ainda não aceito: manda de novo. Já aceito (o link é de uso
    // único e pode ter sido gasto): manda o link de criar senha.
    const { error } = await admin().auth.admin.inviteUserByEmail(email, { redirectTo: voltarPara });
    if (!error) return;
    if (error.code !== 'email_exists' && error.code !== 'user_already_exists') falhou(error);
    const r = await admin().auth.resetPasswordForEmail(email, { redirectTo: voltarPara });
    if (r.error) falhou(r.error);
  },
  async remover(authId) {
    await admin().auth.admin.deleteUser(authId);
  },
  async bloquear(authId, bloqueado) {
    // "none" desfaz o bloqueio; 876000h ≈ 100 anos
    const { error } = await admin().auth.admin.updateUserById(authId, { ban_duration: bloqueado ? '876000h' : 'none' });
    if (error) falhou(error);
  },
  async situacoes(authIds) {
    const mapa = new Map<string, SituacaoAuth>();
    await Promise.all(authIds.map(async (id) => {
      const { data } = await admin().auth.admin.getUserById(id);
      if (data.user) mapa.set(id, { confirmadoEm: data.user.email_confirmed_at ?? null, ultimoAcesso: data.user.last_sign_in_at ?? null });
    }));
    return mapa;
  },
};
