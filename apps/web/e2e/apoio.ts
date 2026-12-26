import { expect, type Browser, type Locator, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { digitoLuhn } from '@gestorcell/core';
import postgres from 'postgres';
import { svgCodigoDeBarras } from '../lib/etiquetas/codigo.ts';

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

/**
 * Troca para o tema escuro, roda `fazer` e volta ao que estava. Sem transições,
 * para não ler uma cor no meio do caminho.
 */
export async function noEscuro<T>(page: Page, fazer: () => Promise<T>): Promise<T> {
  const antes = await page.evaluate(() => {
    const estilo = document.createElement('style');
    estilo.id = 'sem-transicao';
    estilo.textContent = '*, *::before, *::after { transition: none !important; animation: none !important; }';
    document.head.appendChild(estilo);
    const tema = document.documentElement.getAttribute('data-tema');
    document.documentElement.setAttribute('data-tema', 'escuro');
    return tema;
  });
  try {
    return await fazer();
  } finally {
    await page.evaluate((tema) => {
      document.documentElement.setAttribute('data-tema', tema ?? 'claro');
      // aplica as cores antes de religar as transições: senão a próxima foto pega o botão mudando de cor
      document.body.getBoundingClientRect();
      document.getElementById('sem-transicao')?.remove();
    }, antes);
  }
}

/**
 * Todo texto visível precisa ser legível no tema escuro: contraste de 4,5 para
 * texto comum e 3 para texto grande (WCAG AA). Campo desabilitado fica de fora.
 */
export async function legivelNoEscuro(page: Page): Promise<void> {
  // a página de venda (public/site) não é do app: não tem este tema
  if ((await page.locator('html[data-tema]').count()) === 0) return;
  const ruins = await noEscuro(page, () => page.evaluate(() => {
    type Cor = [number, number, number, number];
    const ler = (c: string): Cor => {
      const n = (c.match(/[\d.]+/g) ?? []).map(Number);
      return [n[0] ?? 0, n[1] ?? 0, n[2] ?? 0, n[3] ?? 1];
    };
    const sobre = (c: Cor, f: Cor): Cor => [0, 1, 2].map((i) => c[i]! * c[3] + f[i]! * (1 - c[3])).concat(1) as Cor;
    const luz = (c: Cor) => [0, 1, 2]
      .map((i) => { const v = c[i]! / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; })
      .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i]!, 0);
    const fundoDe = (el: Element): Cor => {
      const camadas: Cor[] = [];
      for (let e: Element | null = el; e; e = e.parentElement) {
        const c = ler(getComputedStyle(e).backgroundColor);
        if (c[3] > 0) camadas.push(c);
        if (c[3] >= 1) break;
      }
      return camadas.reverse().reduce((f, c) => sobre(c, f), [17, 21, 20, 1] as Cor);
    };
    const achados = new Set<string>();
    for (const el of document.body.querySelectorAll<HTMLElement>('*')) {
      const campo = el.matches('input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=file]), select, textarea');
      const temTexto = campo || [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
      if (!temTexto || el.closest('svg, option, .visualmente-oculto, :disabled, [aria-disabled=true], nextjs-portal')) continue;
      if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || el.getClientRects().length === 0) continue;
      const caixa = el.getBoundingClientRect();
      if (caixa.width < 2 || caixa.right < 0) continue;
      let opaco = true;
      for (let e: Element | null = el; e; e = e.parentElement) if (Number(getComputedStyle(e).opacity) < 1) opaco = false;
      if (!opaco) continue;
      const estilo = getComputedStyle(el);
      const fundo = fundoDe(el);
      const texto = sobre(ler(estilo.color), fundo);
      const [a, b] = [luz(texto), luz(fundo)].sort((x, y) => y - x);
      const contraste = (a! + 0.05) / (b! + 0.05);
      const px = parseFloat(estilo.fontSize);
      const grande = px >= 24 || (px >= 18.66 && Number(estilo.fontWeight) >= 700);
      if (contraste < (grande ? 3 : 4.5)) {
        const quem = `${el.tagName.toLowerCase()}.${el.className} em .${el.parentElement?.className}`;
        achados.add(`${quem} · ${estilo.color} sobre rgb(${fundo.slice(0, 3).map(Math.round)}) = ${contraste.toFixed(2)} · "${(el.textContent ?? '').trim().slice(0, 30)}"`);
      }
    }
    return [...achados];
  }));
  expect.soft(ruins, `texto ilegível no tema escuro em ${page.url()}`).toEqual([]);
}

