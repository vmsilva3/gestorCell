import { registrarErroCliente } from '@/lib/db/index.ts';
import { lerRegistroErro } from '@/lib/erros/registro.ts';

// Recebe o erro que aconteceu no navegador (tela "Algo deu errado") e grava
// para o suporte. Público, porque erros acontecem também antes do login.
export async function POST(req: Request) {
  const tamanho = Number(req.headers.get('content-length') ?? '0');
  if (tamanho > 16_000) return new Response(null, { status: 413 });
  let corpo: unknown;
  try {
    corpo = JSON.parse(await req.text());
  } catch {
    return new Response(null, { status: 400 });
  }
  const r = lerRegistroErro(corpo, req.headers.get('user-agent'));
  if (!r) return new Response(null, { status: 400 });
  try {
    await registrarErroCliente(r);
  } catch (e) {
    console.error('não deu para gravar o erro do navegador:', e);
  }
  // também no log da Vercel
  console.error('erro no navegador:', r.rota, r.mensagem, r.digest ?? '', r.idioma ?? '', r.navegador ?? '');
  return new Response(null, { status: 204 });
}
