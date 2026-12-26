import { expect, test } from '@playwright/test';
import { aceitarLink, emailUnico, imeiAleatorio, linkDoEmail, pronta, semRolagemLateral } from './apoio.ts';

// A13 · o dia completo de uma loja, do caixa aberto ao caixa fechado, numa loja nova.
// Dinheiro na gaveta no fim: troco R$ 100 + OS entregue em dinheiro R$ 250 +
// parcela do crediário recebida no caixa R$ 1.500 = R$ 1.850 (venda com troca vai no Pix).
const SENHA = 'senha-do-teste-e2e-123';
const CLIENTE = 'Joana Lima';

test('dia da loja: abrir caixa, entrada, venda com troca, OS, crediário e fechar caixa', async ({ page, browser }, info) => {
  const dono = emailUnico(`dia-${info.project.name}`);
  const [imeiA, imeiB, imeiTroca, imeiOs] = [imeiAleatorio(), imeiAleatorio(), imeiAleatorio(), imeiAleatorio()];

  await test.step('loja nova, sem os dados de exemplo', async () => {
    await page.goto('/criar-conta');
    await pronta(page);
    await page.getByLabel('Nome da loja').fill('Loja Dia E2E');
    await page.getByLabel('Seu nome').fill('Dono Dia');
    await page.getByLabel('E-mail').fill(dono);
    await page.getByLabel('Senha', { exact: true }).fill(SENHA);
    await page.getByRole('checkbox', { name: /Li e aceito os Termos de uso e a Política de privacidade/ }).check();
    await page.getByRole('button', { name: 'Criar conta da loja' }).click();
    await expect(page.getByRole('heading', { name: 'Confirme seu e-mail' })).toBeVisible();
    const link = await linkDoEmail(dono);
    // outro site tentando apertar o "Aceitar": é recusado e o link continua valendo
    const p = new URL(link).searchParams;
    const deFora = await page.request.post('/auth/confirmar', {
      headers: { origin: 'https://outro-site.example' }, maxRedirects: 0,
      form: { token_hash: p.get('token_hash') ?? '', type: p.get('type') ?? '' },
    });
    expect(deFora.status()).toBe(303);
    expect(deFora.headers().location).toContain('/entrar?aviso=link');
    const tela = await page.request.get('/entrar');
    expect(tela.headers()['x-frame-options']).toBe('DENY');
    expect(tela.headers()['x-content-type-options']).toBe('nosniff');
    await aceitarLink(page, link, 'Confirmar e-mail');
    await expect(page.getByRole('heading', { name: 'Falta criar sua loja' })).toBeVisible();
    await pronta(page);
    await page.getByRole('button', { name: 'Criar minha loja' }).click();
    // loja nova já entra liberada, no teste de 7 dias (C6)
    await expect(page.getByRole('heading', { name: 'Bem-vindo, Dono' })).toBeVisible();
    await pronta(page);
    await page.getByRole('button', { name: 'Apagar dados de exemplo' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Apagar dados de exemplo' }).click();
    await expect(page.getByText('Dados de exemplo apagados. Agora a loja só tem o que é seu.')).toBeVisible();
  });

  await test.step('abrir o caixa com R$ 100 de troco', async () => {
    await page.goto('/caixa');
    await expect(page.getByText('O caixa está fechado.')).toBeVisible();
    await pronta(page);
    await page.getByLabel('Dinheiro na gaveta para troco (R$)').fill('100,00');
    await page.getByRole('button', { name: 'Abrir caixa' }).click();
    await expect(page.getByRole('heading', { name: /^Fechar caixa · / })).toBeVisible();
    await expect(page.locator('.cartao-numero').filter({ hasText: 'Entradas no caixa' })).toContainText('R$ 100,00');
    await semRolagemLateral(page);
  });

  await test.step('entrada de dois aparelhos do fornecedor', async () => {
    await page.goto('/estoque/entrada');
    await pronta(page);
    await page.getByLabel('Fornecedor').fill('Distribuidora Dia');
    await page.locator('#modelo-0').fill('iPhone 13 128 GB Estelar');
    await page.locator('#imei-0').fill(imeiA);
    await page.locator('#bateria-0').fill('91');
    await page.locator('#custo-0').fill('2.000,00');
    await page.locator('#preco-0').fill('3.500,00');
    await page.getByRole('button', { name: 'Adicionar em branco' }).click();
    await page.locator('#modelo-1').fill('iPhone 13 128 GB Meia-noite');
    await page.locator('#imei-1').fill(imeiB);
    await page.locator('#bateria-1').fill('88');
    await page.locator('#custo-1').fill('2.000,00');
    await page.locator('#preco-1').fill('3.000,00');
    await expect(page.getByText('R$ 4.000,00').first()).toBeVisible(); // total do resumo
    await page.getByRole('radio', { name: 'Pago agora' }).click();
    await semRolagemLateral(page);
    await page.getByRole('button', { name: 'Salvar entrada' }).click();
    await expect(page).toHaveURL(/\/estoque\?entrada=\d+$/);
    await expect(page.getByText(/Entrada EN \d+ salva/)).toBeVisible();
    await expect(page.getByText('Pagamento de R$ 4.000,00 ao fornecedor lançado: saiu de Conta bancária.')).toBeVisible();
  });

  await test.step('venda com troca: cliente novo, checklist, CPF no termo e Pix', async () => {
    await page.goto('/vender');
    await pronta(page);
    await page.getByLabel('Buscar aparelho ou produto').fill('Estelar');
    await page.getByRole('button', { name: 'Adicionar iPhone 13 128 GB Estelar' }).click();
    await expect(page.getByLabel('Preço de iPhone 13 128 GB Estelar (R$)')).toHaveValue('3.500,00');

    await page.getByRole('button', { name: 'Cadastrar cliente novo' }).click();
    await page.getByLabel('Nome do cliente').fill(CLIENTE);
    await page.getByLabel('WhatsApp').fill('(11) 97654-3210');
    await page.getByRole('button', { name: 'Salvar cliente' }).click();
    await expect(page.getByText(CLIENTE).first()).toBeVisible();

    await page.getByRole('button', { name: 'Adicionar troca', exact: true }).click();
    const painel = page.getByRole('dialog', { name: 'Aparelho na troca' });
    await painel.getByLabel('Modelo', { exact: true }).fill('iPhone 11 64 GB Preto');
    await painel.getByLabel('IMEI ou número de série').fill(imeiTroca);
    await painel.getByLabel('Condição', { exact: true }).selectOption('usado');
    await painel.getByLabel('Bateria (%)').fill('80');
    await painel.getByLabel('Valor da troca (R$)').fill('1.200,00');
    for (const item of ['iCloud ou conta Google desvinculada (obrigatório)', 'Liga e funciona normalmente', 'Tela sem trincas, manchas ou toque falhando']) {
      await painel.getByRole('button', { name: item }).click();
    }
    await painel.getByLabel('CPF do cliente (vai no termo da troca)').fill('529.982.247-25');
    await expect(painel.locator('.termo-troca')).toContainText(`${CLIENTE}, CPF 529.982.247-25`);
    await semRolagemLateral(page);
    await painel.getByRole('button', { name: 'Confirmar troca de R$ 1.200,00' }).click();
    await expect(painel).toBeHidden();

    await expect(page.locator('.total-cobrar')).toContainText('R$ 2.300,00');
    await page.getByRole('button', { name: 'Pix', exact: true }).click();
    await semRolagemLateral(page);
    await page.getByRole('button', { name: /^Finalizar venda/ }).click();
    await expect(page.getByRole('heading', { name: 'Venda VD 000001' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Aparelho na troca' })).toBeVisible();
    // o aparelho da troca entra no estoque em revisão
    await page.getByRole('link', { name: 'iPhone 11 64 GB Preto' }).click();
    await expect(page.locator('.faixa-aparelho')).toContainText('Em revisão');
  });

  await test.step('OS: abrir, orçar, o cliente aprova pelo link e entregar em dinheiro', async () => {
    await page.goto('/assistencia/servicos');
    await pronta(page);
    await page.getByLabel('Nome do serviço').fill('Troca de bateria');
    await page.getByLabel('Preço (R$)').fill('250');
    await page.getByRole('button', { name: 'Cadastrar serviço' }).click();
    await expect(page.getByText('Serviço "Troca de bateria" cadastrado.')).toBeVisible();

    await page.goto('/assistencia/nova');
    await pronta(page);
    await page.getByLabel('Buscar cliente').fill('Joana');
    await page.getByRole('button', { name: new RegExp(CLIENTE) }).click();
    await page.getByLabel('IMEI ou número de série').fill(imeiOs);
    await page.getByLabel('Aparelho *').fill('iPhone 12 128 GB Azul');
    await page.locator('.pilula-marcar', { hasText: /^Bateria$/ }).click();
    await semRolagemLateral(page);
    await page.getByRole('button', { name: 'Continuar', exact: true }).click();
    await page.getByRole('button', { name: 'Liga: Não testado' }).click();
    await page.getByRole('button', { name: 'Criar OS e orçar depois' }).click();
    await expect(page.getByText(/OS \d{6} aberta\./)).toBeVisible();

    const orcamento = page.getByRole('region', { name: 'Orçamento' });
    await pronta(page);
    await expect(orcamento.getByLabel('Preço (R$)')).toHaveValue('250,00');
    await orcamento.getByRole('button', { name: 'Incluir no orçamento' }).click();
    await expect(orcamento.getByRole('cell', { name: /^Troca de bateria/ })).toBeVisible();
    await orcamento.getByRole('button', { name: 'Enviar para o cliente aprovar' }).click();
    await expect(orcamento.getByText('Orçamento enviado. Mande o link ao cliente.')).toBeVisible();
    const linkCliente = await orcamento.getByRole('link', { name: 'Abrir o link do cliente' }).getAttribute('href');

    const cliente = await browser.newContext({ viewport: page.viewportSize(), locale: 'pt-BR' });
    const aba = await cliente.newPage();
    await aba.goto(linkCliente!);
    await expect(aba.getByRole('heading', { name: 'Orçamento do conserto' })).toBeVisible();
    await expect(aba.getByText('R$ 250,00').first()).toBeVisible();
    await semRolagemLateral(aba);
    await aba.getByRole('button', { name: 'Aprovar orçamento' }).click();
    await expect(aba.getByText(/Aprovado em/)).toBeVisible();
    await cliente.close();

    await page.reload();
    await pronta(page);
    await expect(page.getByText('Cliente aprovou o orçamento pelo link')).toBeVisible();
    await page.getByLabel('Mudar situação para').selectOption('pronto');
    await page.getByRole('button', { name: 'Mudar situação' }).click();
    await expect(page.getByText(/→ Pronto/)).toBeVisible();

    const entregar = page.getByRole('region', { name: 'Entregar ao cliente' });
    await pronta(page);
    await entregar.locator('#entrega-forma-0').selectOption('dinheiro');
    await expect(entregar.locator('#entrega-valor-0')).toHaveValue('250,00');
    await entregar.getByLabel('Laudo técnico').fill('Bateria trocada e testada.');
    await semRolagemLateral(page);
    await entregar.getByRole('button', { name: 'Entregar ao cliente' }).click();
    const entrega = page.getByRole('region', { name: 'Entrega', exact: true });
    await expect(entrega.getByRole('link', { name: /VD \d{6} · R\$ 250,00/ })).toBeVisible();
    await expect(page.getByText(/Pronto → Entregue/)).toBeVisible();
  });

  await test.step('crediário: limite da cliente, venda em 2x e recebimento da 1ª parcela no caixa', async () => {
    await page.goto('/financeiro/crediario');
    await pronta(page);
    await page.getByLabel('Cliente', { exact: true }).fill('Joana');
    await page.getByRole('button', { name: new RegExp(CLIENTE) }).click();
    await page.getByLabel('Limite de crediário (R$)').fill('5.000,00');
    await page.getByRole('button', { name: 'Salvar limite' }).click();
    await expect(page.getByText('Limite salvo.')).toBeVisible();

    await page.goto('/vender');
    await pronta(page);
    await page.getByLabel('Buscar aparelho ou produto').fill('Meia-noite');
    await page.getByRole('button', { name: 'Adicionar iPhone 13 128 GB Meia-noite' }).click();
    await expect(page.getByLabel('Preço de iPhone 13 128 GB Meia-noite (R$)')).toHaveValue('3.000,00');
    await page.getByLabel('Buscar cliente (opcional)').fill('Joana');
    await page.getByRole('button', { name: new RegExp(CLIENTE) }).click();
    await page.getByRole('button', { name: 'Crediário', exact: true }).click();
    await page.getByLabel('Parcelas do crediário').selectOption('2');
    await semRolagemLateral(page);
    await page.getByRole('button', { name: /^Finalizar venda/ }).click();
    await expect(page.getByText(/Venda VD \d{6} finalizada/)).toBeVisible();

    await page.goto('/financeiro/crediario');
    await pronta(page);
    await page.getByRole('region', { name: 'Clientes com crediário' }).getByRole('link', { name: CLIENTE }).click();
    const credito = page.getByRole('region', { name: CLIENTE, exact: true });
    await expect(credito.getByRole('cell', { name: /^(Parcela )?1 de 2$/ })).toBeVisible();
    await credito.getByRole('link', { name: `Receber parcela 1 de 2 de ${CLIENTE}` }).click();
    await expect(credito.getByLabel('Valor da parcela recebido (R$)')).toHaveValue('1500,00');
    await expect(credito.getByLabel('Recebido em')).toHaveValue('caixa:dinheiro');
    await credito.getByRole('button', { name: 'Registrar recebimento' }).click();
    await expect(credito.getByText('Parcela quitada.')).toBeVisible();
    await expect(credito.getByRole('row', { name: /1 de 2.*Paga/ })).toBeVisible();
    await semRolagemLateral(page);
  });

  await test.step('fechar o caixa: Pix conferido e dinheiro contado sem diferença', async () => {
    // antes de fechar, o Financeiro avisa o que ainda não está no saldo (sem o troco) e leva ao fechamento
    await page.goto('/financeiro');
    await pronta(page);
    const saldo = page.locator('.cartao-numero').filter({ hasText: 'Saldo em caixa e bancos' });
    const aviso = page.getByRole('region', { name: 'Valor no caixa aberto' });
    await expect(aviso).toContainText('R$ 4.050,00 no caixa aberto (Pix R$ 2.300,00 e dinheiro R$ 1.750,00)');
    await expect(aviso).toContainText('Entra quando você fechar o caixa.');
    await expect(saldo).toContainText('-R$ 4.000,00');
    await expect(page.getByRole('link', { name: 'Fechar caixa', exact: true })).toHaveCount(1);
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/financeiro-caixa-aberto.png`, fullPage: true });
    await aviso.getByRole('link', { name: 'Fechar caixa' }).click();
    await expect(page).toHaveURL(/\/caixa/);
    await pronta(page);
    await expect(page.locator('.tabela-fechar tbody tr').filter({ hasText: 'Pix' })).toContainText('R$ 2.300,00');
    const linhaDinheiro = page.locator('.tabela-fechar tbody tr').filter({ hasText: 'Dinheiro' });
    await page.getByLabel('Dinheiro contado na gaveta (R$)').fill('1.850,00');
    await expect(linhaDinheiro).toContainText('R$ 1.850,00');
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/dia-fechar-caixa.png`, fullPage: true });
    await page.getByRole('button', { name: 'Fechar caixa', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Fechamento do caixa' })).toBeVisible();
    await semRolagemLateral(page);
    await page.goto('/caixa');
    await expect(page.getByText('O caixa está fechado.')).toBeVisible();
    // fechado: o valor entrou no saldo, o aviso some e o botão volta ao topo
    await page.goto('/financeiro');
    await pronta(page);
    await expect(saldo).toContainText('R$ 50,00');
    await expect(aviso).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Fechar caixa', exact: true })).toBeVisible();
  });
});
