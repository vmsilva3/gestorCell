import { defineConfig, devices } from '@playwright/test';

// Testes de ponta a ponta contra o app de produção (next start) ligado a um
// Supabase LOCAL (CI). Cada fluxo roda em três larguras: celular, tablet e
// computador, e confere que nenhuma tela tem rolagem para o lado.
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  // o fluxo da loja inteira já levava 2 minutos por largura
  // A "loja do zero" no celular leva de 3,2 a 4 min no CI, conforme a máquina: folga para não reprovar só pelo relógio.
  timeout: 360_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL: 'http://localhost:3000',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'celular', use: { ...devices['Pixel 7'], viewport: { width: 375, height: 812 } } },
    { name: 'tablet', use: { ...devices['Desktop Chrome'], viewport: { width: 768, height: 1024 } } },
    { name: 'computador', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    command: 'pnpm start -p 3000',
    url: 'http://localhost:3000/api/saude',
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
