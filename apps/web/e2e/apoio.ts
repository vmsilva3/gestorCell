import { expect, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { digitoLuhn } from '@gestorcell/core';

/** Caixa de e-mail falsa do Supabase local (Mailpit). */
const MAILPIT = process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324';

export function emailUnico(prefixo: string): string {
  return `${prefixo}-${randomUUID().slice(0, 8)}@exemplo.com.br`;
}

/** Espera o e-mail chegar para o endereço e devolve o primeiro link do Supabase. */
export async function linkDoEmail(para: string, contem = '/auth/v1/verify'): Promise<string> {
  for (let tentativa = 0; tentativa < 30; tentativa++) {
    const r = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${para}"`)}`);
    if (r.ok) {
      const lista = (await r.json()) as { messages?: { ID: string }[] };
      const id = lista.messages?.[0]?.ID;
      if (id) {
        const m = (await (await fetch(`${MAILPIT}/api/v1/message/${id}`)).json()) as { HTML?: string; Text?: string };
        const corpo = `${m.HTML ?? ''}\n${m.Text ?? ''}`.replace(/&amp;/g, '&');
        const link = corpo.match(/https?:\/\/[^\s"'<>]+/g)?.find((u) => u.includes(contem));
        if (link) return link;
      }
    }
    await new Promise((ok) => setTimeout(ok, 1000));
  }
  throw new Error(`nenhum e-mail com link para ${para}`);
}

/** Nenhuma tela pode ter rolagem para o lado (responsividade). */
export async function semRolagemLateral(page: Page): Promise<void> {
  const larguras = await page.evaluate(() => ({ conteudo: document.documentElement.scrollWidth, tela: window.innerWidth }));
  expect(larguras.conteudo, `rolagem lateral em ${page.url()}`).toBeLessThanOrEqual(larguras.tela);
}

export function catorzeDigitosAleatorios(): string {
  return `35${String(Math.floor(Math.random() * 1e12)).padStart(12, '0')}`;
}

/** IMEI válido (dígito de Luhn do core) e aleatório. */
export function imeiAleatorio(): string {
  const catorze = catorzeDigitosAleatorios();
  return catorze + digitoLuhn(catorze);
}

/** Espera a página terminar de carregar (formulários já interativos). */
export async function pronta(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle');
}
