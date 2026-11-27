import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { ErroDominio } from '@gestorcell/core';
import type { Armazem } from './dados.ts';
import { BUCKET_FOTOS } from './regras.ts';

// Supabase Storage com a chave secreta, só no servidor. O bucket é privado:
// a foto aparece por link assinado que vence em pouco tempo.
let cliente: SupabaseClient | undefined;

function storage() {
  if (!cliente) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const chave = process.env.SUPABASE_SECRET_KEY;
    if (!url || !chave) throw new ErroDominio('FOTOS_INDISPONIVEIS', 'As fotos não estão configuradas neste ambiente. Avise o suporte.');
    cliente = createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return cliente.storage.from(BUCKET_FOTOS);
}

export const armazemSupabase: Armazem = {
  async enviar(caminho, bytes, tipo) {
    const { error } = await storage().upload(caminho, bytes, { contentType: tipo, upsert: false, cacheControl: '3600' });
    if (error) {
      console.error('storage upload:', error.message);
      throw new ErroDominio('FOTO_NAO_ENVIADA', 'Não foi possível guardar a foto agora. Tente de novo em instantes.');
    }
  },
  async apagar(caminhos) {
    if (caminhos.length === 0) return;
    const { error } = await storage().remove(caminhos);
    // a foto já saiu da ficha; o arquivo que sobrar não aparece para ninguém
    if (error) console.error('storage remove:', error.message, caminhos);
  },
  async links(caminhos, segundos) {
    if (caminhos.length === 0) return new Map();
    const { data, error } = await storage().createSignedUrls(caminhos, segundos);
    if (error || !data) {
      console.error('storage signed urls:', error?.message);
      return new Map();
    }
    return new Map(data.filter((d) => d.signedUrl && d.path).map((d) => [d.path!, d.signedUrl]));
  },
};
