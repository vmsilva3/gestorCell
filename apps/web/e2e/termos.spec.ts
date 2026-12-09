import { expect, test } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { perfisParaCadastro } from '@gestorcell/core';
import { criarCliente } from '../lib/db/conexao.ts';
import { aprovarLoja, emailUnico, pronta, semRolagemLateral } from './apoio.ts';

// Senha só deste teste, num Supabase local descartável do CI.
const SENHA = 'senha-do-teste-e2e-123';

/**
 * Loja como as criadas antes do B1: login confirmado e empresa criada pela
 * função do banco, sem nenhum aceite dos termos gravado.
 */
async function lojaSemAceite(email: string): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SECRET_KEY;
  const banco = process.env.DATABASE_URL;
  if (!url || !chave || !banco) throw new Error('faltam as variáveis do Supabase local (ver o job e2e do CI)');
  const admin = createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await admin.auth.admin.createUser({ email, password: SENHA, email_confirm: true });
  if (error || !data.user) throw error ?? new Error('login não criado');
  const sql = criarCliente(banco, { max: 1 });
  try {
    await sql`select criar_empresa('Loja Antiga E2E', 'Loja Antiga E2E', 'Dona Antiga', ${email}, ${data.user.id},
                                   ${sql.json(perfisParaCadastro())})`;
  } finally {
    await sql.end();
  }
}

test('conta sem aceite dos termos: o dono vê a tela, aceita e entra', async ({ browser, page }, info) => {
  const email = emailUnico(`antiga-${info.project.name}`);
  await lojaSemAceite(email);
  // loja antiga já estava liberada (B7): aprova antes de entrar
  await (await aprovarLoja(browser, email, page.viewportSize())).context().close();

  await test.step('entrar leva à tela de aceite', async () => {
    await page.goto('/entrar');
    await pronta(page);
    await page.getByLabel('E-mail').fill(email);
    await page.getByLabel('Senha', { exact: true }).fill(SENHA);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/aceitar-termos$/);
    await expect(page.getByRole('heading', { name: 'Aceite os termos para continuar' })).toBeVisible();
    await expect(page.getByText(/responsável pela conta da loja Loja Antiga E2E/)).toBeVisible();
    await pronta(page);
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/aceitar-termos.png`, fullPage: true });
  });

  await test.step('outra tela da loja também volta para o aceite', async () => {
    await page.goto('/estoque');
    await expect(page).toHaveURL(/\/aceitar-termos$/);
  });

  await test.step('sem marcar, o servidor não deixa passar', async () => {
    const aceite = page.getByRole('checkbox', { name: /Li e aceito os Termos de uso e a Política de privacidade/ });
    await expect(aceite).not.toBeChecked();
    await aceite.evaluate((c: HTMLInputElement) => { c.required = false; }); // testa a conferência do servidor
    await page.getByRole('button', { name: 'Aceitar e continuar' }).click();
    await expect(page.getByText('Para continuar, leia e aceite os Termos de uso e a Política de privacidade.')).toBeVisible();
    await expect(page).toHaveURL(/\/aceitar-termos$/);
  });

  await test.step('aceita e entra; não pede de novo', async () => {
    await page.getByRole('checkbox', { name: /Li e aceito/ }).check();
    await page.getByRole('button', { name: 'Aceitar e continuar' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    await page.goto('/estoque');
    await expect(page).toHaveURL(/\/estoque$/);
    await page.goto('/aceitar-termos');
    await expect(page).toHaveURL(/\/$/);
    await semRolagemLateral(page);
  });
});