/**
 * A borda de todo campo de digitar ou de escolher aparece nos dois temas:
 * contraste de 3 com o fundo do campo (WCAG 1.4.11). Fica de fora o campo sem
 * borda própria (a borda é da caixa em volta) e o desabilitado.
 */
export async function bordaDosCampos(page: Page): Promise<void> {
  if ((await page.locator('html[data-tema]').count()) === 0) return;
  const medir = () => page.evaluate(() => {
    const ler = (c: string) => { const n = (c.match(/[\d.]+/g) ?? []).map(Number); return { rgb: [n[0] ?? 0, n[1] ?? 0, n[2] ?? 0], a: n[3] ?? 1 }; };
    const luz = (rgb: number[]) => rgb
      .map((x) => { const v = x / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; })
      .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i]!, 0);
    const achados = new Set<string>();
    for (const el of document.body.querySelectorAll<HTMLElement>('input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=file]), select, textarea')) {
      if (el.closest('.visualmente-oculto, :disabled, nextjs-portal') || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const estilo = getComputedStyle(el);
      const borda = ler(estilo.borderBottomColor);
      if (estilo.borderBottomStyle === 'none' || parseFloat(estilo.borderBottomWidth) === 0 || borda.a === 0) continue;
      let fundo = ler(estilo.backgroundColor);
      for (let e = el.parentElement; e && fundo.a === 0; e = e.parentElement) fundo = ler(getComputedStyle(e).backgroundColor);
      const [a, b] = [luz(borda.rgb), luz(fundo.rgb)].sort((x, y) => y - x);
      const contraste = (a! + 0.05) / (b! + 0.05);
      if (contraste < 3) achados.add(`${el.tagName.toLowerCase()}#${el.id}.${el.className} em .${el.parentElement?.className} = ${contraste.toFixed(2)}`);
    }
    return [...achados];
  });
  expect.soft(await medir(), `campo com borda fraca em ${page.url()}`).toEqual([]);
  expect.soft(await noEscuro(page, medir), `campo com borda fraca no tema escuro em ${page.url()}`).toEqual([]);
}

/** Foto da tela no tema escuro, para o dono revisar (artefato "telas"). */
export async function fotoEscura(page: Page, caminho: string): Promise<void> {
  await noEscuro(page, () => page.screenshot({ path: caminho, fullPage: true, type: 'jpeg', quality: 70, scale: 'css' }));
}

/** Nenhuma tela pode ter rolagem para o lado (responsividade), nem texto ilegível no escuro, nem campo com borda fraca. */
export async function semRolagemLateral(page: Page): Promise<void> {
  await legivelNoEscuro(page);
  await bordaDosCampos(page);
  // No celular emulado o `innerWidth` cresce junto com a página e esconderia a sobra: vale a largura do aparelho.
  const tela = page.viewportSize()?.width ?? await page.evaluate(() => window.innerWidth);
  const conteudo = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(conteudo, `rolagem lateral em ${page.url()}`).toBeLessThanOrEqual(tela);
}

/**
 * Botões pequenos (melhoria 16): `altura` à vista e 44 px de toque. Confere o
 * tamanho do `::after` e se o toque fora da borda cai mesmo no botão, e não no
 * vizinho nem cortado pelo quadro em volta.
 */
