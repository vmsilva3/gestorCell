'use server';

import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { ErroDominio, mensagemOsPronta } from '@gestorcell/core';
import { contexto, exigirPermissao, exigirPermissaoConsulta } from '@/lib/auth/sessao.ts';
import { origemDoApp } from '@/lib/cadastro/regras.ts';
import { comEmpresa, ErroBancoInesperado } from '@/lib/db/index.ts';
import { lerOs, tokenDaOs } from '@/lib/os/dados.ts';
import { linkWhatsapp } from '@/lib/recibo/regras.ts';
import { dispensarPasso } from './dados.ts';
import { ehDispensavel } from './passos.ts';

function mensagem(e: unknown): string {
  if (e instanceof ErroDominio) return e.message;
  if (e instanceof ErroBancoInesperado) { console.error(e.cause); return e.message; }
  throw e;
}

export interface EstadoPasso { erro?: string }

/** "Trabalho sozinho", "Não uso maquininha"... e o Desfazer. Só quem configura a loja. */
export async function dispensarPassoAcao(_a: EstadoPasso, form: FormData): Promise<EstadoPasso> {
  const s = await exigirPermissao('config.loja');
  const chave = form.get('passo');
  if (!ehDispensavel(chave)) return { erro: 'Este passo não pode ser dispensado.' };
  try {
    await comEmpresa(contexto(s), (tx) => dispensarPasso(tx, chave, form.get('dispensar') === 'sim', { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  } catch (e) {
    return { erro: mensagem(e) };
  }
  revalidatePath('/');
  revalidatePath('/configuracoes');
  return {};
}

/** Mensagem pronta do WhatsApp: "seu aparelho está pronto", com o link de acompanhamento. */
export async function avisarOsProntaAcao(id: string): Promise<{ whatsapp?: string; erro?: string }> {
  const s = await exigirPermissaoConsulta('os.ver');
  try {
    const h = await headers();
    const origem = origemDoApp(process.env, h.get('x-forwarded-host') ?? h.get('host'), h.get('x-forwarded-proto'));
    const r = await comEmpresa(contexto(s), async (tx) => {
      const os = await lerOs(tx, String(id));
      if (!os || os.status !== 'pronto') throw new ErroDominio('OS_NAO_PRONTA', 'Esta OS não está mais pronta. Atualize a tela.');
      return { os, token: await tokenDaOs(tx, os.id) };
    });
    const texto = mensagemOsPronta({ cliente: r.os.cliente.nome, loja: s.empresaNome, aparelho: r.os.aparelho, numero: r.os.numero, link: `${origem}/acompanhar/${r.token}` });
    return { whatsapp: linkWhatsapp(r.os.cliente.whatsapp, texto) };
  } catch (e) {
    return { erro: mensagem(e) };
  }
}
