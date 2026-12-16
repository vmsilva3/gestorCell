import { expect, test } from '@playwright/test';
import { semRolagemLateral } from './apoio.ts';

// Quem não está logado e abre o endereço principal vê a página de venda;
// "Entrar" leva ao login e "Começar o teste grátis" ao Criar conta.
test('página de venda em "/" para quem não está logado', async ({ page }, info) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Cada aparelho pelo IMEI');
  await expect(page.getByRole('heading', { name: 'Teste 7 dias na sua loja' })).toBeVisible();
  await semRolagemLateral(page);

  // os prints do sistema carregam (caminho absoluto, a página abre em "/")
  const print = page.locator('.janela img').first();
  await print.scrollIntoViewIfNeeded();
  await expect.poll(() => print.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);

  // cartões das perdas e abas das telas funcionam
  await page.getByRole('tab', { name: 'Assistência' }).click();
  await expect(page.getByRole('tabpanel')).toContainText('Conserto no quadro');
  await page.getByRole('tab', { name: 'Financeiro' }).click();
  await expect(page.getByRole('tabpanel')).toContainText('Quanto entra e quanto sai');
  await page.getByRole('tab', { name: 'Crediário' }).click();
  await expect(page.getByRole('tabpanel')).toContainText('Quem deve e quanto falta');

  // seção de preço: R$ 59,90 de loja parceira, 7 dias grátis e o que está incluso (o link "Preço" do menu leva até ela)
  await expect(page.getByRole('heading', { name: 'Quanto custa' })).toBeAttached();
  await expect(page.getByRole('heading', { name: 'O que está incluso' })).toBeAttached();
  await expect(page.locator('#preco')).toContainText('R$ 59,90');
  await expect(page.locator('#preco')).toContainText('7 dias grátis');
  await expect(page.locator('main')).not.toContainText(/beta/i);

  await page.screenshot({ path: `telas/${info.project.name}/pagina-de-venda.png`, fullPage: true });

  await page.getByRole('banner').getByRole('link', { name: 'Entrar', exact: true }).click();
  await expect(page).toHaveURL(/\/entrar$/);

  await page.goto('/');
  await page.getByRole('main').getByRole('link', { name: 'Começar o teste grátis' }).first().click();
  await expect(page).toHaveURL(/\/criar-conta$/);
  await expect(page.getByRole('heading', { name: 'Criar conta da loja' })).toBeVisible();
});

test('rota interna sem login continua indo para Entrar', async ({ page }) => {
  await page.goto('/estoque');
  await expect(page).toHaveURL(/\/entrar\?volta=%2Festoque$/);
});
