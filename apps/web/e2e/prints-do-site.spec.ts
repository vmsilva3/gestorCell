import { expect, test, type Page } from '@playwright/test';
import { digitoLuhn } from '@gestorcell/core';
import { aceitarLink, emailUnico, imeiAleatorio, linkDoEmail, noEscuro, pronta } from './apoio.ts';

// Prints da página de venda: telas de verdade numa loja fictícia, criada no
// banco do CI. Só roda quando a descrição do PR tem [refazer-prints]; as fotos
// saem em telas/site (16:10, o dobro do tamanho; tema escuro em site/escuro, celular em
// site/celular) e viram os três tamanhos com
// scripts/prints-do-site.mjs. Nome, telefone, IMEI e valores são inventados.
test.skip(({ viewport }) => !process.env.PRINTS_DO_SITE || viewport?.width !== 1280, 'só com [refazer-prints] na descrição do PR');
test.use({ deviceScaleFactor: 2 });

const SENHA = 'senha-do-teste-e2e-123';

/** IMEI que não existe (começa com 00), no formato certo. */
const imeiFicticio = (n: number): string => {
  const catorze = `001000000000${String(n).padStart(2, '0')}`;
  return catorze + digitoLuhn(catorze);
};

/** Dia a partir de hoje em São Paulo: "2026-12-19" para o campo, "19/12/2026" para a planilha. */
const dia = (dias: number) => {
  const iso = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(Date.now() + dias * 86_400_000));
  return { iso, br: iso.split('-').reverse().join('/') };
};

/** Foto em 16:10. `largura` 1440 quando a tela precisa de mais espaço (colunas lado a lado). */
async function foto(page: Page, nome: string, largura: 1280 | 1440 = 1280): Promise<void> {
  await page.setViewportSize({ width: largura, height: largura / 1.6 });
  // mudar a largura reposiciona a rolagem depois: insiste até a tela parar no topo
  await expect(async () => {
    await page.evaluate(() => { (document.activeElement as HTMLElement | null)?.blur(); scrollTo({ top: 0, behavior: 'instant' }); });
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => scrollY)).toBe(0);
  }).toPass();
  await page.mouse.move(0, 0);
  await page.screenshot({ path: `telas/site/${nome}.png`, animations: 'disabled' });
  await noEscuro(page, () => page.screenshot({ path: `telas/site/escuro/${nome}.png` }));
  await page.setViewportSize({ width: 1280, height: 800 });
}

/** Foto no celular (390 × 844, o triplo do tamanho), no claro e no escuro. */
async function fotoCelular(aba: Page, nome: string): Promise<void> {
  await aba.waitForTimeout(400);
  await aba.screenshot({ path: `telas/site/celular/${nome}.png`, animations: 'disabled' });
  await noEscuro(aba, () => aba.screenshot({ path: `telas/site/celular/${nome}-escuro.png` }));
}

const APARELHOS = [
  ['iPhone 13 128 GB Estelar', 'seminovo', '88', '2.100,00', '2.799,00'],
  ['iPhone 15 Pro 256 GB Titânio natural', 'lacrado', '100', '6.400,00', '7.499,00'],
  ['iPhone 14 128 GB Meia-noite', 'seminovo', '92', '2.750,00', '3.499,00'],
  ['iPhone 12 64 GB Branco', 'usado', '84', '1.350,00', '1.899,00'],
  ['iPhone 11 64 GB Preto', 'usado', '81', '980,00', '1.449,00'],
] as const;

