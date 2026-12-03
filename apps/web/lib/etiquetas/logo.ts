// Link assinado da logo da loja (bucket privado), só no servidor.
import 'server-only';
import { armazemSupabase } from '../fotos/armazem.ts';

export async function linkDaLogo(caminho: string | null): Promise<string | null> {
  if (!caminho) return null;
  try {
    // vale 1 hora: o bastante para montar e imprimir as etiquetas
    return (await armazemSupabase.links([caminho], 3600)).get(caminho) ?? null;
  } catch (e) {
    console.error('logo da etiqueta:', e);
    return null;
  }
}
