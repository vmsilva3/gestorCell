import { expect, test } from '@playwright/test';
import { emailUnico, pronta, semRolagemLateral } from './apoio.ts';

// Quem não está logado e abre o endereço principal vê a página de venda;
// "Entrar" leva ao login e "Começar teste grátis" ao Criar conta.
test('página de venda em "/" para quem não está logado', async ({ page }, info) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Controle cada aparelho pelo IMEI');
  await expect(page.getByRole('heading', { name: 'Teste 7 dias na sua loja' })).toBeVisible();
  await semRolagemLateral(page);

  // os prints do sistema carregam (caminho absoluto, a página abre em "/")
  const print = page.locator('.janela img').first();
  await print.scrollIntoViewIfNeeded();
  await expect.poll(() => print.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);

  // no celular o navegador escolhe a versão menor do print
  if (info.project.name === 'celular') {
    expect(await print.evaluate((img: HTMLImageElement) => img.currentSrc)).not.toMatch(/venda\.webp$/);
  }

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
  await expect(page.locator('#preco')).toContainText('enquanto a assinatura estiver ativa');
  await expect(page.locator('main')).not.toContainText(/beta/i);

  // contato pelo WhatsApp: no cartão de preço e no fim das dúvidas
  for (const [secao, nome] of [['#preco', 'Tirar dúvida no WhatsApp'], ['#duvidas', 'Chamar no WhatsApp']] as const) {
    const botao = page.locator(secao).getByRole('link', { name: nome });
    await expect(botao).toBeVisible();
    await expect(botao).toHaveAttribute('href', '/site/whatsapp');
    expect((await botao.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  // sem login, o servidor manda para a conversa com a mensagem pronta (número de teste do CI)
  const conversa = await page.request.get('/site/whatsapp', { maxRedirects: 0 });
  expect(conversa.status()).toBe(307);
  const destino = new URL(conversa.headers()['location']!);
  expect(destino.origin + destino.pathname).toBe('https://wa.me/5511900000000');
  expect(destino.searchParams.get('text')).toBe('Oi, quero saber mais sobre o Givtec');

  // quem faz o sistema
  await expect(page.getByRole('link', { name: 'GIVION Technology & Innovation' })).toHaveAttribute('href', 'https://www.giviontech.com.br/');

  await page.screenshot({ path: `telas/${info.project.name}/pagina-de-venda.png`, fullPage: true });

  await page.getByRole('banner').getByRole('link', { name: 'Entrar', exact: true }).click();
  await expect(page).toHaveURL(/\/entrar$/);

  await page.goto('/');
  await page.getByRole('main').getByRole('link', { name: 'Começar teste grátis' }).first().click();
  await expect(page).toHaveURL(/\/criar-conta$/);
  await expect(page.getByRole('heading', { name: 'Criar conta da loja' })).toBeVisible();
  // e de lá dá para voltar ao site
  await page.getByRole('link', { name: 'Site do Givtec' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Controle cada aparelho pelo IMEI');
});

test('Entrar e Esqueci minha senha: logo, links para o dedo e erro que não apaga o e-mail', async ({ page }, info) => {
  const linksParaODedo = async () => {
    const links = await page.getByRole('main').getByRole('link').all();
    expect(links.length).toBeGreaterThanOrEqual(4);
    for (const link of links) expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  };
  const logo = page.getByRole('main').getByRole('img', { name: 'Givtec' });

  await page.goto('/entrar');
  await pronta(page);
  await expect(logo).toBeVisible();
  await expect(page.getByRole('link', { name: 'Site do Givtec' })).toHaveAttribute('href', '/');
  await linksParaODedo();
  await semRolagemLateral(page);
  await page.screenshot({ path: `telas/${info.project.name}/entrar.png`, fullPage: true });

  await page.getByRole('link', { name: 'Esqueci minha senha' }).click();
  await expect(page).toHaveURL(/\/esqueci-senha$/);
  await expect(page).toHaveTitle('Criar nova senha · Givtec');
  await pronta(page);
  await expect(logo).toBeVisible();
  await linksParaODedo();
  const email = page.getByLabel('E-mail');
  await email.fill('dona@loja');
  await page.getByRole('button', { name: 'Enviar link' }).click();
  await expect(page.getByText('Confira o e-mail: precisa ser como nome@exemplo.com.br.')).toBeVisible();
  await expect(email).toHaveValue('dona@loja');
  await expect(email).toBeFocused();
  await semRolagemLateral(page);
  await page.screenshot({ path: `telas/${info.project.name}/esqueci-senha.png`, fullPage: true });

  // e-mail sem conta: a resposta é a mesma, para não revelar quem tem cadastro
  await email.fill(emailUnico('sem-conta'));
  await page.getByRole('button', { name: 'Enviar link' }).click();
  await expect(page.getByText('Se este e-mail tiver conta no Givtec', { exact: false })).toBeVisible();
  await linksParaODedo();
  await page.screenshot({ path: `telas/${info.project.name}/esqueci-senha-enviado.png`, fullPage: true });
  await page.getByRole('link', { name: 'Voltar para Entrar' }).click();
  await expect(page).toHaveURL(/\/entrar$/);

  // link do e-mail incompleto
  await page.goto('/auth/aceitar');
  await expect(page.getByRole('heading', { name: 'Link não aberto' })).toBeVisible();
  await expect(logo).toBeVisible();
});

test('o Google lê a página, o robots.txt e o sitemap.xml sem login', async ({ page, request }) => {
  const robots = await request.get('/robots.txt', { maxRedirects: 0 });
  expect(robots.status()).toBe(200);
  const regras = await robots.text();
  expect(regras).toContain('Sitemap: https://givtec.com.br/sitemap.xml');
  expect(regras).toContain('Disallow: /api/');
  // bloquear aqui impediria o Google de ler o "noindex" dos links de cliente
  expect(regras).not.toMatch(/Disallow: \/(r|o|acompanhar)?\s*$/m);

  const mapa = await request.get('/sitemap.xml', { maxRedirects: 0 });
  expect(mapa.status()).toBe(200);
  const enderecos = [...(await mapa.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]!));
  expect(enderecos.length).toBe(3);
  for (const e of enderecos) {
    expect(e.origin).toBe('https://givtec.com.br');
    const pagina = await request.get(e.pathname, { maxRedirects: 0 });
    expect(pagina.status(), e.pathname).toBe(200);
    expect(await pagina.text(), e.pathname).not.toMatch(/<meta name="robots" content="[^"]*noindex/);
  }

  // "/" e "/site/index.html" são a mesma página: as duas apontam para "/"
  for (const caminho of ['/', '/site/index.html']) {
    await page.goto(caminho);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://givtec.com.br/');
  }
  await expect(page).toHaveTitle('Sistema para loja de celular com estoque por IMEI | Givtec');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /loja de celular/);
  const imagem = await page.locator('meta[property="og:image"]').getAttribute('content');
  expect((await request.get(new URL(imagem!).pathname, { maxRedirects: 0 })).headers()['content-type']).toBe('image/png');
});

test('links de cliente ficam fora do Google', async ({ page }) => {
  for (const caminho of ['/r/nao-existe', '/o/nao-existe', '/acompanhar/nao-existe']) {
    await page.goto(caminho);
    await expect(page.locator('meta[name="robots"]').first(), caminho).toHaveAttribute('content', /noindex/);
  }
});

test('rota interna sem login continua indo para Entrar', async ({ page }) => {
  await page.goto('/estoque');
  await expect(page).toHaveURL(/\/entrar\?volta=%2Festoque$/);
});