test('prints da página de venda', async ({ page }) => {
  page.setDefaultTimeout(20_000);
  // uma tela que falha não impede as outras; o teste reprova no fim
  const falhas: string[] = [];
  const tela = (nome: string, fazer: () => Promise<void>) => test.step(nome, async () => {
    try { await fazer(); } catch (e) { falhas.push(`${nome}: ${String(e).slice(0, 600)}`); }
  });

  await test.step('loja fictícia, sem os dados de exemplo', async () => {
    const dono = emailUnico('prints');
    await page.goto('/criar-conta');
    await pronta(page);
    await page.getByLabel('Nome da loja').fill('Loja Exemplo');
    await page.getByLabel('Seu nome').fill('Ana Souza');
    await page.getByLabel('E-mail').fill(dono);
    await page.getByLabel('Senha', { exact: true }).fill(SENHA);
    await page.getByRole('checkbox', { name: /Li e aceito os Termos de uso/ }).check();
    await page.getByRole('button', { name: 'Criar conta da loja' }).click();
    await expect(page.getByRole('heading', { name: 'Confirme seu e-mail' })).toBeVisible();
    await aceitarLink(page, await linkDoEmail(dono), 'Confirmar e-mail');
    await pronta(page);
    await page.getByRole('button', { name: 'Criar minha loja' }).click();
    await expect(page.getByRole('heading', { name: 'Bem-vindo, Ana' })).toBeVisible();
    await pronta(page);
    await page.getByRole('button', { name: 'Apagar dados de exemplo' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Apagar dados de exemplo' }).click();
    await expect(page.getByText('Dados de exemplo apagados. Agora a loja só tem o que é seu.')).toBeVisible();
  });

  await test.step('caixa aberto e maquininha até 10x', async () => {
    await page.goto('/caixa');
    await pronta(page);
    await page.getByLabel('Dinheiro na gaveta para troco (R$)').fill('6.200,00');
    await page.getByRole('button', { name: 'Abrir caixa' }).click();
    await expect(page.getByRole('heading', { name: /^Fechar caixa · / })).toBeVisible();
    await page.goto('/configuracoes/maquininhas');
    await pronta(page);
    await page.getByLabel('Nome', { exact: true }).fill('Maquininha do balcão');
    await page.getByLabel('Taxa do débito (%)').fill('1,99');
    await page.getByLabel('Parcela até').selectOption('10');
    await page.getByLabel('À vista', { exact: true }).fill('3,15');
    for (const [parcelas, taxa] of ['4,60', '5,30', '6,00', '6,70', '7,39', '8,10', '8,75', '9,40', '10,00'].entries()) {
      await page.getByLabel(`${parcelas + 2}x`, { exact: true }).fill(taxa);
    }
    await page.getByRole('button', { name: 'Cadastrar maquininha' }).click();
    await expect(page.getByText('"Maquininha do balcão" cadastrada.')).toBeVisible();
  });

  await tela('estoque', async () => {
    await page.goto('/estoque/entrada');
    await pronta(page);
    await page.getByLabel('Fornecedor').fill('Distribuidora Central');
    for (const [i, [modelo, condicao, bateria, custo, preco]] of APARELHOS.entries()) {
      if (i > 0) await page.getByRole('button', { name: 'Adicionar em branco' }).click();
      await page.locator(`#modelo-${i}`).fill(modelo);
      await page.locator(`#imei-${i}`).fill(imeiFicticio(i + 1));
      await page.locator(`#condicao-${i}`).selectOption(condicao);
      await page.locator(`#bateria-${i}`).fill(bateria);
      await page.locator(`#custo-${i}`).fill(custo);
      await page.locator(`#preco-${i}`).fill(preco);
    }
    await page.getByRole('radio', { name: 'Pago agora' }).click();
    await page.getByRole('button', { name: 'Salvar entrada' }).click();
    await expect(page.getByText(/Entrada EN \d+ salva/)).toBeVisible();
    await page.goto('/estoque');
    await pronta(page);
    await page.getByRole('button', { name: 'Mostrar custo e margem' }).click();
    await expect(page.getByRole('cell', { name: 'R$ 2.100,00' })).toBeVisible();
    await foto(page, 'estoque', 1440);
  });

  await tela('venda no crédito em 10x, com o lucro à vista', async () => {
    await page.goto('/vender');
    await pronta(page);
    await page.getByLabel('Buscar aparelho ou produto').fill('Estelar');
    await page.getByRole('button', { name: 'Adicionar iPhone 13 128 GB Estelar' }).click();
    await page.getByRole('button', { name: 'Crédito', exact: true }).click();
    await page.getByLabel('Parcelas do pagamento 1').selectOption('10');
    const lucro = page.locator('.lucro-venda');
    const mostrar = lucro.getByRole('button', { name: 'Mostrar' });
    if (await mostrar.isVisible()) await mostrar.click();
    await expect(lucro).toContainText('R$ 419,10');
    await foto(page, 'venda');
    // mais larga, para o topo da página: o lucro e o botão de finalizar na mesma foto
    await foto(page, 'venda-topo', 1440);
  });

  await tela('assistência: três ordens, uma esperando o cliente aprovar', async () => {
    await page.goto('/assistencia/servicos');
    await pronta(page);
    await page.getByLabel('Nome do serviço').fill('Troca de bateria');
    await page.getByLabel('Preço (R$)').fill('200');
    await page.getByRole('button', { name: 'Cadastrar serviço' }).click();
    await expect(page.getByText('Serviço "Troca de bateria" cadastrado.')).toBeVisible();
    const ordens = [
      ['Rafael Costa', '(11) 90000-0001', 'iPhone 12 128 GB Azul', 'em_reparo'],
      ['Juliana Prado', '(11) 90000-0002', 'Galaxy S23 256 GB Preto', 'pronto'],
      ['Carla Mendes', '(11) 90000-0003', 'iPhone 13 Pro Max 128 GB Dourado', 'orcamento'],
    ] as const;
    for (const [cliente, whatsapp, aparelho, situacao] of ordens) {
      await page.goto('/clientes/novo');
      await pronta(page);
      await page.getByLabel('Nome', { exact: true }).fill(cliente);
      await page.getByLabel('WhatsApp').first().fill(whatsapp);
      await page.getByRole('button', { name: /^(Salvar|Cadastrar)/ }).click();
      await expect(page.getByRole('heading', { name: cliente })).toBeVisible();

      await page.goto('/assistencia/nova');
      await pronta(page);
      await page.getByLabel('Buscar cliente').fill(cliente);
      await page.getByRole('button', { name: new RegExp(cliente) }).click();
      await page.getByLabel('IMEI ou número de série').fill(imeiAleatorio());
      await page.getByLabel('Aparelho *').fill(aparelho);
      await page.locator('.pilula-marcar', { hasText: /^Bateria$/ }).click();
      await page.getByRole('button', { name: 'Continuar', exact: true }).click();
      // cada toque tira o item da lista dos não testados
      const semTeste = page.getByRole('button', { name: /: Não testado$/ });
      for (let falta = await semTeste.count(); falta > 0; falta--) await semTeste.first().click();
      await page.getByRole('button', { name: 'Criar OS e orçar depois' }).click();
      await expect(page.getByText(/OS \d{6} aberta\./)).toBeVisible();
      await pronta(page);
      const orcamento = page.getByRole('region', { name: 'Orçamento' });
      await expect(orcamento.getByLabel('Preço (R$)')).toHaveValue('200,00');
      await orcamento.getByRole('button', { name: 'Incluir no orçamento' }).click();
      await expect(orcamento.getByRole('cell', { name: /^Troca de bateria/ })).toBeVisible();
      if (situacao === 'orcamento') {
        await orcamento.getByRole('button', { name: 'Enviar para o cliente aprovar' }).click();
        await expect(orcamento.getByText('Orçamento enviado. Mande o link ao cliente.')).toBeVisible();
      } else {
        // "pronto" só vem depois de "em reparo"
        for (const [para, nome] of [['em_reparo', 'Em reparo'], ['pronto', 'Pronto']] as const) {
          await page.getByLabel('Mudar situação para').selectOption(para);
          await page.getByRole('button', { name: 'Mudar situação' }).click();
          await expect(page.getByText(`→ ${nome}`)).toBeVisible();
          await pronta(page);
          if (para === situacao) break;
        }
      }
    }
    await page.goto('/assistencia');
    await pronta(page);
    await page.getByRole('link', { name: /OS 000003/ }).first().click();
    await expect(page.getByText('Checklist de entrada').first()).toBeVisible();
    await pronta(page);
    await foto(page, 'assistencia');
  });

  await tela('etiquetas', async () => {
    await page.goto('/estoque/etiquetas');
    await pronta(page);
    await expect(page.locator('.moldura-previa .etq-qr svg')).toHaveCount(1);
    await foto(page, 'etiquetas');
  });

  await tela('crediário importado da planilha', async () => {
    const parcelas: [string, string, string, number, string][] = [
      ['Carla Mendes', '(11) 90000-0003', '2/4', -11, '350,00'], ['Carla Mendes', '(11) 90000-0003', '3/4', 19, '350,00'], ['Carla Mendes', '(11) 90000-0003', '4/4', 49, '350,00'],
      ['Rafael Costa', '(11) 90000-0001', '1/2', -4, '420,00'], ['Rafael Costa', '(11) 90000-0001', '2/2', 26, '420,00'],
      ['Lucas Ferreira', '(11) 90000-0004', '1/1', 3, '399,80'],
      ['Juliana Prado', '(11) 90000-0002', '1/2', 8, '280,00'], ['Juliana Prado', '(11) 90000-0002', '2/2', 38, '280,00'],
      ['Pedro Almeida', '(11) 90000-0005', '1/1', 12, '500,00'],
    ];
    await page.goto('/financeiro/crediario');
    await pronta(page);
    await page.getByRole('link', { name: 'Importar crediário' }).click();
    await page.getByLabel('Ou cole as células copiadas da planilha').fill(
      ['Cliente\tCelular\tProduto\tParcela\tVencimento\tValor', ...parcelas.map(([c, w, p, d, v]) => [c, w, 'iPhone 11', p, dia(d).br, v].join('\t'))].join('\n') + '\n');
    await page.getByRole('button', { name: 'Ler células coladas' }).click();
    await page.getByRole('button', { name: 'Importar 9 parcelas' }).click();
    await expect(page.getByText('Importação concluída.')).toBeVisible();
    await page.goto('/financeiro/crediario');
    await pronta(page);
    await page.getByRole('region', { name: 'Clientes com crediário' }).getByRole('link', { name: 'Carla Mendes' }).click();
    await expect(page.getByRole('region', { name: 'Carla Mendes', exact: true })).toBeVisible();
    await pronta(page);
    await foto(page, 'crediario', 1440);
  });

  await tela('financeiro: contas a pagar e saldo no banco', async () => {
    // venda só entra nas contas no fechamento do caixa: o saldo vem de uma conta com saldo inicial
    // (19.780,00 menos os 13.580,00 da entrada paga, que saíram da conta bancária = 6.200,00)
    await page.goto('/financeiro/contas');
    await pronta(page);
    await page.locator('#conta-fin-nome').fill('Banco da loja');
    await page.locator('#conta-fin-saldo').fill('19.780,00');
    await page.getByRole('button', { name: 'Criar conta', exact: true }).click();
    await expect(page.getByText('Conta criada.')).toBeVisible();
    for (const [descricao, valor, categoria, dias] of [
      ['Aluguel da loja', '2.800,00', 'Aluguel', 4],
      ['Energia elétrica', '420,00', 'Energia', 6],
      ['Internet e telefone', '189,90', 'Internet', 9],
      ['Compra de películas', '1.350,00', 'Fornecedores', 14],
    ] as const) {
      await page.goto('/financeiro/nova');
      await pronta(page);
      await page.getByLabel('Descrição').fill(descricao);
      await page.getByLabel('Valor (R$)').fill(valor);
      await page.getByLabel(/^(Vencimento|Primeiro vencimento)$/).fill(dia(dias).iso);
      await page.getByLabel('Categoria').fill(categoria);
      await page.getByRole('button', { name: 'Lançar conta' }).click();
      await expect(page.getByText('Conta lançada.')).toBeVisible();
    }
    await page.goto('/financeiro');
    await pronta(page);
    await expect(page.locator('.cartao-numero').filter({ hasText: 'Saldo em caixa e bancos' })).toContainText('R$ 6.200,00');
    await foto(page, 'financeiro');
  });

  await tela('celular: a loja vendendo e o cliente recebendo o orçamento', async () => {
    const navegador = page.context().browser()!;
    const aparelho = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' };
    const loja = await navegador.newContext({ ...aparelho, storageState: await page.context().storageState() });
    const cel = await loja.newPage();
    cel.setDefaultTimeout(20_000);
    await cel.goto('/');
    await pronta(cel);
    await fotoCelular(cel, 'inicio');
    await cel.goto('/vender');
    await pronta(cel);
    await cel.getByLabel('Buscar aparelho ou produto').fill('Estelar');
    await cel.getByRole('button', { name: 'Adicionar iPhone 13 128 GB Estelar' }).click();
    await fotoCelular(cel, 'venda');
    await cel.getByRole('button', { name: 'Crédito', exact: true }).click();
    await cel.getByLabel('Parcelas do pagamento 1').selectOption('10');
    await expect(cel.locator('.lucro-venda')).toContainText('R$ 419,10');
    await cel.locator('.lucro-venda').evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await fotoCelular(cel, 'venda-lucro');
    await loja.close();

    await page.goto('/vender');
    await pronta(page);
    await page.getByLabel('Buscar aparelho ou produto').fill('Estelar');
    await page.getByRole('button', { name: 'Adicionar iPhone 13 128 GB Estelar' }).click();
    await page.getByLabel('Buscar cliente (opcional)').fill('Carla');
    await page.getByRole('button', { name: /Carla Mendes/ }).click();
    await page.getByRole('button', { name: 'Salvar como orçamento' }).click();
    const ov = page.getByRole('region', { name: 'OV 000001' });
    await expect(ov).toContainText('R$ 2.799,00');
    await pronta(page);
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await ov.getByRole('button', { name: 'Copiar link do OV 000001' }).click();
    await expect(ov.getByText('Link do orçamento copiado.')).toBeVisible();
    const link = await page.evaluate(() => navigator.clipboard.readText());
    const cliente = await navegador.newContext(aparelho);
    const aba = await cliente.newPage();
    await aba.goto(link);
    await pronta(aba);
    await expect(aba.getByRole('heading', { name: 'Orçamento OV 000001' })).toBeVisible();
    await fotoCelular(aba, 'orcamento');
    await cliente.close();
  });

  expect(falhas).toEqual([]);
});
