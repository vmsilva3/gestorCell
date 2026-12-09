import { expect, type Browser, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { digitoLuhn } from '@gestorcell/core';

/** Caixa de e-mail falsa do Supabase local (Mailpit). */
const MAILPIT = process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324';

export function emailUnico(prefixo: string): string {
  return `${prefixo}-${randomUUID().slice(0, 8)}@exemplo.com.br`;
}

/** Espera o e-mail chegar para o endereço e devolve o link da tela "Aceitar" (B5). */
export async function linkDoEmail(para: string, contem = '/auth/aceitar'): Promise<string> {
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

/** Abre o link do e-mail e toca em "Aceitar" (o link sozinho não gasta o token). */
export async function aceitarLink(page: Page, link: string, botao: string | RegExp): Promise<void> {
  await page.goto(link);
  await pronta(page);
  await page.getByRole('button', { name: botao }).click();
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

/**
 * Quem administra o GestorCell no CI (o job e2e põe este e-mail em
 * administrador_plataforma). A conta é criada no primeiro uso e reaproveitada
 * nas outras larguras, que rodam no mesmo banco.
 */
export const EMAIL_PLATAFORMA = 'plataforma-e2e@exemplo.com.br';
const SENHA_PLATAFORMA = 'senha-da-plataforma-e2e-123';

async function entrarNaPlataforma(p: Page): Promise<void> {
  await p.goto('/entrar');
  await pronta(p);
  await p.getByLabel('E-mail').fill(EMAIL_PLATAFORMA);
  await p.getByLabel('Senha', { exact: true }).fill(SENHA_PLATAFORMA);
  await p.getByRole('button', { name: 'Entrar' }).click();
  const naoExiste = p.getByText('E-mail ou senha não conferem. Confira e tente de novo.');
  // a loja da própria plataforma nunca é aprovada: entrando, cai na tela de espera
  await expect(naoExiste.or(p.getByRole('heading', { name: 'Recebemos seu cadastro' }))).toBeVisible();
  if (!(await naoExiste.isVisible())) return;
  await p.goto('/criar-conta');
  await pronta(p);
  await p.getByLabel('Nome da loja').fill('Plataforma E2E');
  await p.getByLabel('Seu nome').fill('Plataforma');
  await p.getByLabel('E-mail').fill(EMAIL_PLATAFORMA);
  await p.getByLabel('Senha', { exact: true }).fill(SENHA_PLATAFORMA);
  await p.getByRole('checkbox', { name: /Li e aceito/ }).check();
  await p.getByRole('button', { name: 'Criar conta da loja' }).click();
  await expect(p.getByRole('heading', { name: 'Confirme seu e-mail' })).toBeVisible();
  await aceitarLink(p, await linkDoEmail(EMAIL_PLATAFORMA), 'Confirmar e-mail');
  await pronta(p);
  await p.getByRole('button', { name: 'Criar minha loja' }).click();
  await expect(p.getByRole('heading', { name: 'Recebemos seu cadastro' })).toBeVisible();
}

/** Quem administra o GestorCell aprova a loja do dono `email` (B7). */
export async function aprovarLoja(browser: Browser, email: string, viewport: { width: number; height: number } | null): Promise<Page> {
  const contexto = await browser.newContext({ baseURL: 'http://localhost:3000', locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', viewport });
  const p = await contexto.newPage();
  await entrarNaPlataforma(p);
  await p.goto('/aprovar-lojas');
  await expect(p.getByRole('heading', { level: 1, name: 'Aprovar lojas' })).toBeVisible();
  const loja = p.getByRole('listitem').filter({ hasText: email });
  await expect(loja).toHaveCount(1);
  await loja.getByRole('button', { name: 'Aprovar' }).click();
  await expect(p.getByText('Loja aprovada. No próximo acesso, o sistema abre para ela.')).toBeVisible();
  await expect(p.getByRole('listitem').filter({ hasText: email })).toHaveCount(0);
  return p;
}