export async function areaDeToque(botoes: Locator, altura = 36): Promise<void> {
  await expect(botoes.first()).toBeVisible();
  for (const botao of await botoes.all()) {
    const m = await botao.evaluate((el) => {
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
      const r = el.getBoundingClientRect();
      const toque = getComputedStyle(el, '::after');
      const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
      const acerta = (dx: number, dy: number) => document.elementFromPoint(x + dx, y + dy)?.closest('a, button') === el;
      return {
        nome: el.getAttribute('aria-label') ?? el.textContent, altura: r.height, minima: getComputedStyle(el).minHeight,
        toque: Math.min(parseFloat(toque.width), parseFloat(toque.height)),
        fora: [[0, -21], [0, 21], [-21, 0], [21, 0]].filter(([dx, dy]) => !acerta(dx!, dy!)),
      };
    });
    // texto longo pode ocupar duas linhas no celular: aí só passa da altura mínima
    expect(m.minima, `altura mínima de "${m.nome}"`).toBe(`${altura}px`);
    expect(m.altura, `altura de "${m.nome}"`).toBeGreaterThanOrEqual(altura);
    expect(m.toque, `área de toque de "${m.nome}"`).toBeGreaterThanOrEqual(44);
    expect(m.fora, `toque que não cai em "${m.nome}"`).toEqual([]);
  }
}

