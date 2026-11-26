import { expect, test } from '@playwright/test';

// O celular precisa ler o manifesto e os ícones SEM login para instalar o app.
test('app instalável: manifesto e ícones abrem sem login', async ({ request, page }) => {
  const m = await request.get('/manifest.webmanifest');
  expect(m.status()).toBe(200);
  const manifesto = (await m.json()) as { name: string; display: string; start_url: string; icons: { src: string; sizes: string; purpose: string }[] };
  expect(manifesto.name).toBe('GestorCell');
  expect(manifesto.display).toBe('standalone');
  expect(manifesto.icons.map((i) => i.purpose).sort()).toEqual(['any', 'any', 'maskable']);
  for (const i of manifesto.icons) {
    const r = await request.get(i.src);
    expect(r.status(), i.src).toBe(200);
    expect(r.headers()['content-type']).toContain('image/png');
  }
  await page.goto('/entrar');
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', /manifest\.webmanifest/);
  const apple = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
  expect(apple).toBeTruthy();
  expect((await request.get(apple ?? '')).status()).toBe(200);
});
