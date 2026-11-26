import { expect, test } from '@playwright/test';

test('página pede para o navegador não traduzir (tradução quebra o React)', async ({ page }) => {
  await page.goto('/entrar');
  await expect(page.locator('html')).toHaveAttribute('translate', 'no');
  await expect(page.locator('meta[name="google"]')).toHaveAttribute('content', 'notranslate');
});

test('registro de erro do navegador aceita o envio sem login', async ({ request }) => {
  const r = await request.post('/api/erro-cliente', {
    data: { mensagem: 'Error: teste do ponta a ponta', rota: '/entrar?x=1', idioma: 'pt-BR' },
  });
  expect(r.status()).toBe(204);
  const ruim = await request.post('/api/erro-cliente', { data: { rota: '/' } });
  expect(ruim.status()).toBe(400);
});