/** Logo da loja no topo do documento (recibo, comprovante, termo), com a imagem carregada do link assinado. */
export async function logoCarregada(page: Page): Promise<void> {
  const logo = page.locator('.recibo-topo .recibo-logo');
  await expect(logo).toHaveCount(1);
  await expect.poll(() => logo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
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
 * Quem administra o Givtec no CI (o job e2e põe este e-mail em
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
  // a loja da própria plataforma entra liberada (C6): entrando, cai no Início
  await expect(naoExiste.or(p.getByRole('heading', { name: /^(Bem-vindo|Boa|Bom)/ }))).toBeVisible();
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
  await expect(p.getByRole('heading', { name: /^Bem-vindo/ })).toBeVisible();
}

/**
 * Quem administra o Givtec recusa ou aprova de novo a loja do dono `email`
 * (B7; desde a C6 a loja nova já entra liberada). Devolve a página da plataforma.
 */
export async function decidirLojaNaPlataforma(browser: Browser, email: string, decisao: 'Recusar' | 'Aprovar', viewport: { width: number; height: number } | null, p?: Page): Promise<Page> {
  if (!p) {
    const contexto = await browser.newContext({ baseURL: 'http://localhost:3000', locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', viewport });
    p = await contexto.newPage();
    await entrarNaPlataforma(p);
  }
  await p.goto('/aprovar-lojas');
  await expect(p.getByRole('heading', { level: 1, name: 'Lojas novas' })).toBeVisible();
  const loja = p.getByRole('listitem').filter({ hasText: email });
  await expect(loja).toHaveCount(1);
  await loja.getByRole('button', { name: decisao }).click();
  await expect(p.getByText(decisao === 'Recusar' ? 'Loja recusada' : 'Loja aprovada', { exact: false })).toBeVisible();
  return p;
}

/**
 * Quem administra o Givtec dá ou tira a cortesia da loja do dono `email`
 * (17/12/2026). Devolve a página da plataforma.
 */
export async function cortesiaNaPlataforma(browser: Browser, email: string, botao: 'Dar cortesia' | 'Tirar cortesia', viewport: { width: number; height: number } | null, p?: Page): Promise<Page> {
  if (!p) {
    const contexto = await browser.newContext({ baseURL: 'http://localhost:3000', locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', viewport });
    p = await contexto.newPage();
    await entrarNaPlataforma(p);
  }
  await p.goto('/aprovar-lojas');
  await expect(p.getByRole('heading', { level: 1, name: 'Lojas novas' })).toBeVisible();
  const loja = p.getByRole('listitem').filter({ hasText: email });
  await expect(loja).toHaveCount(1);
  await loja.getByRole('button', { name: botao }).click();
  await expect(p.getByText(botao === 'Dar cortesia' ? 'Cortesia dada' : 'Cortesia tirada', { exact: false })).toBeVisible();
  return p;
}

/**
 * A tabela dentro do quadro também não pode rolar de lado (a checagem da página
 * não enxerga). No computador, confere em 1440 px, com os quadros lado a lado.
 */
export async function tabelasSemRolagem(page: Page, quadro: Locator): Promise<void> {
  const tela = page.viewportSize()!;
  if (tela.width >= 1000) await page.setViewportSize({ width: 1440, height: tela.height });
  for (const t of await quadro.locator('.tabela-rolavel').all()) {
    expect(await t.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
  }
  await page.setViewportSize(tela);
}

/**
 * Muda a assinatura da loja do e-mail direto no banco local do e2e (a Stripe
 * não está ligada no CI). Usa o superusuário do Supabase local, que só existe
 * na máquina do teste.
 */
export async function mudarAssinatura(email: string, mudar: { situacao?: string; testeAteEmDias?: number }): Promise<void> {
  const sql = postgres(process.env.E2E_PG_ADMIN ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres', { max: 1 });
  try {
    const situacao = mudar.situacao ?? null;
    const dias = mudar.testeAteEmDias ?? null;
    const r = await sql`
      update assinatura
         set situacao = coalesce(${situacao}::text, situacao),
             teste_ate = case when ${dias}::int is null then teste_ate
                              else (now() at time zone 'America/Sao_Paulo')::date + ${dias}::int end
       where empresa_id = (select empresa_id from usuario where lower(email) = lower(${email}) limit 1)`;
    if (r.count !== 1) throw new Error(`assinatura da loja de ${email} não encontrada`);
  } finally {
    await sql.end();
  }
}

/** Muda a hora em que o caixa aberto da loja do e-mail foi aberto, direto no banco local do e2e. */
export async function caixaAbertoHaHoras(email: string, horas: number): Promise<void> {
  const sql = postgres(process.env.E2E_PG_ADMIN ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres', { max: 1 });
  try {
    const r = await sql`
      update caixa set aberto_em = now() - make_interval(hours => ${horas}::int)
       where status = 'aberto' and empresa_id = (select empresa_id from usuario where lower(email) = lower(${email}) limit 1)`;
    if (r.count !== 1) throw new Error(`caixa aberto da loja de ${email} não encontrado`);
  } finally {
    await sql.end();
  }
}

/** Troca a câmera por uma imagem com o código de barras das nossas etiquetas: o leitor do app lê de verdade. */
export async function cameraMostra(page: Page, codigo: string): Promise<void> {
  await page.evaluate((svg) => {
    const el = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
    const [, , largura = 1, altura = 1] = (el.getAttribute('viewBox') ?? '').split(' ').map(Number);
    const tracos = [...el.querySelectorAll('path')].map((p) => ({ d: new Path2D(p.getAttribute('d') ?? ''), linha: Number(p.getAttribute('stroke-width') ?? 0) }));
    navigator.mediaDevices.getUserMedia = async () => {
      const tela = document.createElement('canvas');
      [tela.width, tela.height] = [1280, 720];
      const c = tela.getContext('2d')!;
      const desenhar = () => {
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.fillStyle = '#fff';
        c.fillRect(0, 0, tela.width, tela.height);
        c.setTransform(1000 / largura, 0, 0, 400 / altura, 140, 160);
        c.fillStyle = c.strokeStyle = '#000';
        for (const t of tracos) {
          if (t.linha) { c.lineWidth = t.linha; c.stroke(t.d); } else c.fill(t.d);
        }
      };
      desenhar();
      const h = setInterval(desenhar, 100);
      const imagem = tela.captureStream(10);
      for (const t of imagem.getTracks()) { const parar = t.stop.bind(t); t.stop = () => { clearInterval(h); parar(); }; }
      return imagem;
    };
  }, svgCodigoDeBarras(codigo));
}
