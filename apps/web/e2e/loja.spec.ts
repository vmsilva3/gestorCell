import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { lerZip } from '../lib/exportar/zip.ts';
import { aceitarLink, areaDeToque, caixaAbertoHaHoras, cameraMostra, cortesiaNaPlataforma, decidirLojaNaPlataforma, emailUnico, imeiAleatorio, linkDoEmail, logoCarregada, mudarAssinatura, pronta, fotoEscura, legivelNoEscuro, semRolagemLateral, tabelasSemRolagem } from './apoio.ts';

// Senha só deste teste, num Supabase local descartável do CI.
const SENHA = 'senha-do-teste-e2e-123';
// No CI a conferência de senha vazada roda simulada (SENHA_VAZADA_CONFERENCIA=simulada):
// só esta senha conta como vazada, sem chamar o serviço de verdade.
const SENHA_VAZADA = 'senha-vazada-de-teste-123';
const MENSAGEM_VAZADA = 'Essa senha já apareceu em vazamentos de outros sites. Escolha outra.';
// PNG de 2 × 2 pixels, para testar o envio de foto sem arquivo no repositório
const PNG_2X2 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==', 'base64');

test('loja do zero: cadastro, entrada, busca por IMEI, configurações e equipe', async ({ page, browser }, info) => {
  const dono = emailUnico(`dono-${info.project.name}`);
  const vendedora = emailUnico(`vendedora-${info.project.name}`);
  const imei = imeiAleatorio();

  await test.step('criar conta da loja', async () => {
    await page.goto('/criar-conta');
    await pronta(page);
    // teste grátis sem cartão (C6)
    await expect(page.getByText('São 7 dias grátis, sem cartão.', { exact: false })).toBeVisible();
    await semRolagemLateral(page);
    await page.getByLabel('Nome da loja').fill('Loja E2E');
    await page.getByLabel('Seu nome').fill('Dona E2E');
    await page.getByLabel('E-mail').fill(dono);
    // logo, olho da senha e área de toque de 44 px
    await expect(page.getByRole('main').getByRole('img', { name: 'Givtec' })).toBeVisible();
    const senha = page.getByLabel('Senha', { exact: true });
    await senha.fill(SENHA);
    await expect(senha).toHaveAttribute('type', 'password');
    await page.getByRole('button', { name: 'Mostrar a senha' }).click();
    await expect(senha).toHaveAttribute('type', 'text');
    await expect(senha).toHaveValue(SENHA);
    await page.screenshot({ path: `telas/${info.project.name}/criar-conta-senha-a-vista.png`, fullPage: true });
    await page.getByRole('button', { name: 'Esconder a senha' }).click();
    await expect(senha).toHaveAttribute('type', 'password');
    for (const alvo of [page.locator('.caixa-aceite label'), page.locator('.olho-senha'), page.getByRole('link', { name: 'Entrar', exact: true }), ...await page.locator('.links-legais a').all()]) {
      expect((await alvo.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    // sem marcar o aceite dos termos, a conta não é criada (a caixa nunca vem marcada)
    const aceite = page.getByRole('checkbox', { name: /Li e aceito os Termos de uso e a Política de privacidade/ });
    await expect(aceite).not.toBeChecked();
    await aceite.evaluate((c: HTMLInputElement) => { c.required = false; }); // testa a conferência do servidor
    await page.getByRole('button', { name: 'Criar conta da loja' }).click();
    await expect(page.getByText('Para criar a conta, leia e aceite os Termos de uso e a Política de privacidade.')).toBeVisible();
    // o erro não apaga o que foi digitado, e o cursor vai ao campo a corrigir
    await expect(page.getByLabel('Nome da loja')).toHaveValue('Loja E2E');
    await expect(senha).toHaveValue(SENHA);
    await expect(aceite).toBeFocused();
    // senha que já apareceu em vazamentos: o servidor recusa e diz o que fazer
    await page.getByLabel('Senha', { exact: true }).fill(SENHA_VAZADA);
    await aceite.check();
    await page.getByRole('button', { name: 'Criar conta da loja' }).click();
    await expect(page.getByText(MENSAGEM_VAZADA)).toBeVisible();
    await expect(senha).toBeFocused();
    await expect(aceite).toBeChecked();
    await page.screenshot({ path: `telas/${info.project.name}/criar-conta-senha-vazada.png`, fullPage: true });
    await page.getByLabel('Senha', { exact: true }).fill(SENHA);
    await aceite.check();
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/criar-conta-aceite.png`, fullPage: true });
    await page.getByRole('button', { name: 'Criar conta da loja' }).click();
    await expect(page.getByRole('heading', { name: 'Confirme seu e-mail' })).toBeVisible();
  });

  await test.step('termos de uso e privacidade abrem sem login, já no texto final', async () => {
    const contexto = await browser.newContext({ viewport: page.viewportSize(), locale: 'pt-BR' });
    const anonima = await contexto.newPage();
    for (const [caminho, titulo, outro] of [['/termos', 'Termos de uso', 'Política de privacidade'], ['/privacidade', 'Política de privacidade', 'Termos de uso']] as const) {
      await anonima.goto(new URL(caminho, page.url()).toString());
      await expect(anonima).toHaveURL(new RegExp(`${caminho}$`));
      await expect(anonima.getByRole('heading', { level: 1, name: titulo })).toBeVisible();
      // texto final: sem faixa de rascunho nem trecho "A definir"
      await expect(anonima.locator('main')).not.toContainText('Rascunho');
      await expect(anonima.locator('main')).not.toContainText('A definir');
      await expect(anonima.locator('mark.a-definir')).toHaveCount(0);
      await expect(anonima.locator('main')).toContainText('GIVION Technology & Innovation');
      await expect(anonima.locator('main')).toContainText('suporte.givion@gmail.com');
      // regras do plano pago (C7): sem beta grátis; a Stripe aparece só nos termos
      // (a privacidade fala dos fornecedores por tipo, sem nomes)
      await expect(anonima.locator('main')).not.toContainText(/beta/i);
      if (caminho === '/termos') await expect(anonima.locator('main')).toContainText('Stripe');
      else for (const nome of ['Stripe', 'Supabase', 'Vercel', 'GitHub', 'Resend']) await expect(anonima.locator('main')).not.toContainText(nome);
      await expect(anonima.locator('.rodape-formulario').getByRole('link', { name: outro, exact: true })).toBeVisible();
      await semRolagemLateral(anonima);
      await anonima.screenshot({ path: `telas/${info.project.name}${caminho}.png`, fullPage: true });
    }
    await contexto.close();
  });

  await test.step('confirmar o e-mail e criar a loja', async () => {
    await aceitarLink(page, await linkDoEmail(dono), 'Confirmar e-mail');
    await expect(page.getByRole('heading', { name: 'Falta criar sua loja' })).toBeVisible();
    await pronta(page);
    await expect(page.getByRole('main').getByRole('img', { name: 'Givtec' })).toBeVisible();
    await expect(page.getByLabel('Nome da loja')).toHaveValue('Loja E2E');
    // o aceite do "Criar conta" veio junto no login: não pede de novo
    await expect(page.getByText(/^Você aceitou os Termos de uso e a Política de privacidade em \d{2}\/\d{2}\/\d{4}\.$/)).toBeVisible();
    await expect(page.getByRole('checkbox', { name: /Li e aceito/ })).toHaveCount(0);
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/concluir-cadastro.png`, fullPage: true });
    await page.getByRole('button', { name: 'Criar minha loja' }).click();
  });

  await test.step('loja nova já entra liberada no teste de 7 dias; quem administra pode recusar e aprovar de novo (C6)', async () => {
    // sem esperar aprovação: o sistema abre direto no Início
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { name: 'Bem-vindo, Dona' })).toBeVisible();
    // quem não administra não vê a tela das lojas
    expect((await page.goto('/aprovar-lojas'))?.status()).toBe(404);
    // quem administra recusa: a loja para de entrar
    const plataforma = await decidirLojaNaPlataforma(browser, dono, 'Recusar', page.viewportSize());
    await page.goto('/estoque');
    await expect(page).toHaveURL(/\/aguardando-liberacao$/);
    await expect(page.getByRole('heading', { name: 'Cadastro não aprovado' })).toBeVisible();
    await expect(page.getByRole('main').getByRole('img', { name: 'Givtec' })).toBeVisible();
    expect((await page.request.post('/api/busca', { data: { texto: 'iphone' } })).status()).toBe(401);
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/aguardando-liberacao.png`, fullPage: true });
    await semRolagemLateral(plataforma);
    await plataforma.screenshot({ path: `telas/${info.project.name}/aprovar-lojas.png`, fullPage: true });
    // aprova de novo: volta a entrar
    await decidirLojaNaPlataforma(browser, dono, 'Aprovar', page.viewportSize(), plataforma);
    await plataforma.context().close();
    await page.goto('/aguardando-liberacao');
    await expect(page).toHaveURL(/\/$/);
    // primeiro acesso: boas-vindas no lugar do "Bom dia" até a loja fazer os passos
    await expect(page.getByRole('heading', { name: 'Bem-vindo, Dona' })).toBeVisible();
    await expect(page.getByText(/^Sua loja já vem com dados de exemplo para você ver o sistema funcionando\. Faltam [56] passos para começar de verdade\.$/)).toBeVisible();
    await expect(page.getByText(/^Começar a usar · [01] de 6$/)).toBeVisible();
    await semRolagemLateral(page);
  });

  await test.step('Início: painel com a lista, sem pendência de exemplo, e passo que a loja não usa', async () => {
    await pronta(page);
    await expect(page.getByRole('heading', { name: 'Precisa de você hoje' })).toBeVisible();
    await expect(page.getByText('Nada pendente por agora.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Vendas de hoje' })).toBeVisible();
    await page.getByRole('button', { name: 'Ocultar valores' }).click();
    await expect(page.locator('.vendas-hoje-total')).toHaveText('R$ •••••');
    await page.reload();
    await pronta(page);
    await expect(page.locator('.vendas-hoje-total')).toHaveText('R$ •••••'); // lembra a escolha
    await page.getByRole('button', { name: 'Mostrar valores' }).click();
    await expect(page.locator('.vendas-hoje-total')).toHaveText('R$ 0');
    const titulo = page.getByRole('heading', { name: /^Começar a usar/ });
    const antes = await titulo.textContent();
    // todo passo pendente tem o seu "Fazer agora", não só o próximo
    await expect(page.getByRole('link', { name: 'Fazer agora: Formas de pagamento' })).toHaveAttribute('href', '/configuracoes/maquininhas');
    await expect(page.getByRole('link', { name: 'Fazer agora: Sua equipe' })).toHaveAttribute('href', '/configuracoes/equipe');
    await expect(page.getByRole('link', { name: 'Fazer agora: Sua equipe' })).toBeVisible();
    await page.getByRole('button', { name: /^Trabalho sozinho/ }).click();
    await expect(page.getByRole('button', { name: 'Desfazer: Sua equipe' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Fazer agora: Sua equipe' })).toHaveCount(0);
    await expect(titulo).not.toHaveText(antes!);
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/inicio-comecar.png`, fullPage: true });
    await page.goto('/configuracoes?aba=loja');
    await pronta(page);
    await page.getByText('Mostrar passos dispensados (1)').click();
    await page.getByRole('button', { name: 'Desfazer: Sua equipe' }).click();
    await expect(page.getByText('Mostrar passos dispensados (1)')).toHaveCount(0);
    await page.goto('/');
    await expect(titulo).toHaveText(antes!);
  });

  await test.step('loja nova vem com dados de exemplo, que saem num clique', async () => {
    // com a lista aberta, os exemplos ficam no "O que já vem pronto" (protótipo, tela 10)
    const pronto = page.getByRole('region', { name: 'O que já vem pronto' });
    await expect(pronto.getByText('Os 13 exemplos aparecem com a marca “Exemplo” e somem quando você apagar, aqui ou em Configurações.')).toBeVisible();
    await expect(pronto.getByText(/^\d+ modelos/)).toBeVisible();
    await expect(page.getByText('Faça uma venda de teste com os dados de exemplo.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Sua loja está com dados de exemplo' })).toHaveCount(0);
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/primeiro-acesso.png`, fullPage: true });
    await page.goto('/clientes');
    await expect(page.getByRole('link', { name: 'Ana Ribeiro (exemplo)' }).first()).toBeVisible();
    await page.goto('/estoque');
    await expect(page.locator('.selo-exemplo')).toHaveCount(4);
    await test.step('filtros e ordem do Estoque, com os 4 aparelhos de exemplo', async () => {
      const precos = page.locator('td[data-rotulo="Preço"]');
      const filtros = page.getByRole('button', { name: /^Filtros/ });
      const ligados = page.getByRole('group', { name: 'Filtros ligados' });
      const TODOS = ['R$ 1.699,00', 'R$ 2.799,00', 'R$ 3.699,00', 'R$ 7.499,00'];
      await pronta(page);
      await page.getByLabel('Ordem').selectOption({ label: 'Menor preço' });
      await expect(page).toHaveURL(/\/estoque\?ordem=menor_preco$/);
      await expect(precos).toHaveText(TODOS);
      await page.getByLabel('Ordem').selectOption({ label: 'Maior preço' });
      await expect(precos).toHaveText([...TODOS].reverse());

      // o botão conta antes de aplicar
      await filtros.click();
      await page.getByText('Seminovo', { exact: true }).first().click();
      await expect(page.getByRole('button', { name: 'Ver 2 aparelhos' })).toBeVisible();
      await page.getByText('Usado', { exact: true }).first().click();
      await expect(page.getByRole('button', { name: 'Ver 3 aparelhos' })).toBeVisible();
      await page.getByLabel('Preço até').fill('3.000,00');
      await expect(page.getByRole('button', { name: 'Ver 2 aparelhos' })).toBeVisible();
      await expect(precos).toHaveCount(4);
      // faixa trocada: explica e não aplica
      await page.getByLabel('Preço de').fill('5.000');
      await page.getByRole('button', { name: 'Ver aparelhos' }).click();
      await expect(page.getByText('O preço "De" está maior que o "Até". Confira os dois.')).toBeVisible();
      await page.getByLabel('Preço de').fill('');
      await page.getByRole('button', { name: 'Ver 2 aparelhos' }).click();
      await expect(precos).toHaveText(['R$ 2.799,00', 'R$ 1.699,00']);
      await expect(page).toHaveURL(/condicao=seminovo&condicao=usado&preco_ate=3000&ordem=maior_preco$/);
      await expect(filtros).toHaveText('Filtros · 3');
      await expect(page.getByLabel('Preço até')).toBeHidden(); // aplicou, o painel fecha
      await page.screenshot({ path: `telas/${info.project.name}/estoque-filtros-ligados.png`, fullPage: true });
      await semRolagemLateral(page);
      await fotoEscura(page, `telas/${info.project.name}/estoque-filtros-ligados-escuro.jpg`);

      // a etiqueta sai com um toque; recarregar mantém
      await ligados.getByRole('link', { name: 'Tirar o filtro Usado' }).click();
      await expect(precos).toHaveText(['R$ 2.799,00']);
      await page.reload();
      await pronta(page);
      await expect(precos).toHaveText(['R$ 2.799,00']);
      await filtros.click();
      await expect(page.getByLabel('Preço até')).toHaveValue('3.000,00');
      await page.getByLabel('Bateria a partir de (%)').fill('95');
      await expect(page.getByRole('button', { name: 'Nenhum aparelho' })).toBeVisible();
      await page.screenshot({ path: `telas/${info.project.name}/estoque-filtros-painel.png`, fullPage: true });
      await semRolagemLateral(page);
      await fotoEscura(page, `telas/${info.project.name}/estoque-filtros-painel-escuro.jpg`);
      await page.getByRole('button', { name: 'Nenhum aparelho' }).click();
      await expect(page.getByText('Nenhum aparelho com esses filtros')).toBeVisible();
      await page.getByRole('link', { name: 'Tirar os filtros' }).click();
      await expect(precos).toHaveCount(4);
      await expect(ligados).toHaveCount(0);

      // mais parado mostra os dias; não existe para quem já saiu do estoque
      await page.getByLabel('Ordem').selectOption({ label: 'Mais parado' });
      await expect(page.getByText('Entrou hoje')).toHaveCount(4);
      await page.goto('/estoque?situacao=vendido&ordem=parado');
      await expect(page.getByLabel('Ordem').locator('option')).toHaveText(['Mais novo', 'Menor preço', 'Maior preço']);
      expect((await page.request.post('/api/estoque/contagem', { data: { filtros: 'bateria=95' } })).status()).toBe(200);
    });
    await test.step('mudar o preço de vários aparelhos: escolher, mudar, conferir e salvar', async () => {
      const foto = (nome: string) => page.screenshot({ path: `telas/${info.project.name}/${nome}.png`, fullPage: true });
      const precos = page.locator('td[data-rotulo="Preço"]');
      const TODOS = ['R$ 1.699,00', 'R$ 2.799,00', 'R$ 3.699,00', 'R$ 7.499,00'];
      await page.goto('/estoque?ordem=menor_preco');
      await pronta(page);
      await foto('estoque-botao-mudar-precos');
      await page.getByRole('link', { name: 'Mudar preços' }).click();
      await expect(page).toHaveURL(/\/estoque\/precos\?ordem=menor_preco$/);
      await pronta(page);
      await page.getByRole('button', { name: 'Continuar' }).click();
      await expect(page.getByText('Escolha pelo menos um aparelho.')).toBeVisible();
      await page.getByRole('checkbox').nth(1).check();
      await page.getByRole('checkbox').nth(2).check();
      await expect(page.getByText('2 escolhidos')).toBeVisible();
      await foto('precos-1-escolher');
      await semRolagemLateral(page);
      await page.getByRole('checkbox', { name: 'Todos os 4 aparelhos' }).check();
      await expect(page.getByText('4 escolhidos')).toBeVisible();
      await page.getByRole('button', { name: 'Continuar' }).click();

      await expect(page.getByRole('heading', { name: 'Mudar preço de 4 aparelhos' })).toBeFocused();
      const valor = page.getByLabel('Quanto');
      await valor.fill('99.999');
      await page.getByRole('button', { name: 'Conferir' }).click();
      await expect(page.getByText('4 aparelhos ficariam com preço zero ou negativo.', { exact: false })).toBeVisible();
      await valor.fill('1.600,00');
      await foto('precos-2-mudar');
      await semRolagemLateral(page);
      await page.getByRole('button', { name: 'Conferir' }).click();

      await expect(page.getByRole('heading', { name: 'Confira antes de salvar' })).toBeFocused();
      await expect(page.getByText('abaixo do custo. Você pode salvar mesmo assim.', { exact: false })).toBeVisible();
      await expect(page.locator('.preco-linha strong')).toHaveCount(4);
      await foto('precos-3-conferir');
      await semRolagemLateral(page);
      await fotoEscura(page, `telas/${info.project.name}/precos-3-conferir-escuro.jpg`);
      await page.getByRole('button', { name: 'Voltar' }).click();
      await expect(valor).toHaveValue('1.600,00'); // voltar não perde o que foi digitado
      await page.getByRole('button', { name: 'Conferir' }).click();
      await page.getByRole('button', { name: 'Salvar 4 preços' }).click();
      await expect(page).toHaveURL(/\/estoque\?ordem=menor_preco&precos=4$/);
      await expect(page.getByText('4 preços salvos.', { exact: false })).toBeVisible();
      await expect(precos).toHaveText(['R$ 99,00', 'R$ 1.199,00', 'R$ 2.099,00', 'R$ 5.899,00']);

      // duas pessoas ao mesmo tempo: quem salva depois é avisado e nada muda
      const ateConferir = async (p: Page, tipo: string, quanto: string) => {
        await p.goto('/estoque/precos?ordem=menor_preco');
        await pronta(p);
        await p.getByRole('checkbox', { name: 'Todos os 4 aparelhos' }).check();
        await p.getByRole('button', { name: 'Continuar' }).click();
        await p.locator('label.pilula-radio', { hasText: tipo }).click();
        await p.getByLabel('Quanto').fill(quanto);
        await p.getByRole('button', { name: 'Conferir' }).click();
        await expect(p.getByRole('button', { name: 'Salvar 4 preços' })).toBeVisible();
      };
      await ateConferir(page, 'Baixar', '10,00');
      const outraAba = await page.context().newPage();
      await ateConferir(outraAba, 'Aumentar', '1.600,00');
      await outraAba.getByRole('button', { name: 'Salvar 4 preços' }).click();
      await expect(outraAba.getByText('4 preços salvos.', { exact: false })).toBeVisible();
      await outraAba.close();
      await page.getByRole('button', { name: 'Salvar 4 preços' }).click();
      // na barra fixa, à vista mesmo com a lista longa
      await expect(page.locator('.barra-precos').getByText('Nada foi salvo. Enquanto você conferia:', { exact: false })).toBeInViewport({ ratio: 1 });
      await foto('precos-4-desatualizado');
      await page.getByRole('button', { name: 'Atualizar a lista' }).click();
      await expect(page.locator('label .preco-linha')).toHaveText(TODOS);
      await page.goto('/estoque?ordem=menor_preco');
      await expect(precos).toHaveText(TODOS);
    });
    await page.goto('/estoque/produtos');
    await expect(page.getByRole('link', { name: 'Capinha iPhone 13 (exemplo)' })).toBeVisible();
    await semRolagemLateral(page);
    await page.goto('/');
    await pronta(page);
    await page.getByRole('button', { name: 'Apagar dados de exemplo' }).click();
    await expect(page.getByRole('alertdialog').getByText('Apagar os dados de exemplo?')).toBeVisible();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Apagar dados de exemplo' }).click();
    await expect(page.getByText('Dados de exemplo apagados. Agora a loja só tem o que é seu.')).toBeVisible();
    await expect(page.getByText(/exemplos aparecem com a marca/)).toHaveCount(0);
    await expect(page.getByText(/^Faltam [56] passos para começar de verdade\.$/)).toBeVisible();
    await page.goto('/clientes');
    await expect(page.getByRole('link', { name: 'Ana Ribeiro (exemplo)' })).toHaveCount(0);
  });

  await test.step('entrada de aparelhos', async () => {
    await page.goto('/estoque/entrada');
    await pronta(page);
    await semRolagemLateral(page);
    await page.getByLabel('Fornecedor').fill('Fornecedor E2E');
    await page.getByLabel('Frete e outros custos (R$)').fill('20,00');
    // melhoria 9: modelo em três toques (digita, capacidade e cor)
    const modelo = page.getByLabel('Modelo (catálogo)');
    await modelo.fill('iphone 13');
    await expect(page.locator('.lista-modelos button')).toHaveText(['iPhone 13', 'iPhone 13 mini', 'iPhone 13 Pro', 'iPhone 13 Pro Max']);
    await page.screenshot({ path: `telas/${info.project.name}/modelo-entrada-lista.png`, fullPage: true });
    await semRolagemLateral(page);
    await page.getByRole('button', { name: 'iPhone 13', exact: true }).click();
    const capacidades = page.getByRole('group', { name: 'Capacidade' });
    const cores = page.getByRole('group', { name: 'Cor', exact: true });
    await expect(capacidades.getByRole('button')).toHaveText(['128 GB', '256 GB', '512 GB', 'Outra']); // só as que existem
    await capacidades.getByRole('button', { name: '256 GB' }).click();
    await expect(capacidades.getByRole('button', { name: '256 GB' })).toHaveAttribute('aria-pressed', 'true');
    await page.screenshot({ path: `telas/${info.project.name}/modelo-entrada-opcoes.png`, fullPage: true });
    await semRolagemLateral(page);
    await fotoEscura(page, `telas/${info.project.name}/modelo-entrada-opcoes-escuro.jpg`);
    await cores.getByRole('button', { name: 'Estelar' }).click();
    await expect(modelo).toHaveValue('iPhone 13 256 GB Estelar');
    await expect(cores).toBeHidden();
    // trocar reabre com tudo marcado: mudar só a capacidade é um toque
    await page.getByRole('button', { name: 'Trocar o modelo: iPhone 13 256 GB Estelar' }).click();
    await expect(cores.getByRole('button', { name: 'Estelar' })).toHaveAttribute('aria-pressed', 'true');
    await capacidades.getByRole('button', { name: '128 GB' }).click();
    await expect(modelo).toHaveValue('iPhone 13 128 GB Estelar');
    await page.getByLabel('IMEI do aparelho 1').fill(imei);
    await page.getByLabel('Bateria (%)').fill('90');
    await page.getByLabel('Custo (R$)').fill('2.000,00');
    await expect(page.getByText('R$ 2.020,00').first()).toBeVisible(); // total da prévia
    // frete rateado na linha do aparelho, como no protótipo
    await expect(page.getByRole('cell', { name: 'R$ 20,00' })).toBeVisible();
    await page.getByLabel('Imprimir etiquetas ao salvar').check();
    // nenhuma opção vem marcada: sem dizer se já pagou, não salva
    await page.getByRole('button', { name: 'Salvar entrada' }).click();
    await expect(page.getByText('Diga se já pagou o fornecedor ou se é a prazo.')).toBeVisible();
    await page.getByRole('radio', { name: 'Pago agora' }).click();
    await page.getByLabel('Saiu de').selectOption({ label: 'Conta bancária' });
    await expect(page.getByText('o pagamento ao fornecedor, saindo de Conta bancária.')).toBeVisible();
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/estoque-entrada-pago.png`, fullPage: true });
    await page.getByRole('button', { name: 'Salvar entrada' }).click();
  });

  await test.step('etiquetas da entrada com código de barras do IMEI (abertas ao salvar)', async () => {
    await expect(page).toHaveURL(/\/etiquetas\?entrada=1$/);
    await expect(page.locator('.etq')).toHaveCount(1);
    await expect(page.locator('.etq')).toContainText('iPhone 13 128 GB Estelar');
    await expect(page.locator('.etq-barras svg')).toHaveCount(1);
    // modelo padrão Vitrine (60 × 40) com QR Code que abre a ficha
    await expect(page.locator('.etq-60x40 .etq-qr svg')).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Imprimir' })).toBeVisible();
    await page.goto('/estoque');
  });

  await test.step('etiquetas: modelo como no protótipo, prévia, imprimir teste, logo e lote com outro modelo', async () => {
    await page.goto('/estoque/etiquetas');
    await expect(page.getByRole('heading', { name: 'Etiquetas', level: 1 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Modelo: Vitrine' })).toBeVisible();
    const modelos = page.locator('.tabela-modelos-etiqueta');
    await expect(modelos.locator('tbody tr')).toHaveCount(3); // Vitrine, Interna e Acessórios
    await expect(modelos.getByRole('row', { name: /Vitrine/ })).toContainText('Padrão');
    // a prévia acompanha o que se marca, antes de salvar
    const previa = page.locator('.moldura-previa');
    await expect(previa.locator('.etq-60x40')).toHaveCount(1);
    await expect(previa.locator('.etq-qr svg')).toHaveCount(1);
    await page.locator('.pilula-marcar', { hasText: '100 × 50 mm' }).click();
    await expect(previa.locator('.etq-100x50')).toHaveCount(1);
    await page.locator('.pilula-marcar', { hasText: 'QR Code (abre a ficha)' }).click();
    await expect(previa.locator('.etq-qr')).toHaveCount(0);
    await page.locator('.pilula-marcar', { hasText: 'QR Code (abre a ficha)' }).click();
    // preço parcelado: sem maquininha padrão, o aviso diz o que fazer
    await page.locator('.pilula-marcar', { hasText: 'Preço parcelado' }).click();
    await expect(page.getByLabel('Parcelas do preço parcelado')).toHaveValue('10');
    await expect(page.getByRole('link', { name: 'Imprimir teste' })).toHaveAttribute('href', /tamanho=100x50.*campos=parcelado/);
    await semRolagemLateral(page);
    await page.getByRole('button', { name: 'Salvar modelo' }).click();
    await expect(page.getByText('Modelo salvo.')).toBeVisible();
    await page.reload();
    await expect(modelos.getByRole('row', { name: /Vitrine/ })).toContainText('100 × 50');

    // imprimir teste: uma etiqueta de exemplo no tamanho do modelo
    await page.goto('/etiquetas?teste=1&uso=aparelho&tamanho=50x25&campos=modelo&campos=qr');
    await expect(page.locator('.etq-50x25')).toHaveCount(1);
    await expect(page.locator('.etq-qr svg')).toHaveCount(1);

    // logo da loja: enviada pela tela de etiquetas e mostrada na prévia
    await page.goto('/estoque/etiquetas');
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
    await page.getByLabel(/Enviar a logo/).setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: png });
    await page.getByRole('button', { name: 'Guardar logo' }).click();
    await expect(page.getByText('Logo guardada.')).toBeVisible();
    await expect(page.getByRole('img', { name: 'Logo da loja' })).toBeVisible();
    await page.locator('.pilula-marcar', { hasText: 'Logo da loja' }).click();
    await expect(previa.locator('.etq-logo')).toHaveCount(1);

    // modelo novo para aparelhos e lote com ele (cópias por aparelho)
    await page.getByRole('link', { name: '+ Modelo para aparelhos' }).click();
    await expect(page.getByRole('heading', { name: 'Novo modelo para aparelhos' })).toBeVisible();
    await page.getByLabel('Nome do modelo').fill('Gaveta');
    await page.locator('.pilula-marcar', { hasText: '50 × 30 mm' }).click();
    await page.getByLabel('Cópias por aparelho').fill('2');
    await page.getByRole('button', { name: 'Salvar modelo' }).click();
    await expect(page.getByRole('heading', { name: 'Modelo: Gaveta' })).toBeVisible();
    await expect(page.getByText('Modelo salvo.')).toBeVisible();
    await page.locator('select[name="modelo"]').selectOption({ label: 'Gaveta · 50 × 30 mm' });
    await page.locator('input[name="a"]').first().check();
    await page.getByRole('button', { name: 'Ver etiquetas para imprimir' }).click();
    await expect(page.locator('.etq-50x30')).toHaveCount(2);
    await page.goto('/estoque');
  });

  await test.step('buscar pelo IMEI e abrir a ficha', async () => {
    await page.getByLabel('Buscar no estoque').fill(imei.slice(-6));
    await page.getByRole('button', { name: 'Buscar' }).click();
    await expect(page).toHaveURL(/busca=/);
    const link = page.getByRole('link', { name: 'iPhone 13 128 GB Estelar' });
    await expect(link).toHaveCount(1);
    await link.click();
    await expect(page.getByRole('heading', { name: 'iPhone 13 128 GB Estelar' })).toBeVisible();
    await expect(page.getByLabel(`IMEI ${imei}`)).toBeVisible();
    await expect(page.getByText('Entrada EN 000001 · compra do fornecedor Fornecedor E2E')).toBeVisible();
    await semRolagemLateral(page);
  });

  await test.step('dados da loja com CNPJ alfanumérico', async () => {
    await page.goto('/configuracoes');
    await pronta(page);
    // abas como no protótipo; a da loja guarda dados, Pix, pós-venda e passos dispensados
    await expect(page.getByRole('link', { name: 'Usuários e permissões' })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('heading', { name: 'Perfil: Dono' })).toBeVisible();
    await page.getByRole('link', { name: 'Vendedor ·', exact: false }).click();
    await expect(page.getByRole('heading', { name: 'Perfil: Vendedor' })).toBeVisible();
    await expect(page.locator('.permissoes-perfil li').filter({ hasText: 'Ver custo e lucro' })).toContainText('Bloqueado');
    // perfil novo e mudar permissões; o próprio perfil (Dono) não se edita
    await page.getByRole('link', { name: '+ Novo perfil' }).click();
    await page.getByLabel('Nome do perfil').fill('Caixa');
    await page.getByLabel('Ver o Início').check();
    await page.getByLabel('Vender', { exact: true }).check();
    await page.getByRole('button', { name: 'Criar perfil' }).click();
    await expect(page.getByRole('heading', { name: 'Perfil: Caixa' })).toBeVisible();
    await expect(page.getByText('Perfil criado.')).toBeVisible();
    await page.getByRole('link', { name: 'Editar permissões' }).click();
    await page.getByLabel('Ver vendas').check();
    await page.getByRole('button', { name: 'Salvar permissões' }).click();
    await expect(page.getByText('Perfil salvo.')).toBeVisible();
    await expect(page.locator('.permissoes-perfil li').filter({ hasText: 'Ver vendas' })).toContainText('Sim');
    await page.getByRole('link', { name: 'Dono ·', exact: false }).click();
    await expect(page.getByText('Este é o seu perfil', { exact: false })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Editar permissões' })).toHaveCount(0);
    await semRolagemLateral(page);
    await page.getByRole('link', { name: 'Loja', exact: true }).click();
    await expect(page).toHaveURL(/aba=loja/);
    await pronta(page);
    // a logo enviada nas etiquetas aparece também aqui, com o mesmo quadro
    await expect(page.getByRole('img', { name: 'Logo da loja' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Remover logo' })).toBeVisible();
    // trocar a logo por aqui: uma imagem de verdade (240 × 80), desenhada no navegador
    const logoGrande = Buffer.from(await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 240; c.height = 80;
      const g = c.getContext('2d')!;
      g.fillStyle = '#fff'; g.fillRect(0, 0, 240, 80);
      g.fillStyle = '#111'; g.font = 'bold 34px sans-serif'; g.fillText('LOJA E2E', 20, 52);
      return c.toDataURL('image/png').split(',')[1]!;
    }), 'base64');
    await page.getByLabel(/Trocar a logo/).setInputFiles({ name: 'logo-loja.png', mimeType: 'image/png', buffer: logoGrande });
    await page.getByRole('button', { name: 'Guardar logo' }).click();
    await expect(page.getByText('Logo guardada.')).toBeVisible();
    await expect.poll(() => page.getByRole('img', { name: 'Logo da loja' }).evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(240);
    await page.getByLabel('CNPJ').fill('12.ABC.345/01DE-35');
    await page.getByRole('button', { name: 'Salvar dados da loja' }).click();
    await expect(page.getByText('Dados da loja salvos.')).toBeVisible();
    await semRolagemLateral(page);
  });

  await test.step('lista editável: novo motivo de baixa', async () => {
    await page.getByRole('link', { name: 'Listas e numeração' }).click();
    await expect(page).toHaveURL(/aba=listas/);
    await pronta(page);
    // listas em pílulas como no protótipo, com a lista nova de etiquetas de aparelho
    const motivos = page.locator('.lista-editavel').filter({ has: page.getByRole('heading', { name: 'Motivos de baixa' }) });
    await expect(page.locator('.lista-editavel').filter({ has: page.getByRole('heading', { name: 'Etiquetas de aparelho' }) })).toContainText('Vitrine');
    await page.getByRole('button', { name: 'Adicionar em Motivos de baixa' }).click();
    await page.getByLabel('Novo item em Motivos de baixa').fill('Garantia do fornecedor');
    await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
    await expect(page.getByText('"Garantia do fornecedor" adicionado.')).toBeVisible();
    await expect(motivos.getByText('Garantia do fornecedor', { exact: true })).toBeVisible();
    await motivos.getByRole('button', { name: 'Desativar Garantia do fornecedor' }).click();
    await motivos.getByText('Desativados (1)').click();
    await motivos.getByRole('button', { name: 'Reativar Garantia do fornecedor' }).click();
    await expect(motivos.getByRole('button', { name: 'Desativar Garantia do fornecedor' })).toBeVisible();
    await semRolagemLateral(page);
  });

  await test.step('convidar a vendedora', async () => {
    await page.goto('/configuracoes/equipe');
    await pronta(page);
    await page.getByLabel('Nome').fill('Vendedora E2E');
    await page.getByLabel('E-mail').fill(vendedora);
    await page.getByLabel('Perfil').selectOption({ label: 'Vendedor' });
    await page.getByRole('button', { name: 'Enviar convite' }).click();
    await expect(page.getByText(`Convite enviado para ${vendedora}.`)).toBeVisible();
    await expect(page.getByText('Convite enviado', { exact: true })).toBeVisible();
    await semRolagemLateral(page);
  });

  await test.step('a vendedora aceita, cria a senha e só vê o que pode', async () => {
    const contexto = await browser.newContext({ viewport: page.viewportSize(), locale: 'pt-BR' });
    const outra = await contexto.newPage();
    const convite = await linkDoEmail(vendedora);
    // abrir o link não gasta o convite: dá para olhar a tela antes de aceitar
    await outra.goto(convite);
    await expect(outra.getByRole('heading', { name: 'Você foi convidado' })).toBeVisible();
    await expect(outra.getByRole('main').getByRole('img', { name: 'Givtec' })).toBeVisible();
    await outra.screenshot({ path: `telas/${info.project.name}/aceitar-convite.png`, fullPage: true });
    await aceitarLink(outra, convite, 'Aceitar convite');
    await expect(outra.getByRole('heading', { name: 'Bem-vindo à Loja E2E' })).toBeVisible();
    await pronta(outra);
    await expect(outra.getByRole('main').getByRole('img', { name: 'Givtec' })).toBeVisible();
    const senha = outra.getByLabel('Senha', { exact: true });
    const repetida = outra.getByLabel('Repita a senha');
    const salvar = outra.getByRole('button', { name: 'Salvar senha e entrar' });
    await outra.screenshot({ path: `telas/${info.project.name}/criar-senha.png`, fullPage: true });
    // um olho em cada campo
    await senha.fill(SENHA);
    await repetida.fill(`${SENHA}4`);
    await outra.getByRole('button', { name: 'Mostrar a senha', exact: true }).click();
    await expect(senha).toHaveAttribute('type', 'text');
    await expect(repetida).toHaveAttribute('type', 'password');
    await outra.getByRole('button', { name: 'Mostrar a senha repetida' }).click();
    await expect(repetida).toHaveAttribute('type', 'text');
    // o erro não apaga as senhas, aparece no campo a corrigir e leva o cursor até ele
    await salvar.click();
    await expect(outra.getByText('As duas senhas não são iguais. Digite de novo.')).toBeVisible();
    await expect(senha).toHaveValue(SENHA);
    await expect(repetida).toHaveValue(`${SENHA}4`);
    await expect(repetida).toBeFocused();
    await semRolagemLateral(outra);
    await outra.screenshot({ path: `telas/${info.project.name}/criar-senha-erro.png`, fullPage: true });
    await senha.fill(SENHA_VAZADA);
    await repetida.fill(SENHA_VAZADA);
    await salvar.click();
    await expect(outra.getByText(MENSAGEM_VAZADA)).toBeVisible();
    await expect(senha).toHaveValue(SENHA_VAZADA);
    await expect(senha).toBeFocused();
    await senha.fill(SENHA);
    await repetida.fill(SENHA);
    await salvar.click();
    await expect(outra.getByRole('heading', { name: 'Bem-vindo, Vendedora' })).toBeVisible();
    await expect(outra.getByRole('link', { name: 'Configurações' })).toHaveCount(0);
    // sem ver faturamento nem lucro: só a quantidade de vendas; sem o mês e sem dispensar passo
    await expect(outra.getByRole('heading', { name: 'Vendas de hoje' })).toBeVisible();
    await expect(outra.getByText('Lucro', { exact: true })).toHaveCount(0);
    await expect(outra.getByText('Margem média')).toHaveCount(0);
    await expect(outra.getByRole('heading', { name: /até agora$/ })).toHaveCount(0);
    await expect(outra.getByRole('button', { name: /^Trabalho sozinho/ })).toHaveCount(0);
    await outra.goto('/configuracoes');
    await expect(outra.getByRole('heading', { name: 'Sem acesso a esta tela' })).toBeVisible();
    await outra.goto('/estoque');
    await expect(outra.getByRole('link', { name: 'iPhone 13 128 GB Estelar' })).toHaveCount(1);
    // celular: a dica da lista curta não promete custo a quem não pode ver
    if ((page.viewportSize()?.width ?? 1280) < 900) {
      await expect(outra.getByText('Toque no aparelho para ver o fornecedor e o histórico.')).toBeVisible();
      await expect(outra.locator('.dica-lista')).not.toContainText('custo');
    }
    // mudar preços: só quem edita o estoque
    await expect(outra.getByRole('link', { name: 'Mudar preços' })).toHaveCount(0);
    await outra.goto('/estoque/precos');
    await expect(outra.getByRole('heading', { name: 'Sem acesso a esta tela' })).toBeVisible();
    await outra.goto('/estoque');
    // vendedor não vê custo nem margem
    await expect(outra.getByRole('button', { name: /Mostrar custo/ })).toHaveCount(0);
    // exportar todos os dados (B4): só quem tem "Exportar dados" (por padrão, só o Dono)
    const exportar = await outra.request.get('/configuracoes/exportar');
    expect(exportar.status()).toBe(403);
    expect(await exportar.text()).toContain('Peça ao dono da loja para liberar');
    await semRolagemLateral(outra);
    await contexto.close();
  });

  await test.step('estoque com markup e margem; marcador na ficha e na busca', async () => {
    await page.goto('/estoque');
    await expect(page.getByText('Markup médio')).toBeVisible();
    await expect(page.locator('th', { hasText: 'Markup' })).toBeAttached(); // no celular o cabeçalho da tabela fica escondido
    await expect(page.getByRole('link', { name: 'Importar planilha' })).toHaveAttribute('href', '/estoque/entrada?importar=1');
    await page.screenshot({ path: `telas/${info.project.name}/estoque-lista.png`, fullPage: true });
    // lista curta abaixo de 900 px (2 linhas por aparelho); no computador, a tabela inteira
    const curta = (page.viewportSize()?.width ?? 1280) < 900;
    const aparelho = page.getByRole('row').filter({ hasText: 'iPhone 13 128 GB Estelar' });
    const celula = (rotulo: string) => aparelho.locator(`td[data-rotulo="${rotulo}"]`);
    for (const r of ['Aparelho', 'IMEI', 'Condição', 'Bateria', 'Preço', 'Situação']) await expect(celula(r), r).toBeVisible();
    for (const r of ['Fornecedor', 'Custo', 'Markup', 'Margem']) await expect(celula(r), r).toBeVisible({ visible: !curta });
    await expect(page.getByRole('columnheader', { name: 'Fornecedor' })).toBeVisible({ visible: !curta });
    await expect(page.getByText('Toque no aparelho para ver fornecedor, custo e margem.')).toBeVisible({ visible: curta });
    await expect(aparelho.getByLabel(`IMEI ${imei}`)).toBeVisible();
    await expect(aparelho.getByText(`final ${imei.slice(-4)}`, { exact: true })).toBeVisible({ visible: curta });
    if (curta) {
      const linha = (await aparelho.boundingBox())!;
      expect(linha.height).toBeGreaterThanOrEqual(44);
      expect(linha.height).toBeLessThan(100); // antes passava de 300
      // a linha inteira abre a ficha, e o que saiu da lista está lá
      // (o link cobre a linha: por isso o toque vai na posição, sem exigir que a célula receba)
      await celula('Situação').evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await celula('Situação').click({ force: true });
      await pronta(page);
      const valores = page.getByRole('region', { name: 'Valores' });
      await expect(valores.getByText('Fornecedor E2E')).toBeVisible();
      await expect(valores.getByText('R$ 2.020,00')).toBeHidden(); // custo continua oculto até tocar em Mostrar
      await page.getByRole('button', { name: 'Mostrar custo e lucro' }).click();
      await expect(valores.getByText('R$ 2.020,00')).toBeVisible();
      await expect(valores.getByText('Margem', { exact: true })).toBeVisible();
      await page.goto('/estoque');
    }
    await page.getByRole('link', { name: 'iPhone 13 128 GB Estelar' }).click();
    await pronta(page);
    await page.getByRole('button', { name: '+ Adicionar' }).click();
    await page.getByLabel('Novo marcador').fill('Bateria trocada');
    await page.getByRole('button', { name: 'Incluir' }).click();
    await expect(page.getByRole('button', { name: 'Tirar o marcador Bateria trocada' })).toBeVisible();
    await areaDeToque(page.getByRole('button', { name: 'Tirar o marcador Bateria trocada' }), 28);
    await page.locator('.marcadores').getByRole('button', { name: 'Fechar', exact: true }).click();
    await areaDeToque(page.locator('.marcadores').getByRole('button', { name: '+ Adicionar' }));
    await expect(page.getByRole('link', { name: 'Nova venda com este aparelho' })).toHaveAttribute('href', /\/vender\?aparelho=/);
    await page.screenshot({ path: `telas/${info.project.name}/estoque-ficha.png`, fullPage: true });
    await page.goto('/estoque?busca=bateria+trocada');
    await expect(page.getByRole('link', { name: 'iPhone 13 128 GB Estelar' })).toHaveCount(1);
    await expect(page.locator('.marcadores-linha')).toContainText('Bateria trocada');
    await semRolagemLateral(page);
  });

  await test.step('estados e mensagens (tela 23): busca sem resultado e preço com Desfazer', async () => {
    await page.goto('/estoque?busca=iPhone+17+Air');
    await pronta(page);
    await expect(page.getByText('Nenhum aparelho com “iPhone 17 Air”')).toBeVisible();
    await expect(page.getByText(/Confira o nome ou bipe o IMEI\. Se o aparelho acabou de chegar, faça a entrada\./)).toBeVisible();
    await expect(page.getByRole('main').getByRole('link', { name: 'Fazer entrada' })).toHaveAttribute('href', '/estoque/entrada');
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/estados-busca-sem-resultado.png`, fullPage: true });
    await page.getByRole('link', { name: 'Limpar busca' }).click();
    await pronta(page);
    await page.getByRole('link', { name: 'iPhone 13 128 GB Estelar' }).click();
    await pronta(page);
    const preco = page.getByLabel('Preço de venda (R$)');
    const antes = await preco.inputValue();
    await preco.fill('3.999,00');
    await page.getByRole('button', { name: 'Salvar preço' }).click();
    const aviso = page.locator('.aviso-feito');
    await expect(aviso).toContainText('Preço salvo: R$ 3.999,00.');
    await page.screenshot({ path: `telas/${info.project.name}/estados-desfazer.png` });
    await aviso.getByRole('button', { name: 'Desfazer' }).click();
    await expect(aviso).toContainText('Preço anterior de volta');
    await expect(preco).toHaveValue(antes);
  });

  await test.step('baixa com o motivo novo da lista da loja', async () => {
    await page.goto('/estoque');
    await page.getByRole('link', { name: 'iPhone 13 128 GB Estelar' }).click();
    await pronta(page);
    await page.locator('label.pilula-radio', { hasText: 'Garantia do fornecedor' }).click();
    await expect(page.getByLabel('Garantia do fornecedor')).toBeChecked();
    await page.getByLabel('Observação').fill('voltou para troca');
    // confirmação só para o que não volta (tela 23): a janela diz o aparelho e quem pode estornar
    await page.getByRole('button', { name: 'Registrar baixa' }).click();
    await expect(page.getByRole('alertdialog').getByText('só quem pode estornar a baixa')).toBeVisible();
    await page.screenshot({ path: `telas/${info.project.name}/confirmar-baixa.png` });
    await page.getByRole('alertdialog').getByRole('button', { name: 'Registrar baixa' }).click();
    await expect(page.locator('.faixa-aparelho')).toContainText('Baixado');
    await expect(page.getByText('Motivo da baixa: Garantia do fornecedor: voltou para troca')).toBeVisible();
    await semRolagemLateral(page);
  });

  await test.step('estornar baixa: o Dono devolve ao estoque com motivo, como movimentação nova', async () => {
    const estorno = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Estornar baixa' }) });
    await expect(estorno).toBeVisible();
    // sem motivo não abre a confirmação
    await estorno.getByRole('button', { name: 'Estornar baixa' }).click();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await page.getByLabel('Motivo do estorno').fill('Achado no balcão, baixa por engano');
    await estorno.getByRole('button', { name: 'Estornar baixa' }).click();
    await expect(page.getByRole('alertdialog').getByText('volta ao estoque como "Em revisão"')).toBeVisible();
    await page.screenshot({ path: `telas/${info.project.name}/confirmar-estorno-baixa.png` });
    await page.getByRole('alertdialog').getByRole('button', { name: 'Estornar baixa' }).click();
    await expect(page.locator('.faixa-aparelho')).toContainText('Em revisão');
    await expect(page.getByText('Baixa estornada → Em revisão · Achado no balcão, baixa por engano')).toBeVisible();
    await expect(page.getByText('Garantia do fornecedor: voltou para troca').first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Estornar baixa' })).toHaveCount(0);
    await page.screenshot({ path: `telas/${info.project.name}/estorno-baixa.png`, fullPage: true });
    await semRolagemLateral(page);
    // baixa de novo (o inventário adiante confere um aparelho baixado bipado na loja)
    await page.locator('label.pilula-radio', { hasText: 'Perda' }).click();
    await page.getByRole('button', { name: 'Registrar baixa' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Registrar baixa' }).click();
    await expect(page.locator('.faixa-aparelho')).toContainText('Baixado');
    await expect(page.getByText('Situação: Em revisão → Baixado · Perda')).toBeVisible();
  });

  await test.step('acessório por quantidade: cadastro, baixa, contagem e alerta de mínimo', async () => {
    await page.goto('/estoque/produtos');
    await expect(page.getByText('Nenhum produto ainda', { exact: true })).toBeVisible();
    await expect(page.getByRole('main').getByRole('link', { name: 'Importar planilha' }).last()).toBeVisible();
    await page.getByRole('link', { name: 'Novo produto' }).first().click();
    await pronta(page);
    await page.getByLabel('Nome').fill('Capinha iPhone 13');
    await page.getByLabel('Código de barras').fill('7891234567895');
    await page.getByLabel('Preço de venda (R$)').fill('49,90');
    await page.getByLabel('Estoque mínimo').fill('6');
    await page.getByLabel('Quantidade', { exact: true }).fill('10');
    // erro do servidor não apaga o que foi digitado (o React 19 limparia o formulário)
    await page.getByRole('button', { name: 'Cadastrar produto' }).click();
    await expect(page.getByText('Informe o custo de cada unidade.')).toBeVisible();
    await expect(page.getByLabel('Nome')).toHaveValue('Capinha iPhone 13');
    await expect(page.getByLabel('Código de barras')).toHaveValue('7891234567895');
    await expect(page.getByLabel('Quantidade', { exact: true })).toHaveValue('10');
    await page.getByLabel('Custo de cada unidade (R$)').fill('10,00');
    await page.getByRole('button', { name: 'Cadastrar produto' }).click();
    await expect(page.getByRole('heading', { name: 'Capinha iPhone 13' })).toBeVisible();
    await expect(page.getByText('Saldo: 10')).toBeVisible();
    await semRolagemLateral(page);
    await pronta(page);

    await page.getByRole('button', { name: 'Dar baixa (saiu sem venda)' }).click();
    await page.getByLabel('Quantidade para baixar').fill('2');
    await page.getByLabel('Perda').check();
    await page.getByRole('button', { name: 'Registrar baixa' }).click();
    await expect(page.getByText('Baixa de 2 registrada.')).toBeVisible();
    await expect(page.getByText('Saldo: 8')).toBeVisible();

    await page.getByLabel('Quantos há de fato').fill('5');
    await page.getByRole('button', { name: 'Ajustar saldo' }).click();
    await expect(page.getByText('Saldo ajustado para 5 (-3).')).toBeVisible();
    await expect(page.getByText('Abaixo do mínimo (6)')).toBeVisible();

    await page.getByRole('link', { name: 'Imprimir etiquetas (5)' }).click();
    await expect(page.locator('.etq')).toHaveCount(5);
    await expect(page.locator('.etq').first()).toContainText('7891234567895');

    await page.goto('/estoque/produtos?abaixo=1');
    await expect(page.getByRole('link', { name: 'Capinha iPhone 13' })).toBeVisible();
    await page.goto('/estoque/produtos?busca=7891234567895');
    await expect(page.getByRole('link', { name: 'Capinha iPhone 13' })).toBeVisible();
    await semRolagemLateral(page);
  });

  await test.step('outro produto: caixa de som com categoria da lista da loja', async () => {
    await page.goto('/estoque');
    await page.getByRole('link', { name: 'Novo produto' }).first().click();
    await pronta(page);
    await page.getByLabel('Nome').fill('Caixa de som JBL Go 3');
    await page.getByLabel('Tipo', { exact: true }).selectOption('outro');
    await page.getByLabel('Categoria (opcional)').fill('Fones e caixas de som');
    await page.getByLabel('Preço de venda (R$)').fill('249,00');
    await page.getByRole('button', { name: 'Cadastrar produto' }).click();
    await expect(page.getByRole('heading', { name: 'Caixa de som JBL Go 3' })).toBeVisible();
    await page.goto('/estoque/produtos?categoria=outro');
    await expect(page.getByRole('link', { name: 'Caixa de som JBL Go 3' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Capinha iPhone 13' })).toHaveCount(0);
    await expect(page.getByRole('row', { name: /Caixa de som JBL Go 3/ })).toContainText('Fones e caixas de som');
    await page.goto('/configuracoes?aba=listas');
    await expect(page.locator('.lista-editavel').filter({ has: page.getByRole('heading', { name: 'Categorias de produto' }) })).toContainText('Mobilidade elétrica');
  });

  await test.step('inventário: bipar, desfazer, conferir o resultado e ajustar o saldo', async () => {
    await page.goto('/estoque');
    await page.getByRole('link', { name: 'Inventário', exact: true }).click();
    await page.getByRole('button', { name: 'Começar inventário' }).click();
    await expect(page.getByRole('heading', { level: 1, name: /^Inventário/ })).toBeVisible();
    const computador = (page.viewportSize()?.width ?? 1280) >= 900;
    await pronta(page);
    const codigo = page.getByLabel('IMEI, número de série ou código do acessório');

    await codigo.fill(imei);
    await codigo.press('Enter');
    await expect(page.locator('.retorno-bipe')).toContainText('não deveria estar na loja');

    await codigo.fill('7891234567895');
    await page.getByLabel('Qtd. (acessório)').fill('4');
    await codigo.press('Enter');
    await expect(page.locator('.retorno-bipe')).toContainText('Capinha iPhone 13: 4 contados até agora.');

    await codigo.fill('nao-existe-1');
    await codigo.press('Enter');
    await expect(page.locator('.retorno-bipe')).toContainText('Código NAO-EXISTE-1 não encontrado');
    await page.getByRole('button', { name: /Desfazer leitura de .*NAO-EXISTE-1/ }).click();
    await expect(page.getByRole('button', { name: /Desfazer leitura de .*NAO-EXISTE-1/ })).toHaveCount(0);
    // como no protótipo: tabela com os cartões no computador; "Precisa de atenção" no celular
    if (computador) {
      await expect(page.getByRole('row', { name: /Bipado, mas consta baixado/ })).toBeVisible();
      await expect(page.locator('.cartoes-inventario')).toContainText('1 consta baixado');
      await expect(page.getByRole('link', { name: 'Pausar' })).toBeVisible();
    } else {
      await expect(page.getByText('aparelhos bipados')).toBeVisible();
      await expect(page.locator('.lista-atencao')).toContainText('Consta baixado');
    }
    const planilha = await page.request.get(`${page.url()}/planilha`);
    expect(planilha.ok()).toBeTruthy();
    expect(await planilha.text()).toContain('Modelo;IMEI ou série;No sistema;Na contagem');
    await semRolagemLateral(page);
    await pronta(page);
    await page.screenshot({ path: `telas/${info.project.name}/inventario-contagem.png`, fullPage: true });

    await page.getByRole('link', { name: computador ? 'Concluir e ajustar' : 'Concluir inventário' }).click();
    await expect(page.getByRole('heading', { name: 'Resultado do inventário' })).toBeVisible();
    const linha = page.getByRole('row', { name: /Capinha iPhone 13/ });
    await expect(linha).toContainText('5');
    await expect(linha).toContainText('-1');
    await semRolagemLateral(page);
    await pronta(page);
    await page.getByRole('button', { name: 'Concluir inventário' }).click();
    await expect(page.getByRole('heading', { name: 'Inventário concluído' })).toBeVisible();

    await page.goto('/estoque/produtos?busca=7891234567895');
    await page.getByRole('link', { name: 'Capinha iPhone 13' }).click();
    await expect(page.getByText('Saldo: 4')).toBeVisible();
  });

  await test.step('importar aparelhos de planilha: colunas, modelo escolhido uma vez e lembrado', async () => {
    const [a, b, c] = [imeiAleatorio(), imeiAleatorio(), imeiAleatorio()];
    await page.goto('/estoque/entrada');
    await pronta(page);
    await page.getByRole('button', { name: 'Cadastrar estoque que já tenho' }).click();
    await page.getByRole('button', { name: 'Importar de uma planilha (Excel ou CSV)' }).click();
    // arquivo CSV como o Excel salva em português (ponto e vírgula), com título antes do cabeçalho
    await page.getByLabel('Arquivo da planilha (.xlsx ou .csv)').setInputFiles({
      name: 'fornecedor.csv', mimeType: 'text/csv',
      buffer: Buffer.from(`Lista de novembro;;;\nAparelho;GB;Cor;IMEI;Valor\niPhone 13;128;Estelar;${a};2.100,00\niPhone 13;128;Midnight;${b};2.200,00\nTotal;;;;4.300,00\n`),
    });
    await expect(page.getByRole('heading', { name: '1. Colunas' })).toBeVisible();
    await expect(page.getByLabel('O que é a coluna “IMEI”')).toHaveValue('imei');
    await expect(page.getByLabel('O que é a coluna “Valor”')).toHaveValue('custo');
    await expect(page.getByText('Sem IMEI e sem modelo reconhecido, ficam de fora: linha 5.')).toBeVisible();
    // conferência: o modelo fora do catálogo fica em "Revisar" até ser escolhido
    await expect(page.getByRole('heading', { name: '2. Conferência' })).toBeVisible();
    const conferencia = page.locator('.tabela-conferencia');
    await expect(conferencia.getByText('Revisar')).toHaveCount(1);
    await expect(page.getByText('1 linha precisa de atenção', { exact: false })).toBeVisible();
    await page.screenshot({ path: `telas/${info.project.name}/estoque-importar.png`, fullPage: true });
    await page.getByLabel('“iPhone 13 128 GB Midnight” (1 aparelho)').fill('iPhone 13 128 GB Meia-noite');
    await expect(page.getByText('2 aparelhos prontos para a entrada.')).toBeVisible();
    await expect(conferencia.getByText('ok', { exact: true })).toHaveCount(2);
    await expect(conferencia.getByText('Revisar')).toHaveCount(0);
    await semRolagemLateral(page);
    await page.getByRole('button', { name: 'Adicionar 2 aparelhos à entrada' }).click();
    await expect(page.locator('#modelo-0')).toHaveValue('iPhone 13 128 GB Estelar');
    await expect(page.locator('#modelo-1')).toHaveValue('iPhone 13 128 GB Meia-noite');
    await expect(page.locator('#imei-1')).toHaveValue(b);
    await expect(page.locator('#custo-1')).toHaveValue('2.200,00');
    await page.getByRole('button', { name: 'Salvar entrada' }).click();
    await expect(page).toHaveURL(/\/estoque\?entrada=2$/);
    await expect(page.getByText(/Entrada EN \d+ salva/)).toBeVisible();

    // fotos do aparelho: vão reduzidas para o bucket privado e voltam por link assinado
    await page.getByLabel('Buscar no estoque').fill(b);
    await page.getByRole('button', { name: 'Buscar' }).click();
    await page.getByRole('link', { name: 'iPhone 13 128 GB Meia-noite' }).click();
    await expect(page.getByText('Nenhuma foto.', { exact: false })).toBeVisible();
    await pronta(page);
    await page.locator('#nova-foto').setInputFiles({ name: 'tela.png', mimeType: 'image/png', buffer: PNG_2X2 });
    await expect(page.getByRole('status').filter({ hasText: 'Foto guardada.' })).toBeVisible();
    const foto = page.getByRole('img', { name: 'Foto 1 do aparelho' });
    await expect(foto).toBeVisible();
    await expect.poll(() => foto.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBeGreaterThan(0);
    await expect(page.getByText('1 de 10')).toBeVisible();
    await semRolagemLateral(page);
    await page.getByRole('button', { name: 'Remover foto 1' }).click();
    await expect(page.getByText('Nenhuma foto.', { exact: false })).toBeVisible();

    // segunda planilha do mesmo fornecedor, colada: colunas e modelo já lembrados
    await page.goto('/estoque/entrada');
    await pronta(page);
    await page.getByRole('button', { name: 'Cadastrar estoque que já tenho' }).click();
    await page.getByRole('button', { name: 'Importar de uma planilha (Excel ou CSV)' }).click();
    await page.getByLabel('Ou cole as células copiadas da planilha').fill(`Aparelho\tGB\tCor\tIMEI\tValor\niPhone 13\t128\tMidnight\t${c}\t2.250,00`);
    await page.getByRole('button', { name: 'Ler células coladas' }).click();
    await expect(page.getByText('1 aparelho pronto para a entrada.')).toBeVisible();
    await expect(page.getByText('Modelos que não achei no catálogo')).toHaveCount(0);
    await page.getByRole('button', { name: 'Adicionar 1 aparelho à entrada' }).click();
    await expect(page.locator('#modelo-0')).toHaveValue('iPhone 13 128 GB Meia-noite');
    // a linha da planilha também fica no rascunho; "Começar do zero" apaga
    await expect(page.getByText(/^Rascunho salvo neste aparelho às \d{2}:\d{2}$/)).toBeVisible();
    await page.reload();
    await pronta(page);
    await expect(page.getByRole('region', { name: 'Continuamos de onde você parou' })).toContainText(/1 aparelho digitado hoje às \d{2}:\d{2}\./);
    await expect(page.locator('#modelo-0')).toHaveValue('iPhone 13 128 GB Meia-noite');
    await expect(page.locator('#imei-0')).toHaveValue(c);
    await expect(page.locator('#custo-0')).toHaveValue('2.250,00');
    await page.getByRole('button', { name: 'Começar do zero' }).click();
    await expect(page.locator('#modelo-0')).toHaveValue('');
    await expect(page.locator('#imei-0')).toHaveValue('');
    await expect(page.getByText(/Rascunho salvo neste aparelho/)).toHaveCount(0);
    await page.reload();
    await pronta(page);
    await expect(page.getByRole('heading', { name: 'Continuamos de onde você parou' })).toHaveCount(0);
    await expect(page.locator('#imei-0')).toHaveValue('');
  });

  await test.step('importar acessórios de planilha: problema por linha, depois novo e entrada no que já existe', async () => {
    await page.goto('/estoque/produtos');
    await page.getByRole('link', { name: 'Importar planilha' }).click();
    await expect(page.getByRole('heading', { name: 'Importar acessórios e peças' })).toBeVisible();
    await pronta(page);
    const arquivo = (cabo: string) => ({
      name: 'estoque.csv', mimeType: 'text/csv',
      buffer: Buffer.from(`Código;Produto;Qtd;Custo;Preço\n7891234567895;Capinha iPhone 13;6;12,00;\n;Película 3D;20;2,50;19,90\n;Cabo USB-C;${cabo};1,00;\n`),
    });
    await page.getByLabel('Arquivo da planilha (.xlsx ou .csv)').setInputFiles(arquivo('abc'));
    await expect(page.getByText('Linha 4: Informe uma quantidade inteira de 1 a 99.999.')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Importar \d+ produtos?$/ })).toBeDisabled();
    await semRolagemLateral(page);

    await page.getByRole('button', { name: 'Escolher outra planilha' }).click();
    await page.getByLabel('Arquivo da planilha (.xlsx ou .csv)').setInputFiles(arquivo(''));
    await expect(page.getByText('3 produtos prontos.')).toBeVisible();
    await page.getByRole('button', { name: 'Importar 3 produtos' }).click();
    await expect(page.getByText('Importação concluída.')).toBeVisible();
    await expect(page.getByText('2 produtos novos cadastrados, 1 já existia e recebeu entrada.')).toBeVisible();

    await page.goto('/estoque/produtos?busca=7891234567895');
    await page.getByRole('link', { name: 'Capinha iPhone 13' }).click();
    await expect(page.getByText('Saldo: 10')).toBeVisible();
    await page.goto('/estoque/produtos?busca=Película');
    await expect(page.getByRole('link', { name: 'Película 3D' })).toBeVisible();
  });

  await test.step('dados de exemplo pelas Configurações: carregar e apagar sem tocar no que é da loja', async () => {
    await page.goto('/configuracoes?aba=listas');
    await pronta(page);
    await page.getByRole('button', { name: 'Carregar dados de exemplo' }).click();
    await expect(page.getByText('Dados de exemplo carregados. Veja no Estoque e em Clientes.')).toBeVisible();
    await page.goto('/estoque/produtos?busca=7891234567895');
    await page.getByRole('link', { name: 'Capinha iPhone 13', exact: true }).click();
    await expect(page.getByText('Saldo: 10')).toBeVisible();
    await page.goto('/configuracoes?aba=listas');
    await pronta(page);
    await expect(page.getByText('A loja tem 4 aparelhos, 4 acessórios e 5 clientes de exemplo.')).toBeVisible();
    await page.getByRole('button', { name: 'Apagar dados de exemplo' }).click();
    await expect(page.getByRole('alertdialog').getByText('Apagar os dados de exemplo?')).toBeVisible();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Apagar dados de exemplo' }).click();
    await expect(page.getByText('Dados de exemplo apagados. Agora a loja só tem o que é seu.')).toBeVisible();
    await page.goto('/estoque/produtos?busca=7891234567895');
    await page.getByRole('link', { name: 'Capinha iPhone 13', exact: true }).click();
    await expect(page.getByText('Saldo: 10')).toBeVisible();
  });

  await test.step('maquininha e calculadora de cobrança', async () => {
    await page.goto('/configuracoes');
    await page.getByRole('link', { name: 'Maquininhas e taxas' }).click();
    await expect(page.getByText('Nenhuma maquininha ainda.', { exact: false })).toBeVisible();
    await pronta(page);
    await page.getByLabel('Nome', { exact: true }).fill('Azul');
    await page.getByLabel('Taxa do débito (%)').fill('1,99');
    await page.getByLabel('Parcela até').selectOption('3');
    await page.getByLabel('À vista', { exact: true }).fill('3,49');
    await page.getByLabel('2x', { exact: true }).fill('4,99');
    // erro primeiro: depois de corrigir, "Parcela até" continua em 3x e as três taxas são gravadas
    await page.getByRole('button', { name: 'Cadastrar maquininha' }).click();
    await expect(page.getByText(/taxa de 3x/i)).toBeVisible();
    await expect(page.getByLabel('Parcela até')).toHaveValue('3');
    await page.getByLabel('3x', { exact: true }).fill('5,49');
    await page.getByRole('button', { name: 'Cadastrar maquininha' }).click();
    await expect(page.getByText('"Azul" cadastrada.')).toBeVisible();
    await expect(page.getByRole('heading', { name: /Azul\s*Padrão/ })).toBeVisible();
    await expect(page.getByText(/crédito à vista 3,49% · até 3x \(5,49%\)/)).toBeVisible();
    await semRolagemLateral(page);

    await page.goto('/');
    await page.getByRole('link', { name: 'Calculadora' }).click();
    await pronta(page);
    await page.getByLabel('Quero receber (líquido)').fill('1.000,00');
    const debito = page.getByRole('row', { name: /Débito/ });
    await expect(debito).toContainText('R$ 1.020,30');
    await expect(page.getByRole('row', { name: /Crédito 3x/ })).toContainText('3x de');
    // começa na maior parcela (até 10x): a mensagem sai com o preço à vista no Pix
    await expect(page.locator('.mensagem-cliente')).toContainText(/^Crédito 3x: 3x de R\$ [\d.,]+ \(total R\$ [\d.,]+\)\. À vista no Pix: R\$ 1\.000,00\.$/);
    await page.getByRole('button', { name: 'Débito', exact: true }).click();
    await expect(page.locator('.valor-escolhido')).toHaveText('R$ 1.020,30');
    await expect(page.locator('.resumo-escolhida')).toContainText('em 1 dia');
    // sem repassar: o cliente paga o valor e a loja recebe menos
    await page.getByRole('button', { name: 'Sim, o cliente paga a taxa' }).click();
    await expect(page.getByLabel('Cliente paga')).toHaveValue('1.000,00');
    await expect(debito).toContainText('R$ 980,10');
    await page.getByRole('button', { name: 'Não, a loja absorve a taxa' }).click();
    await semRolagemLateral(page);
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.getByRole('button', { name: 'Copiar mensagem' }).click();
    await expect(page.getByText('Copiado. Cole na conversa do cliente.')).toBeVisible();
  });

  await test.step('caixa: abrir com troco, sangria, suprimento, WhatsApp do dono e fechar com diferença explicada', async () => {
    await page.goto('/caixa');
    await expect(page.getByText('O caixa está fechado.')).toBeVisible();
    if ((page.viewportSize()?.width ?? 1280) >= 900) await expect(page.locator('.aviso-caixa')).toContainText('Caixa fechado');
    // onde está o dinheiro: as contas da loja e a maquininha, também com o caixa fechado
    const onde = page.getByRole('region', { name: 'Onde está o dinheiro' });
    await expect(onde.getByRole('row', { name: /Caixa da loja/ })).toContainText('Dinheiro');
    await expect(onde.getByRole('row', { name: /Conta bancária/ })).toContainText('Pix');
    await pronta(page);
    await page.getByLabel('Dinheiro na gaveta para troco (R$)').fill('200,00');
    await page.getByRole('button', { name: 'Abrir caixa' }).click();
    await expect(page.getByRole('heading', { name: /^Fechar caixa · / })).toBeVisible();
    const entradas = page.locator('.cartao-numero').filter({ hasText: 'Entradas no caixa' });
    const saidas = page.locator('.cartao-numero').filter({ hasText: 'Saídas' });
    await expect(entradas).toContainText('R$ 200,00');
    // o dono vê o faturamento do dia
    await expect(page.locator('.cartao-numero').filter({ hasText: 'Vendas hoje' })).toBeVisible();
    await pronta(page);

    await page.getByRole('button', { name: 'Sangria', exact: true }).click();
    await page.getByLabel('Valor (R$)').fill('300,00');
    await page.getByLabel('Motivo').fill('Depósito no banco');
    await page.getByRole('button', { name: 'Registrar sangria' }).click();
    await expect(page.getByText('Não há esse valor em dinheiro no caixa.', { exact: false })).toBeVisible();
    await page.getByLabel('Valor (R$)').fill('50,00');
    await page.getByRole('button', { name: 'Registrar sangria' }).click();
    await expect(page.getByText('Sangria registrada.')).toBeVisible();
    await expect(saidas).toContainText('R$ 50,00');
    await expect(saidas).toContainText('1 sangria');
    await page.getByRole('button', { name: 'Suprimento', exact: true }).click();
    await page.getByLabel('Valor (R$)').fill('10,00');
    await page.getByRole('button', { name: 'Registrar suprimento' }).click();
    await expect(page.getByText('Suprimento registrado.')).toBeVisible();
    await expect(entradas).toContainText('R$ 210,00');
    // movimentos: no celular, 2 linhas com tudo; no computador, a tabela inteira
    const movimentos = page.getByRole('region', { name: 'Movimentos deste caixa' });
    const sangria = movimentos.getByRole('row').filter({ hasText: 'Depósito no banco' });
    for (const r of ['Hora', 'Movimento', 'Forma', 'Quem', 'Valor']) await expect(sangria.locator(`td[data-rotulo="${r}"]`), r).toBeVisible();
    await expect(movimentos.getByRole('columnheader', { name: 'Forma' })).toBeVisible({ visible: (page.viewportSize()?.width ?? 1280) >= 900 });
    if ((page.viewportSize()?.width ?? 1280) < 900) expect((await sangria.boundingBox())!.height).toBeLessThan(100);
    await tabelasSemRolagem(page, movimentos);
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/caixa-aberto.png`, fullPage: true });

    // caixa esquecido: depois de 24 horas aberto, avisa no caixa, no Vender e no menu do computador
    await expect(page.getByText('Caixa aberto há mais de 24 horas')).toHaveCount(0);
    await caixaAbertoHaHoras(dono, 25);
    await page.goto('/vender');
    const esquecido = page.getByRole('status').filter({ hasText: 'Caixa aberto há mais de 24 horas' });
    await expect(esquecido).toBeVisible();
    if ((page.viewportSize()?.width ?? 1280) >= 900) await expect(page.locator('.aviso-caixa')).toContainText('Caixa aberto há mais de 24 horas');
    await semRolagemLateral(page);
    await pronta(page);
    await esquecido.getByRole('link', { name: 'Feche o caixa' }).click();
    await expect(page.getByRole('heading', { name: /^Fechar caixa · / })).toBeVisible();
    await expect(esquecido).toContainText('Conte o dinheiro e feche este caixa');
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/caixa-mais-de-24h.png`, fullPage: true });
    await caixaAbertoHaHoras(dono, 0);

    // WhatsApp do dono, para o resumo do fechamento
    await page.goto('/configuracoes?aba=loja');
    await pronta(page);
    await page.getByLabel('WhatsApp do dono').fill('123');
    await page.getByRole('button', { name: 'Salvar WhatsApp do dono' }).click();
    await expect(page.getByText('Informe o WhatsApp do dono com DDD', { exact: false })).toBeVisible();
    await page.getByLabel('WhatsApp do dono').fill('(21) 99999-8888');
    await page.getByRole('button', { name: 'Salvar WhatsApp do dono' }).click();
    await expect(page.getByText('WhatsApp do dono salvo.')).toBeVisible();

    // fechar: só o dinheiro se conta; o esperado aparece depois de digitar
    await page.goto('/caixa');
    await pronta(page);
    const linhaDinheiro = page.locator('.tabela-fechar tbody tr').filter({ hasText: 'Dinheiro' });
    await expect(linhaDinheiro).toContainText('aparece depois de contar');
    await expect(page.getByRole('button', { name: 'Fechar caixa', exact: true })).toBeDisabled();
    await expect(page.getByText('Na próxima tela você envia o resumo ao dono.')).toBeVisible();
    await page.getByLabel('Dinheiro contado na gaveta (R$)').fill('155,00');
    await expect(linhaDinheiro).toContainText('R$ 160,00');
    await expect(linhaDinheiro).toContainText('− R$ 5,00');
    await expect(page.locator('.cartao-numero').filter({ hasText: 'Diferença' })).toContainText('precisa de motivo');
    await page.getByLabel('Motivo da diferença').fill('Troco dado a mais');
    await semRolagemLateral(page);
    await page.getByRole('button', { name: 'Fechar caixa', exact: true }).click();
    await expect(page.getByRole('alertdialog').getByText('Fechar o caixa com diferença de − R$ 5,00?')).toBeVisible();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Fechar com diferença' }).click();
    await expect(page.getByRole('heading', { name: 'Fechamento do caixa' })).toBeVisible();
    await expect(page.getByText('Diferença de -R$ 5,00. Motivo: Troco dado a mais')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Caixa fechado. Envie o resumo ao dono' })).toBeVisible();
    await expect(page.locator('.resumo-whatsapp')).toContainText('Dinheiro: esperado R$ 160,00, contado R$ 155,00 · faltou R$ 5,00');
    await expect(page.getByRole('link', { name: 'Enviar resumo ao dono no WhatsApp' })).toHaveAttribute('href', /^https:\/\/wa\.me\/5521999998888\?text=/);
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/caixa-fechado.png`, fullPage: true });
    await page.goto('/caixa');
    await expect(page.getByText('O caixa está fechado.')).toBeVisible();
  });

  await test.step('vender: aparelho e acessório, desconto, cliente novo, Pix e crédito em 3x', async () => {
    await page.goto('/vender');
    await expect(page.getByText('O caixa está fechado. Abra o caixa para começar a vender.')).toBeVisible();
    await page.getByRole('link', { name: 'Abrir caixa' }).click();
    await pronta(page);
    await page.getByLabel('Dinheiro na gaveta para troco (R$)').fill('100,00');
    await page.getByRole('button', { name: 'Abrir caixa' }).click();
    await expect(page.locator('.cartao-numero').filter({ hasText: 'Entradas no caixa' })).toContainText('R$ 100,00');

    await page.goto('/vender');
    await pronta(page);
    // sem internet (tela 23): o Vender avisa e não perde o carrinho
    await page.context().setOffline(true);
    await expect(page.getByRole('alert').filter({ hasText: 'Sem internet.' })).toBeVisible();
    await page.context().setOffline(false);
    await expect(page.getByText('Sem internet.')).toHaveCount(0);
    const busca = page.getByLabel('Buscar aparelho ou produto');
    await busca.fill('Nada parecido 123');
    await expect(page.getByText('Nada à venda com “Nada parecido 123”')).toBeVisible();
    await page.getByRole('button', { name: 'Limpar busca' }).click();
    await expect(busca).toHaveValue('');
    await busca.fill('Meia-noite');
    await page.getByRole('button', { name: 'Adicionar iPhone 13 128 GB Meia-noite' }).click();
    await page.getByLabel('Preço de iPhone 13 128 GB Meia-noite (R$)').fill('3.000,00');
    // leitor de código de barras: código + Enter adiciona direto
    await busca.fill('7891234567895');
    await busca.press('Enter');
    await expect(page.getByLabel('Quantidade de Capinha iPhone 13', { exact: true })).toHaveValue('1');
    await page.getByLabel('Quantidade de Capinha iPhone 13', { exact: true }).fill('2');
    await page.getByRole('button', { name: 'Desconto', exact: true }).click();
    await page.getByLabel('Desconto', { exact: true }).fill('100,00');

    // brinde do estoque: o preço vai a zero e volta ao da tabela
    await page.getByRole('button', { name: 'Dar de brinde: Capinha iPhone 13' }).click();
    await expect(page.getByLabel('Preço de Capinha iPhone 13 (R$)')).toHaveValue('0,00');
    await expect(page.getByText(/^Sai por R\$ 0,00/)).toBeVisible();
    await page.getByRole('button', { name: 'Voltar ao preço: Capinha iPhone 13' }).click();
    // custos da venda: o que a loja paga baixa o lucro, não o total
    await page.getByRole('button', { name: 'Custos da venda' }).click();
    const novoCusto = page.getByRole('group', { name: 'Novo custo' });
    await novoCusto.getByRole('button', { name: 'Adicionar custo' }).click();
    await expect(novoCusto.getByRole('alert')).toHaveText('Escolha a conta já lançada.');
    await novoCusto.getByRole('button', { name: 'Criar conta' }).click();
    await expect(novoCusto.getByText('Cria em Contas a pagar com vencimento hoje.', { exact: false })).toBeVisible();
    await novoCusto.getByRole('button', { name: 'Sem conta' }).click();
    await novoCusto.getByLabel('Descrição').fill('Carregador');
    await novoCusto.getByRole('button', { name: 'Adicionar custo' }).click();
    await expect(novoCusto.getByRole('alert')).toHaveText('Informe um valor maior que zero.');
    await novoCusto.getByLabel('Valor (R$)').fill('90,00');
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/vender-novo-custo.png`, fullPage: true });
    await novoCusto.getByRole('button', { name: 'Adicionar custo' }).click();
    await expect(novoCusto).toHaveCount(0);
    await expect(page.getByRole('listitem').filter({ hasText: 'Brinde: Carregador' })).toContainText('− R$ 90,00');

    await page.getByRole('button', { name: 'Cadastrar cliente novo' }).click();
    await page.getByLabel('Nome do cliente').fill('Maria Souza');
    await page.getByLabel('WhatsApp').fill('(11) 98765-4321');
    await page.getByLabel('Como conheceu a loja').selectOption('Instagram');
    await page.getByRole('button', { name: 'Salvar cliente' }).click();
    await expect(page.getByText('Maria Souza')).toBeVisible();

    // protótipo: um botão por forma; "Dividir" abre as linhas para combinar formas
    await expect(page.locator('.total-cobrar')).toContainText('R$ 2.999,80');
    await page.getByRole('button', { name: 'Dividir', exact: true }).click();
    await expect(page.getByLabel('Valor do pagamento 1 (R$)')).toHaveValue('2.999,80');
    await page.getByLabel('Valor do pagamento 1 (R$)').fill('1.000,00');
    // melhoria 13 · no celular a barra de baixo diz quanto falta e leva até lá
    const barra = page.getByRole('group', { name: 'Fechar a venda' });
    const semLateral = (page.viewportSize()?.width ?? 1280) < 900;
    if (semLateral) {
      await expect(barra).toContainText('FaltaR$ 1.999,80');
      await barra.getByRole('button', { name: 'Ver o que falta' }).click();
      await expect(page.getByRole('button', { name: 'Adicionar outra forma' })).toBeFocused();
      await expect(barra).toBeInViewport({ ratio: 1 });
      // espera a rolagem suave parar: o campo fica acima da barra, não atrás dela
      await expect.poll(async () => {
        const [antes, topo] = [await page.evaluate(() => window.scrollY), (await barra.boundingBox())!.y];
        const campo = (await page.getByRole('button', { name: 'Adicionar outra forma' }).boundingBox())!;
        await page.waitForTimeout(150);
        return campo.y > 0 && campo.y + campo.height <= topo && antes === await page.evaluate(() => window.scrollY);
      }).toBe(true);
      await page.screenshot({ path: `telas/${info.project.name}/vender-barra-falta.png` });
    } else {
      await expect(barra).toBeHidden();
    }
    await page.getByRole('button', { name: 'Adicionar outra forma' }).click();
    await page.getByLabel('Forma do pagamento 2').selectOption('credito');
    await expect(page.getByLabel('Valor do pagamento 2 (R$)')).toHaveValue('1.999,80');
    await page.getByLabel('Parcelas do pagamento 2').selectOption('3');
    if (semLateral) {
      await expect(barra).toContainText('2 formasR$ 2.999,80');
      // forma, valor e tirar na mesma linha
      const caixas = await Promise.all([page.getByLabel('Forma do pagamento 2'), page.getByLabel('Valor do pagamento 2 (R$)'), page.getByRole('button', { name: 'Remover pagamento 2' })].map((l) => l.boundingBox()));
      expect(Math.max(...caixas.map((c) => c!.y)) - Math.min(...caixas.map((c) => c!.y))).toBeLessThan(8);
      expect(caixas[2]!.width).toBeGreaterThanOrEqual(44);
      // Finalizar à vista no começo e no fim da página; o erro aparece junto dele
      await page.evaluate(() => window.scrollTo(0, 0));
      await expect(barra.getByRole('button', { name: 'Finalizar venda' })).toBeInViewport({ ratio: 1 });
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await expect(barra.getByRole('button', { name: 'Finalizar venda' })).toBeInViewport({ ratio: 1 });
      // no fim da página a barra continua encostada no menu, sem vão
      const [caixaBarra, caixaMenu] = await Promise.all([barra.boundingBox(), page.locator('.barra-inferior').boundingBox()]);
      expect(Math.abs(caixaBarra!.y + caixaBarra!.height - caixaMenu!.y)).toBeLessThan(6);
      await page.getByRole('button', { name: 'Custos da venda', exact: true }).click();
      await barra.getByRole('button', { name: 'Finalizar venda' }).click();
      await expect(barra.getByRole('alert')).toHaveText('Adicione ou cancele o custo que está aberto antes de finalizar.');
      await expect(barra.getByRole('alert')).toBeInViewport({ ratio: 1 });
      await page.getByRole('button', { name: 'Custos da venda', exact: true }).click();
      await expect(barra.getByRole('alert')).toHaveCount(0);
      await page.getByLabel('Forma do pagamento 1').scrollIntoViewIfNeeded();
      await page.screenshot({ path: `telas/${info.project.name}/vender-barra-finalizar.png` });
      await fotoEscura(page, `telas/${info.project.name}/escuro/vender-barra-finalizar.jpg`);
    }
    const lucro = page.locator('.lucro-venda');
    // o Início já escolheu "Mostrar valores" (o mesmo cookie): abre mostrando
    await expect(lucro).toContainText(/Lucro desta venda: R\$ [\d.]+,\d{2} · /);
    await expect(lucro).toContainText(/Lucro dos itensR\$ [\d.]+,\d{2}Custos da venda− R\$ 90,00/);
    await lucro.getByRole('button', { name: 'Ocultar' }).click();
    await expect(page.getByRole('listitem').filter({ hasText: 'Brinde: Carregador' })).toContainText('− R$ •••••');
    await expect(lucro).toContainText('Lucro desta venda: R$ •••••');
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/vender-carrinho.png`, fullPage: true });
    await lucro.getByRole('button', { name: 'Mostrar' }).click();
    await page.getByRole('button', { name: /^Finalizar venda/ }).click();

    await expect(page.getByText(/Venda VD 000001 finalizada/)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Venda VD 000001' })).toBeVisible();
    await expect(page.getByText('Maria Souza', { exact: false }).first()).toBeVisible();
    await expect(page.getByRole('row', { name: /iPhone 13 128 GB Meia-noite/ })).toBeVisible();
    await semRolagemLateral(page);

    await page.goto('/caixa');
    await expect(page.locator('.tabela-fechar tbody tr').filter({ hasText: 'Pix' })).toContainText('R$ 1.000,00');
    await expect(page.locator('.tabela-fechar tbody tr').filter({ hasText: 'Crédito' })).toContainText('R$ 1.999,80');
  });

  await test.step('calculadora no Vender: painel com o que falta pagar e "Usar na venda" repassando a taxa', async () => {
    await page.goto('/vender');
    await pronta(page);
    const busca = page.getByLabel('Buscar aparelho ou produto');
    await busca.fill('7891234567895');
    await busca.press('Enter');
    await page.getByLabel('Preço de Capinha iPhone 13 (R$)').fill('100,00');
    await page.getByRole('button', { name: 'Calculadora', exact: true }).click();
    const painel = page.getByRole('dialog', { name: 'Calculadora de cobrança' });
    await expect(painel.getByLabel('Quero receber (líquido)')).toHaveValue('100,00');
    await expect(painel.locator('.mensagem-cliente')).toContainText(/^Capinha iPhone 13 · Crédito 3x: 3x de R\$ 35,27 \(total R\$ 105,81\)\. À vista no Pix: R\$ 100,00\.$/);
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/vender-calculadora.png`, fullPage: true });
    // repassar a taxa no crédito marca a caixinha do pagamento em 3x; o preço digitado fica como está
    await painel.getByRole('button', { name: 'Usar na venda' }).click();
    await expect(painel).toBeHidden();
    await expect(page.getByLabel('Preço de Capinha iPhone 13 (R$)')).toHaveValue('100,00');
    await expect(page.getByLabel('Repassar a taxa para o cliente')).toBeChecked();
    await expect(page.locator('.total-cobrar')).toContainText('R$ 105,81Itens R$ 100,00 · taxa do cartão + R$ 5,81');
    await expect(page.getByRole('button', { name: 'Crédito', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.nota-forma')).toContainText('3x');
    await expect(page.locator('.nota-forma')).toContainText('paga pelo cliente');

    // desmarcar volta ao preço; escolher Crédito de novo começa desmarcado
    const caixinha = page.getByLabel('Repassar a taxa para o cliente');
    await caixinha.uncheck();
    await expect(page.locator('.total-cobrar strong')).toHaveText('R$ 100,00');
    await expect(page.locator('.repasse-taxa')).toContainText('Marcando, o cliente paga R$ 5,81 a mais.');
    await page.getByRole('button', { name: 'Débito', exact: true }).click();
    await expect(caixinha).toHaveCount(0);
    await page.getByRole('button', { name: 'Crédito', exact: true }).click();
    await expect(caixinha).not.toBeChecked();
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/vender-repasse-desmarcado.png`, fullPage: true });

    // dividido: só a parte no crédito paga a taxa
    await page.getByRole('button', { name: 'Dividir', exact: true }).click();
    await page.getByLabel('Valor do pagamento 1 (R$)').fill('50,00');
    await caixinha.check();
    await page.getByRole('button', { name: 'Adicionar outra forma' }).click();
    await expect(page.getByLabel('Valor do pagamento 2 (R$)')).toHaveValue('50,00');
    await expect(page.locator('.repasse-taxa')).toContainText('Passe R$ 51,81 na maquininha: R$ 1,81 a mais.');
    await expect(page.locator('.total-cobrar strong')).toHaveText('R$ 101,81');
    await expect(page.locator('.linhas-resumo')).toHaveCount(0);
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/vender-repasse-dividido.png`, fullPage: true });
  });

  await test.step('recibo e termo de garantia: impressão e link para o cliente sem login', async () => {
    await page.goto('/configuracoes?aba=garantia');
    await pronta(page);
    await page.getByLabel('Endereço no recibo').fill('Rua das Flores, 100, Centro');
    await page.getByRole('textbox', { name: 'Termo de garantia', exact: true }).fill('Garantia especial da Loja E2E.\n\nTraga o recibo.');
    await page.getByRole('button', { name: 'Salvar recibo e termo' }).click();
    await expect(page.getByText('Recibo e termo salvos.')).toBeVisible();

    await page.goto('/vendas');
    await page.getByRole('link', { name: 'VD 000001' }).click();
    await page.getByRole('link', { name: 'Imprimir recibo (A4)' }).click();
    await expect(page.getByRole('heading', { name: 'Recibo de venda VD 000001' })).toBeVisible();
    await expect(page.getByText('Rua das Flores, 100, Centro')).toBeVisible();
    await expect(page.getByText('Garantia especial da Loja E2E.')).toBeVisible();
    await expect(page.getByText(/Garantia da loja até \d{2}\/\d{2}\/\d{4}/).first()).toBeVisible();
    // a logo da loja (enviada nas etiquetas) sai no topo do recibo, e a imagem carrega
    await logoCarregada(page);
    await page.screenshot({ path: `telas/${info.project.name}/recibo-a4-com-logo.png`, fullPage: true });
    await semRolagemLateral(page);
    await page.getByRole('link', { name: 'Ver em bobina de 80 mm' }).click();
    await expect(page.locator('.recibo-80mm')).toBeVisible();
    await logoCarregada(page);
    await page.screenshot({ path: `telas/${info.project.name}/recibo-80mm-com-logo.png`, fullPage: true });

    await page.getByRole('link', { name: '‹ Venda' }).click();
    await pronta(page);
    await page.getByRole('button', { name: 'Copiar link do recibo' }).click();
    await expect(page.getByText('Link do recibo copiado.')).toBeVisible();
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(link).toMatch(/\/r\/[A-Za-z0-9_-]{43}$/);
    // o cliente abre sem estar logado
    const cliente = await browser.newContext({ viewport: page.viewportSize(), locale: 'pt-BR' });
    const aba = await cliente.newPage();
    await aba.goto(link);
    await expect(aba.getByRole('heading', { name: 'Recibo de venda VD 000001' })).toBeVisible();
    await expect(aba.getByText('Cliente: Maria Souza')).toBeVisible();
    await logoCarregada(aba);
    await semRolagemLateral(aba);
    await aba.goto(link.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A')));
    await expect(aba.getByRole('heading', { name: 'Recibo não encontrado' })).toBeVisible();
    // gerar link novo: o anterior para de abrir na hora, o novo abre
    await page.getByRole('button', { name: 'Gerar link novo' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Gerar link novo' }).click();
    const novo = page.locator('.gerar-link-novo a');
    await expect(novo).toHaveAttribute('href', /\/r\/[A-Za-z0-9_-]{43}$/);
    const linkNovo = (await novo.getAttribute('href'))!;
    expect(linkNovo).not.toBe(link);
    await semRolagemLateral(page);
    await aba.goto(link);
    await expect(aba.getByRole('heading', { name: 'Recibo não encontrado' })).toBeVisible();
    await expect(aba.getByText('Link vencido ou trocado não abre mais')).toBeVisible();
    await aba.goto(linkNovo);
    await expect(aba.getByRole('heading', { name: 'Recibo de venda VD 000001' })).toBeVisible();
    await cliente.close();
  });

  await test.step('troca na venda: checklist, cliente com CPF, aparelho entra em revisão e termo no recibo', async () => {
    const imeiTroca = imeiAleatorio();
    await page.goto('/vender');
    await pronta(page);
    await page.getByLabel('Buscar aparelho ou produto').fill('Estelar');
    await page.getByRole('button', { name: 'Adicionar iPhone 13 128 GB Estelar' }).click();
    await page.getByLabel('Preço de iPhone 13 128 GB Estelar (R$)').fill('3.500,00');

    await page.getByRole('button', { name: 'Adicionar troca', exact: true }).click();
    const painel = page.getByRole('dialog', { name: 'Aparelho na troca' });
    await expect(painel).toBeVisible();
    await painel.getByLabel('Modelo', { exact: true }).fill('iphone 11');
    await painel.getByRole('button', { name: 'iPhone 11', exact: true }).click();
    await painel.getByRole('button', { name: '64 GB', exact: true }).click();
    // pela metade não vale: diz o que falta ao ir para outro campo
    await painel.getByLabel('IMEI ou número de série').fill(imeiTroca);
    await expect(painel.getByText('Falta escolher a cor.')).toBeVisible();
    await painel.getByRole('button', { name: 'Escolher o modelo' }).click();
    await expect(painel.getByRole('button', { name: '64 GB', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.screenshot({ path: `telas/${info.project.name}/modelo-troca.png` });
    await semRolagemLateral(page);
    await painel.getByRole('button', { name: 'Preto', exact: true }).click();
    await expect(painel.getByLabel('Modelo', { exact: true })).toHaveValue('iPhone 11 64 GB Preto');
    await page.getByLabel('IMEI ou número de série').fill(imeiTroca);
    await page.getByLabel('Condição', { exact: true }).selectOption('usado');
    await page.getByLabel('Bateria (%)').fill('82');
    await page.getByLabel('Valor da troca (R$)').fill('1.200,00');
    // sem a conta desvinculada a loja não aceita
    await painel.getByRole('button', { name: 'Confirmar troca de R$ 1.200,00' }).click();
    await expect(page.getByText('Sem a conta (iCloud ou Google) desvinculada', { exact: false })).toBeVisible();
    for (const item of ['iCloud ou conta Google desvinculada (obrigatório)', 'Liga e funciona normalmente', 'Face ID ou digital funcionando',
      'Câmeras frontal e traseira', 'Alto-falante e microfone', 'Botões e conector de carga', 'Sinal de operadora e Wi-Fi']) {
      await painel.getByRole('button', { name: item }).click();
      await expect(painel.getByRole('button', { name: item })).toHaveAttribute('aria-pressed', 'true');
    }
    await areaDeToque(painel.locator('.pilula-troca'));
    await painel.getByLabel('CPF do cliente (vai no termo da troca)').fill('529.982.247-25');
    await expect(painel.locator('.termo-troca')).toContainText('CPF 529.982.247-25');
    // A10: preço sugerido pela margem-alvo de usado (padrão 25%): R$ 1.200,00 / 0,75 = R$ 1.600,00
    await expect(painel.locator('.nota-troca')).toContainText(/preço sugerido de R\$ 1\.600,00 pela margem-alvo de usados/);
    await expect(painel.getByText('O termo sai impresso junto com o recibo da venda, para o cliente assinar.')).toBeVisible();
    await semRolagemLateral(page);
    // painel fixo na altura da tela: a foto de página inteira mostraria a página por baixo dele
    await page.screenshot({ path: `telas/${info.project.name}/vender-troca.png` });
    await painel.getByRole('button', { name: /^Confirmar troca/ }).click();
    await expect(painel).toBeHidden();
    await expect(page.getByRole('button', { name: 'Remover troca iPhone 11 64 GB Preto' })).toBeVisible();

    // melhoria 6: editar a troca lançada e perguntar antes de descartar
    const linhaTroca = page.getByRole('listitem').filter({ hasText: 'Troca: iPhone 11 64 GB Preto' });
    const editar = page.getByRole('button', { name: 'Editar troca iPhone 11 64 GB Preto' });
    const valorDaTroca = painel.getByLabel('Valor da troca (R$)');
    const conta = painel.getByRole('button', { name: 'iCloud ou conta Google desvinculada (obrigatório)' });
    const descartarMudancas = page.getByRole('alertdialog', { name: 'Descartar as mudanças?' });
    const descartarAvaliacao = page.getByRole('alertdialog', { name: 'Descartar esta avaliação?' });
    const toque = await editar.boundingBox();
    expect(Math.min(toque?.width ?? 0, toque?.height ?? 0)).toBeGreaterThanOrEqual(44);
    // abre com tudo preenchido; sem mudar nada, fecha sem perguntar
    await editar.click();
    await expect(painel.getByLabel('Modelo', { exact: true })).toHaveValue('iPhone 11 64 GB Preto');
    await expect(painel.getByLabel('IMEI ou número de série')).toHaveValue(imeiTroca);
    await expect(painel.getByLabel('Bateria (%)')).toHaveValue('82');
    await expect(valorDaTroca).toHaveValue('1.200,00');
    await expect(conta).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');
    await expect(painel).toBeHidden();
    await expect(descartarMudancas).toBeHidden();
    // com mudança, pergunta: continuar mantém o digitado, descartar deixa a troca como estava
    await editar.click();
    await valorDaTroca.fill('1.100,00');
    await painel.getByRole('button', { name: 'Fechar e voltar para a venda' }).click();
    await expect(descartarMudancas).toContainText('A troca continua na venda como estava antes.');
    await expect(descartarMudancas.getByRole('button', { name: 'Continuar avaliando' })).toBeFocused();
    await legivelNoEscuro(page);
    await page.screenshot({ path: `telas/${info.project.name}/vender-troca-descartar.png` });
    await fotoEscura(page, `telas/${info.project.name}/vender-troca-descartar-escuro.jpg`);
    await descartarMudancas.getByRole('button', { name: 'Continuar avaliando' }).click();
    await expect(valorDaTroca).toHaveValue('1.100,00');
    await painel.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await descartarMudancas.getByRole('button', { name: 'Descartar' }).click();
    await expect(painel).toBeHidden();
    await expect(linhaTroca).toContainText('R$ 1.200,00');
    // salvar a edição confere a conta de novo e atualiza a mesma troca
    await editar.click();
    await valorDaTroca.fill('1.100,00');
    await conta.click();
    await painel.getByRole('button', { name: 'Salvar troca de R$ 1.100,00' }).click();
    await expect(painel.getByText('Sem a conta (iCloud ou Google) desvinculada', { exact: false })).toBeVisible();
    await conta.click();
    await painel.getByRole('button', { name: 'Salvar troca de R$ 1.100,00' }).click();
    await expect(painel).toBeHidden();
    await expect(linhaTroca).toHaveCount(1);
    await expect(linhaTroca).toContainText('R$ 1.100,00');
    await expect(page.locator('.total-cobrar')).toContainText('R$ 2.400,00');
    await editar.click();
    await valorDaTroca.fill('1.200,00');
    await painel.getByRole('button', { name: 'Salvar troca de R$ 1.200,00' }).click();
    await expect(linhaTroca).toContainText('R$ 1.200,00');
    // troca nova pela metade: Esc pergunta, e Esc na pergunta volta para a avaliação
    await page.getByRole('button', { name: 'Adicionar troca', exact: true }).click();
    await painel.getByLabel('Modelo', { exact: true }).fill('iPhone 13');
    for (let i = 0; i < 2; i++) {
      await page.keyboard.press('Escape');
      await expect(descartarAvaliacao).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(descartarAvaliacao).toBeHidden();
      await expect(painel.getByLabel('Modelo', { exact: true })).toHaveValue('iPhone 13');
    }
    // modelo que falta no catálogo: cadastra ali mesmo, sem sair da venda
    await painel.getByLabel('Modelo', { exact: true }).fill('Galaxy A15 128 GB');
    await painel.getByRole('button', { name: 'Cadastrar “Galaxy A15 128 GB” como modelo novo' }).click();
    const cadastroNaTroca = painel.getByRole('group', { name: 'Cadastrar modelo novo' });
    await expect(cadastroNaTroca.getByLabel('Marca')).toHaveValue('Samsung');
    await expect(cadastroNaTroca.getByLabel('Nome do modelo')).toHaveValue('Galaxy A15');
    await cadastroNaTroca.getByLabel('Cor (opcional)').fill('Azul');
    await cadastroNaTroca.getByRole('button', { name: 'Cadastrar modelo' }).click();
    await expect(painel.getByLabel('Modelo', { exact: true })).toHaveValue('Galaxy A15 128 GB Azul');
    await expect(painel.getByText('Este modelo não está no catálogo.')).toBeHidden();
    await page.keyboard.press('Escape');
    await descartarAvaliacao.getByRole('button', { name: 'Descartar' }).click();
    await expect(painel).toBeHidden();
    await expect(linhaTroca).toHaveCount(1);
    await legivelNoEscuro(page);
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/vender-troca-editar.png`, fullPage: true });
    await fotoEscura(page, `telas/${info.project.name}/vender-troca-editar-escuro.jpg`);
    await expect(page.getByText('Escolha ou cadastre o cliente: a troca precisa do nome dele no termo.')).toBeVisible();

    await page.getByLabel('Buscar cliente (opcional)').fill('Maria');
    await page.getByRole('button', { name: /Maria Souza/ }).click();
    await expect(page.getByRole('listitem').filter({ hasText: 'Troca: iPhone 11 64 GB Preto' })).toContainText(/Checklist 7\/8 · usado · bateria 82%/);
    await expect(page.locator('.total-cobrar')).toContainText('R$ 2.300,00');
    // A10 · Vender no celular (protótipo tela 9): câmera no topo, "Guardar" no cabeçalho, total e Cobrar embaixo
    const guardarTopo = page.getByRole('button', { name: 'Guardar venda para depois' });
    // layout de celular abaixo de 900 px (o tablet de 768 px também)
    if ((page.viewportSize()?.width ?? 1280) < 900) {
      await expect(guardarTopo).toBeVisible();
      await expect(page.getByRole('button', { name: 'Guardar para depois' })).toBeHidden();
      await expect(page.locator('.barra-cobrar')).toContainText('R$ 2.300,00');
      await semRolagemLateral(page);
      if (info.project.name === 'celular') await page.screenshot({ path: `telas/${info.project.name}/vender-celular.png`, fullPage: true });
    } else {
      await expect(guardarTopo).toBeHidden();
      await expect(page.getByRole('button', { name: 'Guardar para depois' })).toBeVisible();
    }
    await page.getByRole('button', { name: 'Pix', exact: true }).click();
    await semRolagemLateral(page);
    await page.getByRole('button', { name: /^Finalizar venda/ }).click();

    await expect(page.getByRole('heading', { name: 'Venda VD 000002' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Aparelho na troca' })).toBeVisible();
    await expect(page.getByText('Com problema: Tela sem trincas, manchas ou toque falhando')).toBeVisible();
    await page.getByRole('link', { name: 'Imprimir recibo (A4)' }).click();
    await expect(page.getByRole('heading', { name: 'Aparelho recebido na troca' })).toBeVisible();
    await expect(page.getByText(/Eu, Maria Souza, CPF 529\.982\.247-25, entrego/)).toBeVisible();
    await page.goBack();
    await page.getByRole('link', { name: 'iPhone 11 64 GB Preto' }).click();
    await expect(page.locator('.faixa-aparelho')).toContainText('Em revisão');
    await expect(page.getByText('R$ 1.600,00').first()).toBeVisible();
  });

  await test.step('compra de cliente (usado): checklist, CPF, Pix pelo caixa, termo e desfazer', async () => {
    const imeiUsado = imeiAleatorio();
    await page.goto('/estoque/entrada');
    await pronta(page);
    await page.getByRole('radio', { name: 'Compra de cliente (usado)' }).click();
    await expect(page.getByLabel('Fornecedor')).toHaveCount(0);
    await page.getByLabel('Cliente que vende (nome, WhatsApp ou CPF)').fill('Maria');
    await page.getByRole('button', { name: /Maria Souza/ }).click();
    await page.getByLabel('CPF de quem vende').fill('529.982.247-25');
    await page.getByLabel('Modelo (catálogo)').fill('iPhone 11 64 GB Preto');
    await page.getByLabel('IMEI do aparelho 1').fill(imeiUsado);
    await page.getByLabel('Valor pago (R$)').fill('900,00');
    await expect(page.locator('.entrada-resumo')).toContainText('R$ 900,00');
    // o rascunho volta com o cliente, mas o CPF não fica guardado no aparelho
    await expect(page.getByText(/^Rascunho salvo neste aparelho às \d{2}:\d{2}, sem o CPF do cliente$/)).toBeVisible();
    await page.waitForTimeout(800); // a última tecla também já foi guardada
    const guardado = await page.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith('gestorcell.entrada.rascunho')).map(([, v]) => v).join());
    expect(guardado).toContain(imeiUsado);
    expect(guardado.replace(/\D/g, '')).not.toContain('52998224725');
    await page.reload();
    await pronta(page);
    await expect(page.getByRole('region', { name: 'Continuamos de onde você parou' })).toContainText('O CPF do cliente não fica guardado: digite de novo.');
    await expect(page.locator('.cliente-escolhido')).toContainText('Maria Souza');
    await expect(page.getByLabel('Valor pago (R$)')).toHaveValue('900,00');
    await expect(page.getByLabel('CPF de quem vende')).toHaveValue('');
    await page.getByLabel('CPF de quem vende').fill('529.982.247-25');
    await page.getByRole('button', { name: 'Continuar', exact: true }).click();
    // sem a conta desvinculada a loja não compra
    await page.getByRole('button', { name: 'Salvar entrada' }).click();
    await expect(page.getByText('Sem "iCloud ou conta Google desvinculada" a loja não compra o aparelho.')).toBeVisible();
    await page.getByRole('button', { name: 'iCloud ou conta Google desvinculada (obrigatório)' }).click();
    await page.getByRole('button', { name: 'Liga e funciona normalmente' }).click();
    await areaDeToque(page.locator('.pilula-troca'));
    await page.getByRole('radio', { name: 'Pix' }).click();
    await expect(page.getByText('Cria 1 aparelho no estoque, a saída do caixa em Pix e o termo para o cliente assinar.')).toBeVisible();
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/estoque-entrada-cliente.png`, fullPage: true });
    await page.getByRole('button', { name: 'Salvar entrada' }).click();

    await expect(page).toHaveURL(/\/termo-compra\/[0-9a-f-]+$/);
    await expect(page.getByRole('heading', { name: /^Termo de compra de aparelho usado · EN \d+$/ })).toBeVisible();
    await expect(page.getByText(/Eu, Maria Souza, CPF 529\.982\.247-25, vendo à .* o aparelho iPhone 11 64 GB Preto .* R\$ 900,00, recebido por Pix\./)).toBeVisible();
    await expect(page.getByText(/Na avaliação, foram apontados: Tela sem trincas/)).toBeVisible();
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/termo-compra.png`, fullPage: true });

    // desfazer com o caixa ainda aberto: o Pix volta ao caixa e o aparelho sai do estoque
    await page.getByRole('button', { name: 'Desfazer compra' }).click();
    await page.getByLabel('Motivo').fill('Cliente desistiu da venda');
    await page.getByRole('button', { name: 'Desfazer compra' }).click();
    // a página volta já com a compra desfeita: aviso fixo e sem o botão de desfazer nem as etiquetas
    await expect(page.getByText(/^Compra desfeita em .*: Cliente desistiu da venda\. O dinheiro voltou ao caixa/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Desfazer compra' })).toHaveCount(0);
    await page.goto('/caixa');
    await expect(page.getByText('Compra de aparelho usado').first()).toBeVisible();
    await expect(page.getByText('Compra desfeita').first()).toBeVisible();
  });

  await test.step('venda em espera: guardar, retomar e finalizar; depois cancelar com estorno', async () => {
    await page.goto('/vender');
    await pronta(page);
    await page.getByLabel('Buscar aparelho ou produto').fill('Película');
    await page.getByRole('button', { name: 'Adicionar Película 3D' }).click();
    // duas trocas: a venda retomada deixa editar uma sem mexer na outra
    const painel = page.getByRole('dialog', { name: 'Aparelho na troca' });
    for (const [modelo, valor] of [['iPhone 11 64 GB Preto', '10,00'], ['iPhone 13 128 GB Estelar', '5,00']] as const) {
      await page.getByRole('button', { name: 'Adicionar troca', exact: true }).click();
      await painel.getByLabel('Modelo', { exact: true }).fill(modelo);
      await painel.getByLabel('IMEI ou número de série').fill(imeiAleatorio());
      await painel.getByRole('button', { name: 'iCloud ou conta Google desvinculada (obrigatório)' }).click();
      await painel.getByLabel('Valor da troca (R$)').fill(valor);
      await painel.getByRole('button', { name: /^Confirmar troca/ }).click();
      await expect(painel).toBeHidden();
    }
    // no celular é o ícone do cabeçalho ("Guardar venda para depois")
    await page.getByRole('button', { name: /^Guardar (venda )?para depois$/ }).locator('visible=true').click();
    await expect(page.getByText('Venda guardada. Retome quando o cliente voltar.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Vendas em espera' })).toBeVisible();
    await page.getByRole('link', { name: /^Retomar Sem cliente/ }).click();
    await expect(page.getByLabel('Quantidade de Película 3D', { exact: true })).toHaveValue('1');
    await pronta(page);
    await expect(page.locator('.total-cobrar')).toContainText('R$ 4,90');
    await page.getByRole('button', { name: 'Editar troca iPhone 13 128 GB Estelar' }).click();
    await painel.getByLabel('Valor da troca (R$)').fill('6,00');
    await painel.getByRole('button', { name: 'Salvar troca de R$ 6,00' }).click();
    await expect(page.getByRole('listitem').filter({ hasText: 'Troca: iPhone 11 64 GB Preto' })).toContainText('R$ 10,00');
    await expect(page.getByRole('listitem').filter({ hasText: 'Troca: iPhone 13 128 GB Estelar' })).toContainText('R$ 6,00');
    await expect(page.locator('.total-cobrar')).toContainText('R$ 3,90');
    await page.getByRole('button', { name: 'Remover troca iPhone 11 64 GB Preto' }).click();
    await page.getByRole('button', { name: 'Remover troca iPhone 13 128 GB Estelar' }).click();
    await expect(page.locator('.total-cobrar')).toContainText('R$ 19,90');
    await page.getByRole('button', { name: 'Pix', exact: true }).click();
    await page.getByRole('button', { name: /^Finalizar venda/ }).click();
    await expect(page.getByRole('heading', { name: 'Venda VD 000003' })).toBeVisible();

    await page.getByText('Cancelar esta venda').click();
    await page.getByLabel('Motivo do cancelamento').fill('Cliente desistiu');
    await page.getByRole('button', { name: 'Cancelar venda' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Cancelar venda' }).click();
    await expect(page.getByText('Venda VD 000003 cancelada.', { exact: false })).toBeVisible();
    await expect(page.getByText(/Cancelada em .* Motivo: Cliente desistiu/)).toBeVisible();
    await semRolagemLateral(page);
    await page.goto('/vender');
    await expect(page.getByRole('heading', { name: 'Vendas em espera' })).toHaveCount(0);
  });

  await test.step('sair do Vender com a venda pela metade: avisa, continua, guarda ou sai', async () => {
    const vendas = page.getByRole('link', { name: 'Vendas de hoje' });
    const janela = page.getByRole('alertdialog', { name: 'Sair sem terminar a venda?' });
    const quantidade = page.getByLabel('Quantidade de Película 3D', { exact: true });
    const porItem = async () => {
      await page.goto('/vender');
      await pronta(page);
      await page.getByLabel('Buscar aparelho ou produto').fill('Película');
      await page.getByRole('button', { name: 'Adicionar Película 3D' }).click();
      await expect(quantidade).toHaveValue('1');
    };
    await porItem();
    await vendas.click();
    await expect(janela).toContainText('Os itens desta venda se perdem se você sair agora.');
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/vender-aviso-sair.png` });
    await janela.getByRole('button', { name: 'Continuar vendendo' }).click();
    await expect(janela).toBeHidden();
    await expect(quantidade).toHaveValue('1');
    // o "voltar" do navegador também pergunta
    await page.evaluate(() => window.history.back());
    await expect(janela).toBeVisible();
    await janela.getByRole('button', { name: 'Continuar vendendo' }).click();
    await expect(quantidade).toHaveValue('1');
    // e a busca geral (Ctrl K)
    await page.keyboard.press('Control+k');
    await page.getByLabel('Texto da busca geral').fill('Maria');
    await expect(page.getByRole('option', { name: /Maria Souza/ }).first()).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(janela).toBeVisible();
    await janela.getByRole('button', { name: 'Continuar vendendo' }).click();
    // guardar e seguir para onde ia
    await vendas.click();
    await janela.getByRole('button', { name: 'Guardar e sair' }).click();
    await expect(page).toHaveURL(/\/vendas$/);
    await expect(page.getByText('Venda guardada. Retome no Vender quando o cliente voltar.')).toBeVisible();
    await page.goto('/vender');
    await pronta(page);
    await page.getByRole('button', { name: /^Descartar Sem cliente/ }).click();
    await expect(page.getByRole('heading', { name: 'Vendas em espera' })).toHaveCount(0);
    // sair sem guardar, e com o carrinho vazio não pergunta
    await porItem();
    await vendas.click();
    await janela.getByRole('button', { name: 'Sair sem guardar' }).click();
    await expect(page).toHaveURL(/\/vendas$/);
    await page.goto('/vender');
    await expect(page.getByRole('heading', { name: 'Vendas em espera' })).toHaveCount(0);
    await pronta(page);
    await vendas.click();
    await expect(page).toHaveURL(/\/vendas$/);
  });

  await test.step('configurações: assinatura no teste grátis (sem a Stripe ligada no CI)', async () => {
    await page.goto('/configuracoes?aba=assinatura');
    await pronta(page);
    await expect(page.getByRole('link', { name: 'Assinatura', exact: true })).toHaveAttribute('aria-current', 'page');
    // loja nova nasce no teste de 7 dias
    await expect(page.getByRole('heading', { name: /Faltam \d+ dias de teste|Seu teste acaba/ })).toBeVisible();
    await expect(page.getByText('por mês · plano Givtec completo')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Dúvidas' })).toBeVisible();
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/configuracoes-assinatura.png`, fullPage: true });
    // sem as chaves da Stripe, o botão explica em vez de quebrar
    await page.getByRole('button', { name: 'Assinar com cartão' }).click();
    await expect(page.getByText('A assinatura ainda não está disponível', { exact: false })).toBeVisible();
    // volta da página de pagamento sem assinar
    await page.goto('/configuracoes?aba=assinatura&assinatura=cancelada');
    await expect(page.getByText('Você saiu da página de pagamento sem assinar. Nada foi cobrado.')).toBeVisible();
  });

  await test.step('configurações: checklist de entrada (item da loja, obrigatório, desligar) e margens-alvo', async () => {
    await page.goto('/configuracoes?aba=checklist');
    await pronta(page);
    const troca = page.getByRole('region', { name: 'Troca e compra de usado' });
    const os = page.getByRole('region', { name: 'Ordem de serviço' });
    // conta desvinculada é fixa; o resto liga, desliga e vira obrigatório
    await expect(troca.getByRole('listitem').filter({ hasText: 'iCloud ou conta Google desvinculada' })).toContainText('sempre conferido');
    await troca.getByRole('button', { name: 'Tornar obrigatório: Câmeras frontal e traseira' }).click();
    await expect(troca.getByRole('button', { name: 'Tornar opcional: Câmeras frontal e traseira' })).toBeVisible();
    await troca.getByRole('button', { name: 'Tornar opcional: Câmeras frontal e traseira' }).click();
    await troca.getByRole('button', { name: 'Desligar: Sinal de operadora e Wi-Fi' }).click();
    await expect(troca.getByText('Desligados (1)')).toBeVisible();
    await troca.getByText('Desligados (1)').click();
    await troca.getByRole('button', { name: 'Ligar: Sinal de operadora e Wi-Fi' }).click();
    await expect(troca.getByText(/Desligados/)).toHaveCount(0);
    // item próprio no checklist da OS (aparece na Nova OS, no próximo passo)
    await os.getByRole('button', { name: 'Adicionar item em Ordem de serviço' }).click();
    await os.getByLabel('Novo item em Ordem de serviço').fill('Chip na gaveta');
    await os.getByRole('button', { name: 'Adicionar', exact: true }).click();
    await expect(os.getByText('"Chip na gaveta" adicionado.')).toBeVisible();
    await expect(os.getByRole('listitem').filter({ hasText: 'Chip na gaveta' })).toContainText('da loja');
    await os.getByLabel('Novo item em Ordem de serviço').fill('chip na gaveta');
    await os.getByRole('button', { name: 'Adicionar', exact: true }).click();
    await expect(os.getByRole('alert')).toContainText('já está no checklist');
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/configuracoes-checklist.png`, fullPage: true });

    await page.getByRole('link', { name: 'Margens-alvo' }).click();
    await expect(page.getByLabel('Aparelho seminovo (%)')).toHaveValue('22');
    await page.getByLabel('Acessórios (%)').fill('95');
    await page.getByRole('button', { name: 'Salvar margens' }).click();
    await expect(page.getByText('Acessórios: de 0 a 90%', { exact: false })).toBeVisible();
    await page.getByLabel('Acessórios (%)').fill('75,5');
    await page.getByRole('button', { name: 'Salvar margens' }).click();
    await expect(page.getByText('Margens-alvo salvas.')).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('Acessórios (%)')).toHaveValue('75,5');
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/configuracoes-margens.png`, fullPage: true });
    // a entrada sugere o preço pela margem-alvo de cada condição
    await page.goto('/estoque/entrada');
    await expect(page.getByText('a margem-alvo da condição (lacrado 12,0%, seminovo 22,0%, usado 25,0%)', { exact: false })).toBeVisible();
  });

  await test.step('assistência: nova OS em 3 passos com checklist em pílulas e senha cifrada, comprovante e link do cliente', async () => {
    await page.goto('/assistencia');
    await expect(page.getByText('Nenhuma OS aberta', { exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Resumo da assistência' }).getByText('Faturado em serviços (mês)')).toBeVisible();
    await page.getByRole('link', { name: 'Nova OS' }).first().click();
    await pronta(page);
    await expect(page.getByRole('button', { name: '1. Aparelho e defeito' })).toHaveAttribute('aria-current', 'step');
    // passo 1 sem cliente não segue
    await page.getByRole('button', { name: 'Continuar', exact: true }).click();
    await expect(page.getByText('Escolha ou cadastre o cliente.')).toBeVisible();
    await page.getByLabel('Buscar cliente').fill('Maria');
    await page.getByRole('button', { name: /Maria Souza/ }).click();
    await page.getByLabel('IMEI ou número de série').fill(imeiAleatorio());
    await page.getByLabel('Aparelho *').fill('iphone 11');
    await page.getByRole('button', { name: 'iPhone 11', exact: true }).click();
    await page.getByRole('group', { name: 'Capacidade' }).getByRole('button', { name: '64 GB' }).click();
    await page.screenshot({ path: `telas/${info.project.name}/modelo-os.png`, fullPage: true });
    await semRolagemLateral(page);
    // na OS dá para não saber a cor
    await page.getByRole('group', { name: 'Cor', exact: true }).getByRole('button', { name: 'Não sei' }).click();
    await expect(page.getByLabel('Aparelho *')).toHaveValue('iPhone 11 64 GB');
    await page.getByRole('button', { name: 'Trocar o modelo' }).click();
    await page.getByRole('group', { name: 'Cor', exact: true }).getByRole('button', { name: 'Preto' }).click();
    await expect(page.getByLabel('Aparelho *')).toHaveValue('iPhone 11 64 GB Preto');
    await page.locator('.pilula-marcar', { hasText: 'Tela quebrada' }).click();
    await page.getByLabel('Senha do aparelho').selectOption('padrao');
    await page.getByLabel('Desenho (pontos 1 a 9)').fill('1-4-7-8-9');
    await page.locator('.pilula-marcar', { hasText: 'Pode perder Face ID' }).click();
    await page.getByLabel('Outro risco (texto livre)').fill('Na troca de tela o Face ID pode parar.');
    await semRolagemLateral(page);
    await page.getByRole('button', { name: 'Continuar', exact: true }).click();
    await expect(page.getByRole('button', { name: '1. Aparelho e defeito · feito' })).toBeVisible();
    // checklist: cada toque gira Não testado → Ok → Problema
    await page.getByRole('button', { name: 'Liga: Não testado' }).click();
    await expect(page.getByRole('button', { name: 'Liga: Ok' })).toBeVisible();
    await page.getByRole('button', { name: 'Tela sem trincas: Não testado' }).click();
    await page.getByRole('button', { name: 'Tela sem trincas: Ok' }).click();
    await expect(page.getByRole('button', { name: 'Tela sem trincas: Problema' })).toBeVisible();
    // item próprio da loja (Configurações → Checklist de entrada)
    await page.getByRole('button', { name: 'Chip na gaveta: Não testado' }).click();
    await expect(page.getByRole('button', { name: 'Chip na gaveta: Ok' })).toBeVisible();
    await page.locator('.pilula-marcar', { hasText: 'Chip' }).click();
    await expect(page.getByText(/Rascunho salvo às \d{2}:\d{2}/)).toBeVisible();
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/assistencia-nova-checklist.png`, fullPage: true });
    await page.getByRole('button', { name: 'Criar OS e orçar depois' }).click();

    await expect(page.getByText('OS 000001 aberta.', { exact: false })).toBeVisible();
    await expect(page.getByText(/Chip/).first()).toBeVisible();
    await page.getByRole('button', { name: 'Ver senha' }).click();
    await expect(page.getByLabel('Senha do aparelho')).toHaveText('1-4-7-8-9');
    await semRolagemLateral(page);
    await page.getByRole('link', { name: 'Imprimir comprovante (A4)' }).click();
    await expect(page.getByRole('heading', { name: 'Comprovante de entrada OS 000001' })).toBeVisible();
    await expect(page.getByText('Chip na gaveta: ok', { exact: false })).toBeVisible();
    await expect(page.getByText('Na troca de tela o Face ID pode parar.', { exact: false })).toBeVisible();
    await expect(page.getByText('Informada (guardada com segurança)')).toBeVisible();
    await expect(page.locator('body')).not.toContainText('1-4-7-8-9');
    await page.getByRole('link', { name: '‹ OS' }).click();
    await pronta(page);
    await page.getByRole('button', { name: 'Copiar link de acompanhamento' }).click();
    await expect(page.getByText('Link de acompanhamento copiado.')).toBeVisible();
    const link = await page.evaluate(() => navigator.clipboard.readText());
    const cliente = await browser.newContext({ viewport: page.viewportSize(), locale: 'pt-BR' });
    const aba = await cliente.newPage();
    await aba.goto(link);
    await expect(aba.getByRole('heading', { name: 'Comprovante de entrada OS 000001' })).toBeVisible();
    await expect(aba.getByText('Chip na gaveta: ok', { exact: false })).toBeVisible();
    await expect(aba.getByRole('heading', { name: 'Andamento' })).toBeVisible();
    await expect(aba.locator('body')).not.toContainText('1-4-7-8-9');
    await semRolagemLateral(aba);
    await cliente.close();
  });

  await test.step('orçamento: serviço da tabela e peça do estoque, enviar e o cliente aprova pelo link', async () => {
    await page.goto('/configuracoes?aba=loja');
    await pronta(page);
    await page.getByLabel('Chave Pix da loja').fill('+55 11 98765-4321');
    await page.getByLabel('Cidade no Pix').fill('São Paulo');
    await page.getByLabel('Sinal do orçamento (%)').fill('30');
    await page.getByRole('button', { name: 'Salvar Pix e sinal' }).click();
    await expect(page.getByText('Pix e sinal salvos.')).toBeVisible();

    await page.goto('/assistencia');
    await pronta(page);
    await page.getByRole('link', { name: 'Serviços e preços' }).click();
    await pronta(page);
    await page.getByLabel('Nome do serviço').fill('Troca de tela');
    await page.getByLabel('Preço (R$)').fill('250');
    await page.getByRole('button', { name: 'Cadastrar serviço' }).click();
    await expect(page.getByText('Serviço "Troca de tela" cadastrado.')).toBeVisible();
    await expect(page.getByLabel('Preço de Troca de tela (R$)')).toHaveValue('250,00');
    await semRolagemLateral(page);

    // quadro: a OS em Recebido, o painel ao lado e o caminho para o orçamento
    await page.goto('/assistencia');
    await pronta(page);
    await expect(page.getByRole('region', { name: 'Recebido' }).getByRole('link', { name: /^OS 000001/ })).toBeVisible();
    await page.getByRole('region', { name: 'Recebido' }).getByRole('link', { name: /^OS 000001/ }).click();
    const painelOs = page.getByRole('complementary', { name: 'iPhone 11 64 GB Preto' });
    await expect(painelOs.getByText('Liga: ok · Tela sem trincas: problema')).toBeVisible();
    await expect(painelOs.getByText('A definir').first()).toBeVisible();
    await expect(painelOs.getByText('Senha guardada com segurança')).toBeVisible();
    await semRolagemLateral(page);
    // sem pular o envio ao cliente: "Aguardando aprovação" não está nas opções, e reparo sem aprovação pergunta antes
    await painelOs.getByRole('button', { name: 'Outra etapa (OS 000001)' }).click();
    await expect(painelOs.getByRole('button', { name: /^Aguardando aprovação/ })).toHaveCount(0);
    await painelOs.getByRole('button', { name: 'Em reparo', exact: true }).click();
    await expect(page.getByRole('alertdialog', { name: 'Começar sem o cliente aprovar?' })).toBeVisible();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Cancelar' }).click();
    await painelOs.getByRole('link', { name: 'Fazer orçamento (OS 000001)' }).click();
    await pronta(page);
    const orcamento = page.getByRole('region', { name: 'Orçamento' });
    await expect(orcamento.getByText('Em montagem')).toBeVisible();
    await expect(orcamento.getByLabel('Serviço', { exact: true })).toHaveValue(/.+/);
    await expect(orcamento.getByLabel('Preço (R$)')).toHaveValue('250,00');
    await orcamento.getByRole('button', { name: 'Incluir no orçamento' }).click();
    await expect(orcamento.getByRole('cell', { name: /^Troca de tela/ })).toBeVisible();
    await orcamento.getByRole('radio', { name: 'Peça do estoque' }).click();
    await orcamento.getByLabel('Peça ou acessório').fill('Película');
    await orcamento.getByRole('button', { name: /Película 3D/ }).click();
    await orcamento.getByLabel('Quantidade').fill('2');
    await orcamento.getByLabel('Preço (R$)').fill('20');
    await orcamento.getByRole('button', { name: 'Incluir no orçamento' }).click();
    await expect(orcamento.getByRole('cell', { name: /^Película 3D/ })).toBeVisible();
    await expect(orcamento.getByText('R$ 290,00')).toBeVisible();
    // no celular e no tablet, quantidade e preço vêm juntos embaixo do nome; no computador, em colunas
    const linhaPelicula = orcamento.getByRole('row', { name: /Película 3D/ });
    const contaPelicula = linhaPelicula.getByText('2 × R$ 20,00');
    if (page.viewportSize()!.width < 900) await expect(contaPelicula).toBeVisible();
    else await expect(contaPelicula).toBeHidden();
    await expect(linhaPelicula.getByText('R$ 40,00')).toBeVisible();
    await page.screenshot({ path: `telas/${info.project.name}/os-orcamento-itens.png`, fullPage: true });
    await semRolagemLateral(page);
    await orcamento.getByRole('button', { name: 'Enviar para o cliente aprovar' }).click();
    await expect(orcamento.getByText('Orçamento enviado. Mande o link ao cliente.')).toBeVisible();
    await expect(page.getByText('Orçamento → Aguardando aprovação')).toBeVisible();
    const linkCliente = await orcamento.getByRole('link', { name: 'Abrir o link do cliente' }).getAttribute('href');
    expect(linkCliente).toMatch(/\/acompanhar\//);

    const cliente = await browser.newContext({ viewport: page.viewportSize(), locale: 'pt-BR' });
    const aba = await cliente.newPage();
    await aba.goto(linkCliente!);
    await expect(aba.getByRole('heading', { name: 'Orçamento do conserto' })).toBeVisible();
    await expect(aba.getByText('R$ 290,00')).toBeVisible();
    await expect(aba.getByText('R$ 87,00')).toBeVisible();
    await expect(aba.getByLabel('Pix copia e cola')).toHaveValue(/^000201.*br\.gov\.bcb\.pix.*\+5511987654321.*540587\.00.*6304[0-9A-F]{4}$/);
    await semRolagemLateral(aba);
    await aba.getByRole('button', { name: 'Aprovar orçamento' }).click();
    // a página recarrega com a decisão gravada (o aviso de sucesso dá lugar à data da aprovação)
    await expect(aba.getByText(/Aprovado em/)).toBeVisible();
    await aba.reload();
    await expect(aba.getByText(/Aprovado em/)).toBeVisible();
    await expect(aba.getByRole('button', { name: 'Aprovar orçamento' })).toHaveCount(0);
    await cliente.close();

    await page.reload();
    await expect(page.getByText('Cliente aprovou o orçamento pelo link')).toBeVisible();
    await expect(orcamento.getByText(/^Aprovado/)).toBeVisible();
    await expect(orcamento.getByRole('button', { name: 'Incluir no orçamento' })).toHaveCount(0);

    const sinal = page.getByRole('region', { name: 'Sinal' });
    await expect(sinal.getByLabel('Sinal recebido (R$)')).toHaveValue('87,00');
    await sinal.getByRole('button', { name: 'Registrar sinal' }).click();
    await expect(sinal.getByText('Sinal recebido: R$ 87,00')).toBeVisible();
    await expect(page.getByText('Sinal recebido: R$ 87,00 (Pix)')).toBeVisible();
  });

  await test.step('quadro da assistência: 4 colunas, painel da OS, avançar etapa, mudar situação com nota, anotar, técnico e previsão', async () => {
    await page.goto('/assistencia');
    await pronta(page);
    const emReparo = page.getByRole('region', { name: 'Em reparo' });
    await expect(emReparo.getByRole('link', { name: /^OS 000001/ })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Resumo da assistência' }).getByText('Abertas')).toBeVisible();
    await semRolagemLateral(page);
    // "Outra etapa": no cartão, no celular; no painel ao lado, no computador
    const estreita = page.viewportSize()!.width < 900;
    const cartao = emReparo.getByRole('listitem').filter({ has: page.getByRole('link', { name: /^OS 000001/ }) });
    const painel = page.getByRole('complementary', { name: 'iPhone 11 64 GB Preto' });
    const comOutras = estreita ? cartao : painel;
    if (!estreita) await expect(cartao.getByRole('button', { name: 'Outra etapa (OS 000001)' })).toBeHidden();
    for (const nome of ['Reparo pronto (OS 000001)', 'Outra etapa (OS 000001)']) {
      expect((await comOutras.getByRole('button', { name: nome }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await comOutras.getByRole('button', { name: 'Outra etapa (OS 000001)' }).click();
    const opcaoPeca = comOutras.getByRole('button', { name: 'Aguardando peça (OS 000001)' });
    expect((await opcaoPeca.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.screenshot({ path: `telas/${info.project.name}/assistencia-outra-etapa.png`, fullPage: true });
    // o que não volta pergunta antes, e cancelar não muda nada
    await comOutras.getByRole('button', { name: 'Sem conserto', exact: true }).click();
    const pergunta = page.getByRole('alertdialog', { name: 'Marcar OS 000001 como Sem conserto?' });
    await expect(pergunta).toBeVisible();
    await page.screenshot({ path: `telas/${info.project.name}/assistencia-pergunta-etapa.png` });
    await pergunta.getByRole('button', { name: 'Cancelar' }).click();
    await opcaoPeca.click();
    // "Aguardando peça" uma vez só no cartão, e "Peça chegou" num toque, com Desfazer
    await expect(cartao.getByRole('button', { name: 'Peça chegou (OS 000001)' })).toBeVisible();
    await expect(cartao.getByRole('link', { name: /^OS 000001/ }).getByText('Aguardando peça')).toHaveCount(1);
    await page.screenshot({ path: `telas/${info.project.name}/assistencia-quadro-painel.png`, fullPage: true });
    await semRolagemLateral(page);
    await cartao.getByRole('button', { name: 'Peça chegou (OS 000001)' }).click();
    await expect(cartao.getByRole('button', { name: 'Reparo pronto (OS 000001)' })).toBeVisible();
    await expect(page.getByText('OS 000001 agora está em Em reparo.')).toBeVisible();
    await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
    await expect(cartao.getByRole('button', { name: 'Peça chegou (OS 000001)' })).toBeVisible();
    await cartao.getByRole('button', { name: 'Peça chegou (OS 000001)' }).click();
    await expect(cartao.getByRole('button', { name: 'Reparo pronto (OS 000001)' })).toBeVisible();

    await page.getByRole('link', { name: 'Abrir a ficha da OS 000001' }).click();
    await pronta(page);
    await expect(page.getByText('Aguardando peça → Em reparo').first()).toBeVisible();
    await page.getByLabel('Mudar situação para').selectOption('pronto');
    await page.getByLabel('Nota (opcional, vai para o histórico)').fill('Testado e aprovado');
    await page.getByRole('button', { name: 'Mudar situação' }).click();
    await expect(page.getByText('Em reparo → Pronto')).toBeVisible();
    await expect(page.getByText('Testado e aprovado')).toBeVisible();
    await page.getByLabel('Anotação interna (o cliente não vê)').fill('Cliente avisado por telefone');
    await page.getByRole('button', { name: 'Guardar anotação' }).click();
    await expect(page.getByText('Cliente avisado por telefone')).toBeVisible();
    await page.getByLabel('Técnico', { exact: true }).selectOption({ label: 'Dona E2E' });
    await page.getByRole('button', { name: 'Salvar técnico e previsão' }).click();
    await expect(page.getByText('Técnico: Dona E2E')).toBeVisible();
    await semRolagemLateral(page);

    // fotos da OS: na ficha e na página do celular (aberta pelo QR Code)
    const urlFicha = page.url();
    if (info.project.name !== 'celular') await expect(page.getByRole('img', { name: /QR Code para abrir as fotos/ })).toBeVisible();
    await page.locator('#nova-foto-os').setInputFiles({ name: 'tela.png', mimeType: 'image/png', buffer: PNG_2X2 });
    const fotoOs = page.getByRole('img', { name: 'Foto 1 da OS' });
    await expect(fotoOs).toBeVisible();
    await expect.poll(() => fotoOs.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBeGreaterThan(0);
    await page.goto(`${urlFicha}/fotos`);
    await expect(page.getByRole('heading', { name: 'Fotos da OS 000001' })).toBeVisible();
    await expect(page.getByRole('img', { name: 'Foto 1 da OS' })).toBeVisible();
    await expect(page.getByText('Tirar foto')).toBeVisible();
    await semRolagemLateral(page);
  });

  await test.step('entregar a OS: desconto, Pix e dinheiro, laudo e garantia; peça sai do estoque e venda no caixa', async () => {
    await page.goto('/assistencia?status=pronto');
    await page.getByRole('link', { name: 'OS 000001' }).first().click();
    await pronta(page);
    const entregar = page.getByRole('region', { name: 'Entregar ao cliente' });
    await expect(entregar.getByText('R$ 290,00').first()).toBeVisible();
    await expect(entregar.getByText('Sinal já pago')).toBeVisible();
    await entregar.getByLabel('Desconto (R$)').fill('10');
    await entregar.getByLabel('Valor (R$)').fill('100');
    await entregar.getByRole('button', { name: 'Dividir em outra forma' }).click();
    await expect(entregar.getByLabel('Forma 2')).toHaveValue('dinheiro');
    await expect(entregar.getByText('Pagamento fechado.')).toBeVisible();
    await entregar.getByLabel('Laudo técnico').fill('Tela trocada, Face ID testado e funcionando.');
    await expect(entregar.getByLabel('Garantia do reparo (dias)')).toHaveValue('90');
    await semRolagemLateral(page);
    await entregar.getByRole('button', { name: 'Entregar ao cliente' }).click();
    const entrega = page.getByRole('region', { name: 'Entrega', exact: true });
    await expect(entrega.getByText(/^Até .* \(90 dias\)$/)).toBeVisible();
    await expect(entrega.getByRole('link', { name: /VD \d{6} · R\$ 280,00/ })).toBeVisible();
    await expect(page.getByText(/Pronto → Entregue/)).toBeVisible();
    await expect(page.getByRole('region', { name: 'Andamento' })).toHaveCount(0);
    await page.getByRole('link', { name: 'Imprimir comprovante (A4)' }).click();
    await expect(page.getByRole('heading', { name: 'Comprovante de entrega OS 000001' })).toBeVisible();
    await expect(page.getByText('Tela trocada, Face ID testado e funcionando.', { exact: false })).toBeVisible();
    await expect(page.getByText(/garante o serviço feito e as peças trocadas por 90 dias/)).toBeVisible();
    await page.goto('/estoque/produtos?busca=Película');
    await pronta(page);
    await page.goto('/caixa');
    await expect(page.getByText(/Venda VD \d{6}/).first()).toBeVisible();
  });

  await test.step('devolver valor da entrega da OS: sem cancelar a venda, reembolso no caixa e nota na OS', async () => {
    await page.goto('/assistencia?status=entregue');
    await page.getByRole('link', { name: 'OS 000001' }).first().click();
    await pronta(page);
    const urlOs = page.url();
    await page.getByRole('region', { name: 'Entrega', exact: true }).getByRole('link', { name: /VD \d{6}/ }).click();
    await pronta(page);
    await expect(page.getByText('Cancelar esta venda')).toHaveCount(0);
    const devolver = page.locator('details').filter({ has: page.locator('summary', { hasText: 'Devolver valor ao cliente' }) });
    await devolver.locator('summary').click();
    await devolver.getByLabel(/Troca de tela/).check();
    await devolver.getByLabel('Reembolso em').selectOption('pix');
    await devolver.getByLabel('Motivo da devolução').fill('Serviço não resolveu');
    await expect(devolver.getByText(/^Devolver R\$ [\d.,]+ ao cliente\.$/)).toBeVisible();
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/os-devolver-valor.png`, fullPage: true });
    await devolver.getByRole('button', { name: 'Devolver valor' }).click();
    await expect(page.getByRole('alertdialog').getByText('A peça usada no reparo não volta ao estoque.', { exact: false })).toBeVisible();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Devolver valor' }).click();
    await expect(page.getByText(/^Valor devolvido: R\$ [\d.,]+ saiu do caixa\./)).toBeVisible();
    await expect(page.getByRole('region', { name: 'Devoluções' }).getByText(/Troca de tela/)).toBeVisible();
    await page.goto(urlOs);
    await expect(page.getByRole('region', { name: 'Histórico' }).getByText(/Valor devolvido ao cliente: R\$ [\d.,]+ em Pix · Serviço não resolveu/)).toBeVisible();
  });

  await test.step('cancelar OS: só o dono, com motivo; sai das abertas e fica no histórico', async () => {
    // nova OS com o passo Orçamento: rascunho guardado no navegador e orçamento já enviado ao criar
    await page.goto('/assistencia/nova');
    await pronta(page);
    await page.getByLabel('Buscar cliente').fill('Maria');
    await page.getByRole('button', { name: /Maria Souza/ }).click();
    await page.getByLabel('IMEI ou número de série').fill(imeiAleatorio());
    await page.getByLabel('Aparelho *').fill('Galaxy A54 128 GB');
    await page.getByRole('button', { name: 'Usar “Galaxy A54 128 GB” como digitei' }).click();
    await page.locator('.pilula-marcar', { hasText: /^Bateria$/ }).click();
    await expect(page.getByText(/Rascunho salvo às/)).toBeVisible();
    await page.reload();
    await pronta(page);
    await expect(page.getByLabel('Aparelho *')).toHaveValue('Galaxy A54 128 GB');
    await page.getByRole('button', { name: 'Continuar', exact: true }).click();
    await page.getByRole('button', { name: 'Liga: Não testado' }).click();
    await page.getByRole('button', { name: 'Continuar para o orçamento' }).click();
    const incluir = page.getByRole('group', { name: 'Incluir no orçamento' });
    await incluir.getByLabel('Serviço', { exact: true }).selectOption({ label: 'Troca de tela' });
    await expect(incluir.getByLabel('Preço (R$)')).toHaveValue('250,00');
    await incluir.getByRole('button', { name: 'Incluir no orçamento' }).click();
    await incluir.getByLabel('Serviço', { exact: true }).selectOption('avulso');
    await incluir.getByLabel('Descrição do serviço').fill('Limpeza interna');
    await incluir.getByLabel('Preço (R$)').fill('30');
    await incluir.getByRole('button', { name: 'Incluir no orçamento' }).click();
    await expect(page.getByText('R$ 280,00')).toBeVisible();
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/assistencia-nova-orcamento.png`, fullPage: true });
    await page.getByRole('button', { name: 'Criar OS e enviar orçamento' }).click();
    await expect(page.getByText('OS 000002 aberta.', { exact: false })).toBeVisible();
    await expect(page.locator('.situacao-os-aguardando_aprovacao').first()).toHaveText('Aguardando aprovação');
    await expect(page.getByRole('region', { name: 'Orçamento' }).getByText('R$ 280,00').first()).toBeVisible();
    await page.getByText('Cancelar OS 000002').click();
    await page.getByRole('button', { name: 'Cancelar a OS' }).click();
    expect(await page.getByLabel('Motivo do cancelamento').evaluate((e) => (e as HTMLInputElement).validity.valid)).toBe(false); // obrigatório
    await page.getByLabel('Motivo do cancelamento').fill('Aberta em duplicidade');
    await semRolagemLateral(page);
    await page.getByRole('button', { name: 'Cancelar a OS' }).click();
    await expect(page.getByText('OS 000002 cancelada. O motivo ficou no histórico.')).toBeVisible();
    await expect(page.locator('.situacao-os-cancelada').first()).toHaveText('Cancelada');
    await expect(page.getByRole('region', { name: 'Histórico' }).getByText('Cancelada · Aberta em duplicidade')).toBeVisible();
    await expect(page.getByText('Cancelar OS 000002')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Andamento' })).toHaveCount(0);
    await page.screenshot({ path: `telas/${info.project.name}/os-cancelada.png`, fullPage: true });
    await page.goto('/assistencia?ver=lista');
    await pronta(page);
    await expect(page.getByRole('link', { name: 'OS 000002' })).toHaveCount(0);
    await page.goto('/assistencia?status=cancelada');
    await expect(page.getByRole('link', { name: 'OS 000002' })).toBeVisible();
  });

  await test.step('financeiro: conta mensal, baixa parcial e cartões a receber', async () => {
    await page.goto('/financeiro');
    await pronta(page);
    await expect(page.getByRole('heading', { name: 'Financeiro' })).toBeVisible();
    await expect(page.getByText('Saldo em caixa e bancos')).toBeVisible();
    await expect(page.getByText('Taxas de cartão no mês')).toBeVisible();
    // ⓘ dos cartões: balão suspenso, um por vez, sem esticar os cartões nem sair da tela
    const receber = page.getByLabel('O que é o valor A receber');
    const pagar = page.getByLabel('O que é o valor A pagar');
    const balaoReceber = page.getByText('O que ainda falta entrar');
    const balaoPagar = page.getByText('O que a loja ainda precisa pagar');
    const cartao = page.locator('.cartao-com-ajuda').first();
    const altura = (await cartao.boundingBox())!.height;
    const naTela = async (nome: string) => {
      const caixa = (await page.locator('.balao-explicacao[data-aberto]').boundingBox())!;
      expect(caixa.x, nome).toBeGreaterThanOrEqual(0);
      expect(caixa.x + caixa.width, nome).toBeLessThanOrEqual(page.viewportSize()!.width);
    };
    await receber.click();
    await expect(balaoReceber).toBeVisible();
    await expect(cartao.getByText('Já vencido:')).toBeVisible();
    expect((await cartao.boundingBox())!.height).toBe(altura);
    await naTela('A receber');
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/financeiro-ajuda.png`, animations: 'disabled' });
    await receber.click();
    await expect(balaoReceber).toBeHidden();
    // passar o mouse abre; abrir outro fecha o primeiro
    await page.mouse.move(0, 0);
    await receber.hover();
    await expect(balaoReceber).toBeVisible();
    await page.mouse.move(0, 0);
    await expect(balaoReceber).toBeHidden();
    await pagar.click();
    await expect(balaoPagar).toBeVisible();
    await naTela('A pagar');
    await page.screenshot({ path: `telas/${info.project.name}/financeiro-ajuda-pagar.png`, animations: 'disabled' });
    await page.keyboard.press('Escape');
    await expect(balaoPagar).toBeHidden();
    // teclado abre; tocar fora fecha
    await receber.focus();
    await page.keyboard.press('Enter');
    await expect(balaoReceber).toBeVisible();
    await page.getByRole('heading', { name: 'Financeiro' }).click();
    await expect(balaoReceber).toBeHidden();
    await expect(page.getByRole('link', { name: 'Exportar para o contador' })).toHaveAttribute('href', '/financeiro/contador');
    await semRolagemLateral(page);
    await page.getByRole('link', { name: 'Novo lançamento' }).click();
    await pronta(page);
    // a receber: avisa que a venda no cartão já tem conta, para o repasse não ser lançado de novo
    const avisoCartao = page.getByText('Vendeu no cartão pelo Givtec?');
    await expect(avisoCartao).toBeHidden();
    await page.getByRole('radio', { name: 'A receber' }).click();
    await expect(avisoCartao).toBeVisible();
    await expect(avisoCartao.getByRole('link', { name: 'Contas a receber' })).toHaveAttribute('href', '/financeiro?tipo=receber');
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/financeiro-nova-receber.png`, fullPage: true });
    await fotoEscura(page, `telas/${info.project.name}/escuro/financeiro-nova-receber.jpg`);
    await page.getByRole('radio', { name: 'A pagar' }).click();
    await expect(avisoCartao).toBeHidden();
    await page.getByLabel('Descrição').fill('Aluguel da loja');
    await page.getByLabel('Valor (R$)').fill('1.500,00');
    await page.getByLabel('Categoria').fill('Aluguel');
    await expect(page.getByLabel('Fixa ou variável')).toHaveValue('fixa');
    await page.getByRole('radio', { name: 'Todo mês' }).click();
    await page.getByLabel('Quantos meses').fill('12');
    await semRolagemLateral(page);
    await page.getByRole('button', { name: 'Lançar conta' }).click();
    await expect(page.getByText('Conta lançada.')).toBeVisible();
    await expect(page.getByRole('cell', { name: 'Aluguel da loja (1/12)', exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'Pagar Aluguel da loja (1/12)' }).click();
    const valorPago = page.getByLabel('Valor pago (R$)');
    await expect(valorPago).toHaveValue('1500,00');
    await valorPago.fill('500');
    await page.getByRole('button', { name: 'Registrar pagamento' }).click();
    await expect(page.getByText('Baixa parcial registrada.')).toBeVisible();
    await expect(page.getByText('falta R$ 1.000,00')).toBeVisible();
    // abre em vencidas + 30 dias, e o total da lista é o do cartão "A pagar"
    const atalhos = page.getByRole('navigation', { name: 'Filtrar contas' });
    const resumoLista = page.locator('.resumo-contas');
    await expect(atalhos.getByRole('link', { name: 'Próximos 30 dias' })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('cell', { name: 'Aluguel da loja (3/12)', exact: true })).toHaveCount(0);
    await expect(resumoLista).toContainText(/contas? até \d{2}\/\d{2}\/\d{4}/);
    const cartaoPagar = (await page.locator('.cartao-numero').filter({ has: pagar }).locator('strong').first().innerText()).trim();
    await expect(resumoLista.locator('strong')).toHaveText(cartaoPagar);
    await areaDeToque(atalhos.getByRole('link'));
    // todos os atalhos à vista, sem rolar de lado
    for (const a of await atalhos.getByRole('link').all()) { const c = (await a.boundingBox())!; expect(c.x + c.width).toBeLessThanOrEqual(page.viewportSize()!.width); }
    await atalhos.getByRole('link', { name: 'Todas' }).click();
    await expect(resumoLista).toContainText('contas em aberto');
    // a última parcela cai no ano que vem (só em janeiro as 12 cabem no mesmo ano): a data mostra o ano
    await expect(page.getByRole('row').filter({ hasText: 'Aluguel da loja (12/12)' }).locator('td[data-rotulo="Vencimento"]')).toContainText(new Date().getMonth() === 0 ? /\d{2}\/12/ : /\d{2}\/\d{2}\/\d{4}/);
    await semRolagemLateral(page);
    await pronta(page);
    await page.screenshot({ path: `telas/${info.project.name}/financeiro-todas.png`, fullPage: true });
    await atalhos.getByRole('link', { name: 'Próximos 30 dias' }).click();
    await expect(page.getByRole('cell', { name: 'Aluguel da loja (3/12)', exact: true })).toHaveCount(0);
    // contas: no celular, a categoria vai junto da data; no computador, tabela inteira. As ações ficam nos dois
    const contasCurtas = (page.viewportSize()?.width ?? 1280) < 900;
    const aluguel = page.getByRole('row').filter({ hasText: 'Aluguel da loja (1/12)' });
    for (const r of ['Vencimento', 'Descrição', 'Valor', 'Situação']) await expect(aluguel.locator(`td[data-rotulo="${r}"]`), r).toBeVisible();
    for (const r of ['Categoria', 'Origem']) await expect(aluguel.locator(`td[data-rotulo="${r}"]`), r).toBeVisible({ visible: !contasCurtas });
    await expect(aluguel.locator('.detalhes-conta')).toBeVisible({ visible: contasCurtas });
    await expect(aluguel.locator('.detalhes-conta')).toContainText('Aluguel');
    await expect(page.getByRole('columnheader', { name: 'Origem' })).toBeVisible({ visible: !contasCurtas });
    for (const acao of ['Pagar', 'Editar']) {
      const botao = aluguel.getByRole('link', { name: `${acao} Aluguel da loja (1/12)` });
      await expect(botao).toBeVisible();
      if (contasCurtas) expect((await botao.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    if (contasCurtas) expect((await aluguel.boundingBox())!.height).toBeLessThan(170);
    await page.screenshot({ path: `telas/${info.project.name}/financeiro-lista.png`, fullPage: true });
    await semRolagemLateral(page);
    // planilha do contador: a baixa de R$ 500,00 sai como pagamento
    const planilha = await page.request.get('/financeiro/contador');
    expect(planilha.headers()['content-disposition']).toMatch(/financeiro-\d{4}-\d{2}-01-a-/);
    expect(await planilha.text()).toMatch(/Pagamento;Aluguel da loja \(1\/12\);Aluguel;Fixa;;;[\d/]+;;500,00/);
    await page.getByRole('navigation', { name: 'Tipo de conta' }).getByRole('link', { name: 'Contas a receber' }).click();
    await atalhos.getByRole('link', { name: 'Todas' }).click();
    await expect(page.getByText(/Crédito 3x/).first()).toBeVisible();
    await semRolagemLateral(page);
    await pronta(page);
    await page.screenshot({ path: `telas/${info.project.name}/financeiro-receber.png`, fullPage: true });

    // contas onde o dinheiro fica: transferência e extrato (a baixa saiu da conta bancária)
    await page.getByRole('link', { name: /Saldo em caixa e bancos/ }).click();
    await pronta(page);
    await expect(page.getByRole('heading', { name: 'Contas e saldos' })).toBeVisible();
    await expect(page.getByLabel('De', { exact: true })).toHaveValue(/.+/);
    await page.getByLabel('Valor (R$)').first().fill('100');
    await page.getByRole('button', { name: 'Transferir' }).click();
    await expect(page.getByText('Transferência registrada.')).toBeVisible();
    await semRolagemLateral(page);
    await page.locator('.lista-contas').getByRole('link', { name: 'Conta bancária' }).click();
    await pronta(page);
    await expect(page.getByRole('heading', { name: 'Conta bancária' })).toBeVisible();
    await expect(page.getByText('Transferência de Caixa da loja')).toBeVisible();
    await expect(page.getByRole('cell', { name: /Aluguel da loja \(1\/12\)/ })).toBeVisible();
    await expect(page.getByText('-R$ 500,00')).toBeVisible();
    await semRolagemLateral(page);

    // ajustar saldo: dinheiro que a loja já tinha antes do sistema entra na conta do caixa
    await page.goto('/financeiro/contas');
    await pronta(page);
    await page.getByLabel('Conta', { exact: true }).selectOption({ label: 'Caixa da loja' });
    await page.getByLabel('Valor (R$)').last().fill('250,00');
    await page.getByLabel('Motivo').fill('Dinheiro que já existia');
    await page.getByRole('button', { name: 'Ajustar saldo' }).click();
    await expect(page.getByText('Saldo ajustado.')).toBeVisible();
    await page.locator('.lista-contas').getByRole('link', { name: 'Caixa da loja' }).click();
    await pronta(page);
    await expect(page.getByRole('cell', { name: 'Ajuste: Dinheiro que já existia' })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'Ajuste de saldo' })).toBeVisible();
    await semRolagemLateral(page);
  });

  await test.step('financeiro: editar conta (só esta e as próximas) e cancelar', async () => {
    await page.goto('/financeiro/nova');
    await pronta(page);
    await page.getByLabel('Descrição').fill('Internet');
    await page.getByLabel('Valor (R$)').fill('100,00');
    await page.getByRole('radio', { name: 'Todo mês' }).click();
    await page.getByLabel('Quantos meses').fill('3');
    await page.getByRole('button', { name: 'Lançar conta' }).click();
    await expect(page.getByText('Conta lançada.')).toBeVisible();
    await page.getByRole('navigation', { name: 'Filtrar contas' }).getByRole('link', { name: 'Todas' }).click();
    await page.getByRole('link', { name: 'Editar Internet (1/3)' }).click();
    await pronta(page);
    await expect(page.getByLabel('Descrição')).toHaveValue('Internet');
    await page.getByLabel('Descrição').fill('Internet da loja');
    await page.getByLabel('Valor (R$)').fill('120,00');
    await page.getByLabel('Esta e as próximas em aberto').check();
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/financeiro-editar.png`, fullPage: true });
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(page.getByText('Conta alterada.')).toBeVisible();
    await expect(page.getByRole('row', { name: /Internet da loja \(3\/3\).*R\$\s120,00/ })).toBeVisible();

    await page.getByRole('link', { name: 'Editar Internet da loja (3/3)' }).click();
    await pronta(page);
    await page.getByRole('button', { name: 'Cancelar esta conta' }).click();
    await page.getByRole('button', { name: 'Cancelar conta', exact: true }).click();
    await expect(page.getByText('Conta cancelada.')).toBeVisible();
    await expect(page.getByRole('cell', { name: 'Internet da loja (3/3)', exact: true })).toHaveCount(0);
    await semRolagemLateral(page);
  });

  await test.step('fornecedor na conta: nome novo, lista de contas e Configurações', async () => {
    await page.goto('/financeiro/nova');
    await pronta(page);
    await page.getByLabel('Descrição').fill('Conta de luz');
    await page.getByLabel('Valor (R$)').fill('90,00');
    await page.getByLabel('Fornecedor (opcional)').fill('Companhia de Energia');
    await page.getByRole('radio', { name: 'A receber' }).click();
    await expect(page.getByLabel('Cliente (opcional)')).toHaveValue('');
    await page.getByRole('radio', { name: 'A pagar' }).click();
    await expect(page.getByLabel('Fornecedor (opcional)')).toHaveValue('Companhia de Energia');
    await semRolagemLateral(page);
    await page.getByRole('button', { name: 'Lançar conta' }).click();
    await expect(page.getByText('Conta lançada.')).toBeVisible();
    await expect(page.getByRole('cell', { name: /Conta de luz\s*Companhia de Energia/ })).toBeVisible();
    await semRolagemLateral(page);

    await page.goto('/configuracoes?aba=listas');
    await pronta(page);
    const lista = (titulo: string) => page.locator('.lista-editavel').filter({ has: page.getByRole('heading', { name: titulo }) });
    const contas = lista('Fornecedores de contas');
    await expect(contas.getByText('Companhia de Energia', { exact: true })).toBeVisible();
    await expect(lista('Fornecedores de aparelhos').getByText('Companhia de Energia')).toHaveCount(0);
    await page.getByRole('button', { name: 'Adicionar em Fornecedores de contas' }).click();
    await page.getByLabel('Novo item em Fornecedores de contas').fill('Internet da loja');
    await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
    await expect(contas.getByText('Internet da loja', { exact: true })).toBeVisible();
    await areaDeToque(contas.locator('.tirar-marcador'), 28);
    await areaDeToque(page.locator('.pilula-adicionar'));
    await contas.getByRole('button', { name: 'Desativar Internet da loja' }).click();
    await expect(contas.getByText('Desativados (1)')).toBeVisible();
    await semRolagemLateral(page);
  });

  await test.step('crediário: limite definido na própria venda, venda em 2x no PDV e recebimento da parcela', async () => {
    await page.goto('/vender');
    await pronta(page);
    await page.getByLabel('Buscar aparelho ou produto').fill('Película');
    await page.getByRole('button', { name: 'Adicionar Película 3D' }).click();
    await page.getByLabel('Buscar cliente (opcional)').fill('Maria');
    await page.getByRole('button', { name: /Maria Souza/ }).click();
    await page.getByRole('button', { name: 'Crediário', exact: true }).click();
    await page.getByLabel('Parcelas do crediário').selectOption('2');
    await expect(page.getByLabel('Primeiro vencimento')).toHaveValue(/^\d{4}-\d{2}-\d{2}$/);
    // sem limite: avisa antes de finalizar e o dono define ali mesmo, sem perder a venda
    const limite = page.getByRole('group', { name: 'Limite do crediário' });
    const finalizar = page.getByRole('button', { name: /^Finalizar venda/ });
    // no celular o Finalizar dá lugar a "Ver o que falta" (melhoria 13)
    const verOQueFalta = page.getByRole('button', { name: 'Ver o que falta' });
    const naoFinaliza = () => ((page.viewportSize()?.width ?? 1280) < 900 ? expect(verOQueFalta).toBeVisible() : expect(finalizar).toBeDisabled());
    await expect(limite.getByText('Sem limite')).toBeVisible();
    await naoFinaliza();
    if (await verOQueFalta.isVisible()) {
      await expect(page.getByRole('group', { name: 'Fechar a venda' })).toContainText('O limite do crediário não cobre esta venda.');
      await verOQueFalta.click();
      await expect(limite.getByLabel('Limite para este cliente (R$)')).toBeFocused();
    }
    await limite.getByLabel('Limite para este cliente (R$)').fill('1.000,00');
    await expect(limite.getByText('Esta venda usa R$ 19,90. Sobram R$ 980,10.')).toBeVisible();
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/vender-crediario-sem-limite.png`, fullPage: true });
    await fotoEscura(page, `telas/${info.project.name}/escuro/vender-crediario-sem-limite.jpg`);
    // limite menor que a venda: salva, mostra quanto falta e deixa aumentar
    await limite.getByLabel('Limite para este cliente (R$)').fill('10,00');
    await limite.getByRole('button', { name: 'Salvar limite e continuar' }).click();
    await expect(limite.getByText('Disponível R$ 10,00')).toBeVisible();
    await expect(limite.getByText('Esta venda usa R$ 19,90. Faltam R$ 9,90 de limite.')).toBeVisible();
    await naoFinaliza();
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/vender-crediario-falta-limite.png`, fullPage: true });
    // venda dividida: só a parte no crediário usa o limite
    await page.getByRole('button', { name: 'Dividir', exact: true }).click();
    await page.getByLabel('Valor do pagamento 1 (R$)').fill('5,00');
    await expect(limite.getByText('Esta venda usa R$ 5,00. Sobram R$ 5,00.')).toBeVisible();
    await page.getByRole('button', { name: 'Crediário', exact: true }).click();
    await page.getByLabel('Parcelas do crediário').selectOption('2');
    await limite.getByLabel('Limite para este cliente (R$)').fill('1.000,00');
    await limite.getByRole('button', { name: 'Salvar limite e continuar' }).click();
    await expect(limite.getByText('Disponível R$ 1.000,00')).toBeVisible();
    await expect(page.getByLabel('Parcelas do crediário')).toHaveValue('2');
    await expect(finalizar).toBeEnabled();
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/vender-crediario-com-limite.png`, fullPage: true });
    await finalizar.click();
    await expect(page.getByText(/Venda VD \d{6} finalizada/)).toBeVisible();

    await page.goto('/financeiro/crediario');
    await pronta(page);
    await expect(page.locator('.cartao-numero').filter({ hasText: 'Em aberto' })).toContainText('cliente');
    await page.getByRole('region', { name: 'Clientes com crediário' }).getByRole('link', { name: 'Maria Souza' }).click();
    const credito = page.getByRole('region', { name: 'Maria Souza', exact: true });
    // no celular e no tablet, o rótulo da coluna (CSS) entra no nome da célula
    await expect(credito.getByRole('cell', { name: /^(Parcela )?1 de 2$/ })).toBeVisible();
    await expect(credito.getByText('Limite do cliente')).toBeVisible();
    await expect(credito.getByRole('link', { name: /^VD \d{6} · Película 3D$/ })).toBeVisible();
    await expect(credito.getByRole('link', { name: 'Abrir WhatsApp para cobrar' })).toHaveAttribute('href', /wa\.me/);
    await semRolagemLateral(page);
    // baixa parcial: a parcela continua em aberto
    await credito.getByRole('link', { name: 'Baixa parcial' }).click();
    await credito.getByLabel('Valor recebido agora (R$)').fill('2,00');
    await credito.getByRole('button', { name: 'Registrar recebimento' }).click();
    await expect(credito.getByText('Pagamento parcial registrado.')).toBeVisible();
    await expect(credito.getByRole('row', { name: /1 de 2.*de R\$ 9,95/ })).toBeVisible();
    await tabelasSemRolagem(page, credito); // com "(de R$ ...)", a linha mais larga
    // receber o resto: quitada, a linha fica como paga e o botão passa para a 2 de 2
    await credito.getByRole('link', { name: 'Receber parcela 1 de 2 de Maria Souza' }).click();
    await credito.getByRole('button', { name: 'Registrar recebimento' }).click();
    await expect(credito.getByText('Parcela quitada.')).toBeVisible();
    await expect(credito.getByRole('row', { name: /1 de 2.*Paga/ })).toBeVisible();
    await expect(credito.getByRole('link', { name: 'Receber parcela 2 de 2 de Maria Souza' })).toBeVisible();
    await semRolagemLateral(page);
  });

  await test.step('quanto sobrou: resultado do mês e fluxo de caixa previsto', async () => {
    await page.goto('/financeiro');
    await page.getByRole('link', { name: 'Quanto sobrou' }).click();
    await pronta(page);
    await expect(page.getByRole('heading', { name: /^Resultado de / })).toBeVisible();
    await expect(page.getByText('Margem das vendas')).toBeVisible();
    await expect(page.getByRole('row', { name: /Aluguel.*Fixa/ })).toBeVisible();
    await expect(page.getByRole('rowheader', { name: /Até 30 dias/ })).toBeVisible();
    await semRolagemLateral(page);
    await page.getByRole('link', { name: '‹ Mês anterior' }).click();
    await expect(page.getByRole('link', { name: 'Próximo mês ›' })).toBeVisible();
  });

  await test.step('clientes: ficha 360º, aniversário, aniversariantes, pós-venda e cadastro', async () => {
    await page.goto('/clientes');
    await pronta(page);
    await semRolagemLateral(page);
    await expect(page.getByRole('heading', { name: /^\d+ clientes?$/ })).toBeVisible();
    // a busca tem a altura de um campo comum (antes esticava até ~390px)
    const buscaClientes = page.getByLabel('Buscar cliente por nome, WhatsApp ou CPF');
    expect((await buscaClientes.boundingBox())!.height).toBeLessThan(60);
    // a dica diz o que a busca aceita e aparece inteira, também em celular de 360px
    await expect(buscaClientes).toHaveAttribute('placeholder', 'Nome, WhatsApp ou CPF');
    const tamanho = page.viewportSize()!;
    if (tamanho.width < 400) await page.setViewportSize({ width: 360, height: tamanho.height });
    const sobra = await buscaClientes.evaluate((campo: HTMLInputElement) => {
      const c = getComputedStyle(campo);
      const dica = document.createElement('span');
      dica.textContent = campo.placeholder;
      Object.assign(dica.style, { position: 'absolute', whiteSpace: 'nowrap', fontFamily: c.fontFamily, letterSpacing: c.letterSpacing, fontSize: getComputedStyle(campo, '::placeholder').fontSize });
      document.body.append(dica);
      const largura = dica.getBoundingClientRect().width;
      dica.remove();
      return campo.getBoundingClientRect().width - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight) - 2 - largura;
    });
    expect(sobra).toBeGreaterThanOrEqual(0);
    await page.setViewportSize(tamanho);
    for (const texto of ['(11) 98765-4321', '529.982.247-25']) {
      await buscaClientes.fill(texto);
      await page.getByRole('button', { name: 'Buscar', exact: true }).click();
      await expect(page.getByRole('heading', { name: '1 cliente encontrado' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Maria Souza' }).first()).toBeVisible();
    }
    await page.goto('/clientes');
    await pronta(page);
    await page.getByRole('link', { name: 'Maria Souza' }).first().click();
    const resumo = page.getByRole('region', { name: 'Maria Souza' });
    await expect(resumo.getByText('Cliente desde')).toBeVisible();
    await expect(resumo.getByText('Aparelhos comprados')).toBeVisible();
    await semRolagemLateral(page);
    await resumo.getByRole('link', { name: 'Ver ficha completa' }).click();
    await pronta(page);
    await expect(page.getByRole('heading', { name: 'Maria Souza', level: 1 })).toBeVisible();
    await expect(page.locator('.cartao-numero').filter({ hasText: 'Total gasto' })).not.toContainText('R$ 0,00');
    await expect(page.getByRole('region', { name: 'Garantias ativas' }).getByText(/iPhone 13 128 GB Meia-noite/).first()).toBeVisible();
    const hojeDiaMes = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' }).format(new Date());
    await page.getByLabel('Aniversário').fill(hojeDiaMes);
    await page.getByLabel('E-mail (opcional)').fill('maria@exemplo.com');
    await page.getByRole('button', { name: 'Salvar cliente' }).click();
    await expect(page.getByText('Cliente salvo.')).toBeVisible();
    await semRolagemLateral(page);

    await page.goto('/clientes?ver=aniversariantes');
    await pronta(page);
    await expect(page.getByRole('link', { name: 'Maria Souza', exact: true })).toBeVisible();
    await expect(page.getByText(/^Hoje · \d{2}\/\d{2}$/).first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Abrir WhatsApp de Maria Souza' })).toHaveAttribute('href', /wa\.me\/55\d+\?text=.*anivers/);
    await semRolagemLateral(page);
    await page.getByRole('link', { name: 'Pós-venda' }).click();
    await expect(page.getByRole('heading', { name: 'Pós-venda: quem comprou há' })).toBeVisible();
    await page.getByRole('link', { name: /^15 dias · \d+$/ }).click();
    await expect(page.getByText('Pedir avaliação no Google')).toBeVisible();
    await semRolagemLateral(page);

    await page.goto('/clientes/novo');
    await pronta(page);
    await page.getByLabel('Nome').fill('João Teste');
    await page.getByLabel('WhatsApp').fill('(11) 91234-5678');
    const indicado = page.getByRole('textbox', { name: 'Indicado por (opcional)' });
    await indicado.fill('Zzz ninguém');
    await expect(page.getByText('Nenhum cliente encontrado. Quem indicou precisa já ser cliente.')).toBeVisible();
    await indicado.fill('maria so');
    const opcao = page.getByRole('list', { name: 'Clientes encontrados' }).getByRole('button', { name: /^Maria Souza/ });
    await expect(opcao).toBeVisible();
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/cliente-indicado-lista.png`, fullPage: true, animations: 'disabled' });
    await fotoEscura(page, `telas/${info.project.name}/cliente-indicado-lista-escuro.jpg`);
    await opcao.click();
    const grupo = page.getByRole('group', { name: 'Indicado por (opcional)' });
    await expect(grupo.getByText('Maria Souza')).toBeVisible();
    // "Trocar" e desistir mantém quem estava
    await grupo.getByRole('button', { name: 'Trocar' }).click();
    await page.getByRole('button', { name: 'Manter Maria Souza' }).click();
    await expect(grupo.getByText('Maria Souza')).toBeVisible();
    await page.screenshot({ path: `telas/${info.project.name}/cliente-indicado-escolhido.png`, fullPage: true });
    await page.getByRole('button', { name: 'Cadastrar cliente' }).click();
    await expect(page.getByText('Cliente cadastrado.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'João Teste' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Maria Souza', exact: true })).toBeVisible();
    await semRolagemLateral(page);
  });

  await test.step('a vendedora não vê faturamento no caixa nem gasto e crediário do cliente', async () => {
    const contexto = await browser.newContext({ viewport: page.viewportSize(), locale: 'pt-BR' });
    const outra = await contexto.newPage();
    await outra.goto('/entrar');
    await pronta(outra);
    await outra.getByLabel('E-mail').fill(vendedora);
    await outra.getByLabel('Senha', { exact: true }).fill(SENHA);
    await outra.getByRole('button', { name: 'Entrar' }).click();
    await expect(outra.getByRole('heading', { name: /^(Bem-vindo|Boa|Bom)/ })).toBeVisible();
    await outra.goto('/caixa');
    await expect(outra.getByRole('heading', { name: 'Caixa e contas' })).toBeVisible();
    await expect(outra.getByText('Vendas hoje')).toHaveCount(0);
    await outra.goto('/clientes');
    await pronta(outra);
    await expect(outra.getByRole('columnheader', { name: 'Total gasto' })).toHaveCount(0);
    await expect(outra.getByRole('columnheader', { name: 'Crediário' })).toHaveCount(0);
    await outra.getByRole('link', { name: 'Maria Souza' }).first().click();
    const resumo = outra.getByRole('region', { name: 'Maria Souza' });
    await expect(resumo.getByText('Cliente desde')).toBeVisible();
    await expect(resumo.getByText(/R\$/)).toHaveCount(0);
    await resumo.getByRole('link', { name: 'Ver ficha completa' }).click();
    await pronta(outra);
    await expect(outra.getByRole('heading', { name: 'Maria Souza', level: 1 })).toBeVisible();
    await expect(outra.locator('.cartao-numero').filter({ hasText: 'Compras' })).toBeVisible();
    await expect(outra.locator('.cartao-numero').filter({ hasText: 'Total gasto' })).toHaveCount(0);
    await expect(outra.locator('.cartao-numero').filter({ hasText: 'Crediário' })).toHaveCount(0);
    await expect(outra.getByRole('region', { name: 'Garantias ativas' }).getByText(/R\$/)).toHaveCount(0);
    await semRolagemLateral(outra);
    // Vendas: a lista e a quantidade, sem a soma (que é o faturamento)
    await outra.goto('/vendas');
    await expect(outra.locator('.resumo-vendas')).toContainText(/\d+ vendas? hoje/);
    await expect(outra.locator('.resumo-vendas')).not.toContainText('R$');
    // Vender no crediário: ela vê que falta limite e a quem pedir, mas não define
    await outra.goto('/vender');
    await pronta(outra);
    await outra.getByLabel('Buscar aparelho ou produto').fill('Película');
    await outra.getByRole('button', { name: 'Adicionar Película 3D' }).click();
    await outra.getByLabel('Buscar cliente (opcional)').fill('João');
    await outra.getByRole('button', { name: /João Teste/ }).click();
    await outra.getByRole('button', { name: 'Crediário', exact: true }).click();
    const limite = outra.getByRole('group', { name: 'Limite do crediário' });
    await expect(limite.getByText('Sem limite')).toBeVisible();
    await expect(limite.getByText(/Peça ao dono ou ao gerente para definir o limite de João Teste/)).toBeVisible();
    await expect(limite.getByLabel('Limite para este cliente (R$)')).toHaveCount(0);
    if ((outra.viewportSize()?.width ?? 1280) < 900) await expect(outra.getByRole('button', { name: 'Ver o que falta' })).toBeVisible();
    else await expect(outra.getByRole('button', { name: /^Finalizar venda/ })).toBeDisabled();
    await semRolagemLateral(outra);
    await outra.screenshot({ path: `telas/${info.project.name}/vender-crediario-sem-permissao.png`, fullPage: true });
    // na troca, quem não faz entrada no estoque não cadastra modelo: vê a quem pedir
    await outra.getByRole('button', { name: 'Adicionar troca', exact: true }).click();
    const trocaDela = outra.getByRole('dialog', { name: 'Aparelho na troca' });
    await trocaDela.getByLabel('Modelo', { exact: true }).fill('Galaxy Z Flip 5');
    await trocaDela.getByRole('button', { name: 'Cadastrar “Galaxy Z Flip 5” como modelo novo' }).click();
    await expect(trocaDela.getByText('Peça a quem faz a entrada no estoque (dono ou gerente) para cadastrar.', { exact: false })).toBeVisible();
    await expect(trocaDela.getByRole('group', { name: 'Cadastrar modelo novo' })).toHaveCount(0);
    await contexto.close();
  });

  await test.step('relatórios: catálogo do protótipo, vendas, estoque, assistência, crediário e planilha', async () => {
    await page.goto('/relatorios');
    await pronta(page);
    await expect(page.getByRole('heading', { name: 'Relatórios', level: 1 })).toBeVisible();
    for (const grupo of ['Vendas', 'Estoque', 'Assistência', 'Financeiro']) await expect(page.getByRole('heading', { name: grupo, level: 2, exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Exportar para o contador' })).toHaveAttribute('href', '/financeiro/contador');
    await expect(page.getByRole('link', { name: /Fechamentos de caixa/ })).toHaveAttribute('href', '/caixa#t-hist-caixa');
    await semRolagemLateral(page);
    await page.getByRole('link', { name: /Vendas por período/ }).click();
    await expect(page.getByRole('heading', { name: 'Por vendedor' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Por vendedor' }).getByText('Dona E2E')).toBeVisible();
    await expect(page.locator('.cartao-numero').filter({ hasText: 'Faturado' })).not.toContainText('R$ 0,00');
    await semRolagemLateral(page);
    const planilha = await page.request.get((await page.getByRole('link', { name: 'Exportar planilha' }).getAttribute('href'))!);
    expect(planilha.headers()['content-type']).toContain('text/csv');
    expect(await planilha.text()).toMatch(/^\uFEFFVenda;Data;Cliente;Vendedor;Total/);
    await page.getByRole('navigation', { name: 'Tipo de relatório' }).getByRole('link', { name: 'Estoque' }).click();
    await expect(page.getByRole('heading', { name: /Aparelhos no estoque/ })).toBeVisible();
    await semRolagemLateral(page);
    await page.getByRole('navigation', { name: 'Tipo de relatório' }).getByRole('link', { name: 'Assistência' }).click();
    await expect(page.getByRole('region', { name: 'Assistência por técnico' }).getByText('Dona E2E')).toBeVisible();
    await page.getByRole('navigation', { name: 'Tipo de relatório' }).getByRole('link', { name: 'Crediário' }).click();
    await expect(page.getByRole('cell', { name: /Maria Souza/ }).first()).toBeVisible();
    await semRolagemLateral(page);
    await page.getByRole('link', { name: '‹ Relatórios' }).click();
    await expect(page.getByRole('heading', { name: 'Relatórios', level: 1 })).toBeVisible();
  });

  await test.step('painel da loja: hoje, mês, agora, formas, vendedores, margem e ocultar valores', async () => {
    await page.goto('/relatorios');
    await page.getByRole('link', { name: 'Ver painel da loja' }).click();
    await pronta(page);
    await expect(page.getByRole('heading', { name: 'Painel da loja', level: 1 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Vendas de hoje' })).toBeVisible();
    await expect(page.getByRole('heading', { name: /até agora$/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /OS abertas/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /Crediário em aberto/ })).not.toContainText('R$ 0');
    await expect(page.getByRole('list', { name: 'Total por vendedor' }).getByText('Dona E2E')).toBeVisible();
    await expect(page.getByRole('list', { name: 'Total por forma de pagamento' }).getByRole('listitem').first()).toBeVisible();
    await expect(page.getByRole('list', { name: 'Lucro por tipo de item' }).getByText('Aparelhos')).toBeVisible();
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/relatorios-painel.png`, fullPage: true });
    // um botão para a tela toda, com o mesmo cookie do Início
    await page.getByRole('main').getByRole('button', { name: 'Ocultar valores' }).click();
    await expect(page.locator('.vendas-hoje-total')).toHaveText('R$ •••••');
    await expect(page.getByRole('link', { name: /Crediário em aberto/ })).toContainText('R$ •••••');
    await expect(page.getByRole('list', { name: 'Lucro por tipo de item' })).not.toContainText(/\d+,\d%/);
    await page.goto('/');
    await pronta(page);
    await expect(page.locator('.vendas-hoje-total')).toHaveText('R$ •••••');
    await page.getByRole('button', { name: 'Mostrar valores' }).click();
    await page.getByRole('link', { name: 'Ver painel da loja' }).click();
    await expect(page.getByRole('heading', { name: 'Painel da loja', level: 1 })).toBeVisible();
    await expect(page.locator('.vendas-hoje-total')).not.toHaveText('R$ •••••');
    // período inválido: avisa e mostra o mês
    await page.goto('/relatorios/painel?de=2026-05-10&ate=2026-05-01');
    await expect(page.getByRole('main').getByRole('alert')).toContainText('A data inicial passa da final.');
  });

  await test.step('importar clientes de planilha colada; "Começar a usar" some com todos os passos feitos', async () => {
    await page.goto('/clientes');
    await page.getByRole('link', { name: 'Importar planilha' }).click();
    await pronta(page);
    await page.getByLabel('Ou cole as células copiadas da planilha').fill('Nome\tCelular\tAniversário\nCarla Dias\t(11) 95555-4444\t20/05\nMaria Souza\t(11) 98765-4321\t');
    await page.getByRole('button', { name: 'Ler células coladas' }).click();
    await expect(page.getByText('2 clientes prontos.')).toBeVisible();
    await semRolagemLateral(page);
    await page.getByRole('button', { name: 'Importar 2 clientes' }).click();
    await expect(page.getByText('1 cliente cadastrado, 1 já existia (sem mudança).')).toBeVisible();
    await page.goto('/');
    await pronta(page);
    // era o último passo: "Começar a usar" some e o painel fica
    await expect(page.getByRole('heading', { name: 'Precisa de você hoje' })).toBeVisible();
    await expect(page.getByRole('heading', { name: /^Começar a usar/ })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: /^(Bom dia|Boa tarde|Boa noite), Dona$/ })).toBeVisible();
  });

  await test.step('comissão: percentual da vendedora, base da loja e relatório do período', async () => {
    await page.goto('/configuracoes/equipe');
    await pronta(page);
    const form = page.getByRole('form', { name: 'Comissão de Vendedora E2E' });
    await form.getByLabel('Vendas (%)').fill('2,5');
    await form.getByLabel('Serviços da OS (%)').fill('30');
    await form.getByRole('button', { name: 'Salvar' }).click();
    await expect(page.getByText('Comissão salva. Vale para as próximas vendas e entregas.')).toBeVisible();
    await page.getByLabel('Comissão da venda').selectOption('total');
    await page.getByRole('button', { name: 'Salvar base' }).click();
    await expect(page.getByText('Base da comissão salva. Vale para as próximas vendas.')).toBeVisible();
    await semRolagemLateral(page);
    await page.goto('/relatorios?tipo=comissao');
    await pronta(page);
    await expect(page.getByRole('heading', { name: 'Por pessoa' })).toBeVisible();
    await expect(page.locator('.cartao-numero').filter({ hasText: 'Comissão do período' })).toBeVisible();
    await semRolagemLateral(page);
    const planilha = await page.request.get((await page.getByRole('link', { name: 'Exportar planilha' }).getAttribute('href'))!);
    expect(await planilha.text()).toMatch(/^\uFEFFPessoa;Vendas;Comissão das vendas;OS;Comissão dos serviços;Total/);
  });

  await test.step('menu do computador: ordem do protótipo, Configurações pela marca e aviso do caixa', async () => {
    if ((page.viewportSize()?.width ?? 1280) < 900) return; // no celular é a barra de baixo
    await page.goto('/');
    await pronta(page);
    const menu = page.getByRole('navigation', { name: 'Menu principal', exact: true });
    await expect(menu.locator('.item-menu')).toHaveText(['Início', 'Vender', 'Estoque', 'Assistência', 'Financeiro', 'Clientes', 'Relatórios']);
    const aviso = menu.locator('.aviso-caixa');
    await expect(aviso).toContainText(/Caixa aberto\s*Desde \d{2}:\d{2} · Dona/);
    await aviso.click();
    await expect(page.getByRole('heading', { name: 'Caixa e contas', level: 1 })).toBeVisible();
    await menu.getByRole('link', { name: /Configurações/ }).click();
    await expect(page.getByRole('heading', { name: 'Configurações', level: 1 })).toBeVisible();
  });

  await test.step('busca geral: Ctrl K, resultado por grupo, teclado, bipe e F2', async () => {
    await page.goto('/');
    await pronta(page);
    await page.getByRole('main').getByRole('button', { name: 'Busca geral' }).click();
    const busca = page.getByRole('dialog', { name: 'Busca' });
    await expect(busca.getByRole('option', { name: /Nova venda/ })).toBeVisible();
    const campo = busca.getByRole('combobox');
    await campo.fill('iphone 13');
    await expect(busca.getByRole('group', { name: 'Aparelhos' })).toBeVisible();
    await expect(busca.getByRole('group', { name: 'Vendas e OS' })).toBeVisible();
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/busca.png` });
    await campo.press('ArrowDown');
    await expect(busca.locator('[aria-selected="true"]')).toHaveCount(1);
    await campo.fill('zzzz nada');
    await expect(busca.getByText('Nada encontrado para “zzzz nada”.')).toBeVisible();
    await campo.press('Escape');
    await expect(busca).toBeHidden();
    await page.keyboard.press('Control+k');
    await expect(busca).toBeVisible();
    await campo.fill('venda 1');
    await expect(busca.getByRole('option', { name: /^Venda #1\b/ })).toBeVisible();
    await campo.press('Enter');
    await expect(page).toHaveURL(/\/vendas\/[0-9a-f-]{36}$/);
    await expect(busca).toBeHidden();
    // bipe sem campo com foco: digita rápido e manda Enter
    await page.goto('/relatorios');
    await pronta(page);
    await page.keyboard.type(imei);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/estoque\/[0-9a-f-]{36}$/);
    await page.goto('/relatorios');
    await pronta(page);
    await page.keyboard.press('F2');
    await expect(page).toHaveURL(/\/vender$/);
  });

  await test.step('menu do celular: barra com ícones e "Mais" com as outras telas', async () => {
    if ((page.viewportSize()?.width ?? 1280) >= 900) return; // no computador o menu é lateral
    await page.goto('/');
    await pronta(page);
    const barra = page.getByRole('navigation', { name: 'Menu principal no celular' });
    await expect(barra.getByRole('link')).toHaveCount(4);
    await barra.getByRole('button', { name: 'Mais' }).click();
    const folha = page.getByRole('dialog', { name: 'Mais telas' });
    await expect(folha).toBeVisible();
    await expect(folha.getByRole('button', { name: 'Sair' })).toBeVisible();
    await page.screenshot({ path: `telas/${info.project.name}/menu-mais.png` });
    await folha.getByRole('link', { name: 'Clientes' }).click();
    await expect(page.getByRole('heading', { name: 'Clientes', level: 1 })).toBeVisible();
    await expect(folha).toBeHidden();
    await expect(barra.getByRole('button', { name: 'Mais' })).toHaveAttribute('aria-current', 'page');
    await semRolagemLateral(page);
  });

  await test.step('tema escuro: segue o aparelho, escolha lembrada e impressão clara', async () => {
    const html = page.locator('html');
    const abrirSeletor = async () => {
      if ((page.viewportSize()?.width ?? 1280) >= 900) return page.getByRole('navigation', { name: 'Menu principal', exact: true });
      await page.getByRole('navigation', { name: 'Menu principal no celular' }).getByRole('button', { name: 'Mais' }).click();
      return page.getByRole('dialog', { name: 'Mais telas' });
    };
    await page.goto('/');
    await pronta(page);
    await expect(html).toHaveAttribute('data-tema', 'claro');
    await page.emulateMedia({ colorScheme: 'dark' }); // "Automático" acompanha o aparelho
    await expect(html).toHaveAttribute('data-tema', 'escuro');
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(html).toHaveAttribute('data-tema', 'claro');
    const seletor = await abrirSeletor();
    await expect(seletor.getByRole('radio', { name: 'Automático' })).toBeChecked();
    await seletor.getByRole('radio', { name: 'Escuro' }).check();
    await expect(html).toHaveAttribute('data-tema', 'escuro');
    // com o menu aberto: confere o contraste e fotografa sem a transição de cor
    await legivelNoEscuro(page);
    await fotoEscura(page, `telas/${info.project.name}/escuro/seletor.jpg`);
    // a barra de rolagem do menu do computador só aparece enquanto ele rola
    if ((page.viewportSize()?.width ?? 1280) >= 900) {
      const altura = page.viewportSize()!;
      await page.setViewportSize({ width: altura.width, height: 400 });
      const semBarra = /^rgba\(0, 0, 0, 0\) /;
      await expect(seletor).toHaveCSS('scrollbar-color', semBarra);
      await seletor.evaluate((menu) => menu.scrollBy(0, 200));
      await expect(seletor).toHaveClass(/rolando/);
      await expect(seletor).not.toHaveClass(/rolando/);
      await page.setViewportSize(altura);
    }
    await page.reload();
    await pronta(page);
    await expect(html).toHaveAttribute('data-tema', 'escuro');
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#0B1220');
    // o recibo é papel: claro na tela escura e na impressão
    await page.goto('/vendas');
    await page.getByRole('link', { name: 'VD 000001' }).click();
    await page.getByRole('link', { name: 'Imprimir recibo (A4)' }).click();
    const recibo = page.locator('.recibo');
    await expect(recibo).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await expect(recibo).toHaveCSS('color', 'rgb(0, 0, 0)');
    await semRolagemLateral(page);
    await fotoEscura(page, `telas/${info.project.name}/escuro/recibo.jpg`);
    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('.impressao')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await page.emulateMedia({ media: 'screen' });
    await page.goto('/');
    await pronta(page);
    await (await abrirSeletor()).getByRole('radio', { name: 'Automático' }).check();
    await expect(html).toHaveAttribute('data-tema', 'claro');
  });

  await test.step('suporte (B3): WhatsApp de SUPORTE_WHATSAPP no menu, nas Configurações e na tela de erro', async () => {
    // número de teste do job e2e do CI; mensagem pronta com loja e usuário
    const doSuporte = /^https:\/\/wa\.me\/5511900000000\?text=/;
    const mensagem = 'Olá! Sou Dona E2E, da loja Loja E2E, e preciso de ajuda com o Givtec.';
    const texto = async (href: string | null) => decodeURIComponent((href ?? '').split('text=')[1] ?? '');
    await page.goto('/');
    await pronta(page);
    let noMenu;
    if ((page.viewportSize()?.width ?? 1280) >= 900) {
      noMenu = page.getByRole('navigation', { name: 'Menu principal', exact: true }).getByRole('link', { name: 'Falar com o suporte' });
    } else {
      await page.getByRole('navigation', { name: 'Menu principal no celular' }).getByRole('button', { name: 'Mais' }).click();
      noMenu = page.getByRole('dialog', { name: 'Mais telas' }).getByRole('link', { name: 'Falar com o suporte' });
    }
    await expect(noMenu).toBeVisible();
    await expect(noMenu).toHaveAttribute('href', doSuporte);
    await expect(noMenu).toHaveAttribute('target', '_blank');
    expect(await texto(await noMenu.getAttribute('href'))).toBe(mensagem);
    await page.screenshot({ path: `telas/${info.project.name}/suporte-menu.png` });

    await page.goto('/configuracoes');
    await pronta(page);
    const ajuda = page.getByRole('region', { name: 'Precisa de ajuda?' });
    await expect(ajuda.getByRole('link', { name: 'Falar com o suporte' })).toHaveAttribute('href', doSuporte);
    await ajuda.scrollIntoViewIfNeeded();
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/suporte-configuracoes.png` });

    // tela 23: registro que não existe, com o suporte junto do "Ir para o Início"
    await page.goto('/estoque/inventario/00000000-0000-4000-8000-000000000000');
    await pronta(page);
    await expect(page.getByRole('heading', { name: 'Não encontramos o que você abriu' })).toBeVisible();
    const naTela = page.getByRole('main').getByRole('link', { name: 'Falar com o suporte' });
    await expect(naTela).toHaveAttribute('href', doSuporte);
    expect(await texto(await naTela.getAttribute('href'))).toBe(mensagem);
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/suporte-nao-encontrada.png`, fullPage: true });
  });

  await test.step('importar crediário em aberto de planilha colada: sem venda, direto no crediário', async () => {
    await page.goto('/financeiro/crediario');
    await pronta(page);
    await page.getByRole('link', { name: 'Importar crediário' }).click();
    await expect(page.getByRole('heading', { name: 'Importar crediário', level: 1 })).toBeVisible();
    await page.getByLabel('Ou cole as células copiadas da planilha').fill(
      'Cliente\tCelular\tProduto\tParcela\tVencimento\tValor\n'
      + 'Rita Caderno\t(11) 97777-1234\tiPhone 11\t2/3\t10/11/2026\t300,00\n'
      + 'Rita Caderno\t(11) 97777-1234\tiPhone 11\t3/3\t10/12/2026\t300,00\n'
      + 'Rita Caderno\t(11) 97777-1234\tMoto G84\t1/1\t15/12/2026\t80,00\n');
    await page.getByRole('button', { name: 'Ler células coladas' }).click();
    await expect(page.getByText('3 parcelas prontas de 1 cliente, somando R$ 680,00.')).toBeVisible();
    await semRolagemLateral(page);
    await page.getByRole('button', { name: 'Importar 3 parcelas' }).click();
    await expect(page.getByText('Importação concluída.')).toBeVisible();
    await page.getByRole('link', { name: 'Ver o crediário' }).click();
    await expect(page.getByText('Rita Caderno').first()).toBeVisible();
    // duas compras: a baixa parcial é escolhida na linha, não só na parcela mais antiga
    await page.getByRole('region', { name: 'Clientes com crediário' }).getByRole('link', { name: 'Rita Caderno' }).click();
    const ficha = page.getByRole('region', { name: 'Rita Caderno', exact: true });
    await expect(ficha.getByRole('link', { name: /^Baixa parcial da parcela/ })).toHaveCount(2);
    await expect(ficha.getByRole('link', { name: 'Baixa parcial', exact: true })).toHaveCount(0);
    await semRolagemLateral(page);
    await tabelasSemRolagem(page, ficha);
    await ficha.getByRole('link', { name: /^Baixa parcial da parcela/ }).nth(1).click();
    await expect(ficha.getByRole('heading', { name: /^Baixa parcial · parcela .*Moto G84/ })).toBeVisible();
    await expect(ficha.getByLabel('Valor recebido agora (R$)')).toHaveAttribute('placeholder', 'até 80,00');
  });

  await test.step('IMEI pendente: aparelho entra sem IMEI e o IMEI é informado na ficha', async () => {
    const imeiDepois = imeiAleatorio();
    await page.goto('/estoque/entrada');
    await pronta(page);
    await page.getByLabel('Fornecedor').fill('Fornecedor E2E');
    await page.getByLabel('Modelo (catálogo)').fill('iPhone 13 128 GB Estelar');
    await page.getByLabel('Custo (R$)').fill('1.500,00');
    await page.getByLabel(/Aceitar aparelho sem IMEI/).check();
    // a prazo: pede o vencimento e diz quando a conta vence
    await page.getByRole('radio', { name: 'A prazo' }).click();
    await page.getByLabel('Vencimento').fill('2099-12-05');
    await expect(page.getByText('a conta a pagar em 05/12')).toBeVisible();
    await page.getByRole('button', { name: 'Salvar entrada' }).click();
    await expect(page).toHaveURL(/\/estoque\?entrada=\d+$/);
    await expect(page.getByText('Conta de R$ 1.500,00 em aberto, vence em 05/12/2099.')).toBeVisible();
    await page.screenshot({ path: `telas/${info.project.name}/estoque-entrada-salva.png` });
    await page.getByRole('row').filter({ hasText: 'IMEI pendente' }).getByRole('link').first().click();
    await expect(page.getByRole('heading', { name: 'IMEI pendente' })).toBeVisible();
    await page.getByLabel('IMEI do aparelho (ou número de série)').fill(imeiDepois);
    await page.getByRole('button', { name: 'Salvar IMEI' }).click();
    await expect(page.getByRole('heading', { name: 'IMEI pendente' })).toBeHidden();
    await expect(page.getByLabel(`IMEI ${imeiDepois}`)).toBeVisible();
    await semRolagemLateral(page);
  });

  await test.step('catálogo: linha Apple além do iPhone e modelo novo cadastrado pela loja na entrada', async () => {
    const imeiGalaxy = imeiAleatorio();
    await page.goto('/estoque/entrada');
    await pronta(page);
    await page.getByRole('button', { name: 'Cadastrar estoque que já tenho' }).click();
    await page.getByLabel('Modelo (catálogo)').fill('MacBook Air 13 (M2) 256 GB Meia-noite');
    await expect(page.getByText('Este modelo não está no catálogo.')).toBeHidden();
    await page.getByLabel('Modelo (catálogo)').fill('Galaxy S23 256 GB');
    await page.getByRole('button', { name: 'Cadastrar “Galaxy S23 256 GB” como modelo novo' }).click();
    const cadastro = page.getByRole('group', { name: 'Cadastrar modelo novo' });
    await expect(cadastro.getByLabel('Marca')).toHaveValue('Samsung');
    await expect(cadastro.getByLabel('Nome do modelo')).toHaveValue('Galaxy S23');
    await expect(cadastro.getByLabel('Capacidade (opcional)')).toHaveValue('256 GB');
    await cadastro.getByLabel('Cor (opcional)').fill('Preto');
    await cadastro.getByRole('button', { name: 'Cadastrar modelo' }).click();
    await expect(page.getByLabel('Modelo (catálogo)')).toHaveValue('Galaxy S23 256 GB Preto');
    await page.getByLabel('IMEI do aparelho 1').fill(imeiGalaxy);
    await page.getByLabel('Custo (R$)').fill('1.800,00');
    await semRolagemLateral(page);
    await page.getByRole('button', { name: 'Salvar entrada' }).click();
    await expect(page).toHaveURL(/\/estoque\?entrada=\d+$/);
    await expect(page.getByRole('link', { name: 'Galaxy S23 256 GB Preto' }).first()).toBeVisible();
  });

  await test.step('devolução parcial: uma capinha volta, reembolso em dinheiro e a venda continua', async () => {
    await page.goto('/vendas');
    await pronta(page);
    await page.getByRole('link', { name: 'VD 000001' }).click();
    await pronta(page);
    const devolver = page.locator('details').filter({ has: page.locator('summary', { hasText: 'Devolver itens' }) });
    await devolver.locator('summary').click();
    await devolver.getByLabel(/Capinha iPhone 13/).fill('1');
    await devolver.getByLabel('Reembolso em').selectOption('dinheiro');
    await devolver.getByLabel('Motivo da devolução').fill('Cliente desistiu de uma');
    await expect(devolver.getByText(/^Devolver R\$ [\d.,]+ ao cliente\.$/)).toBeVisible();
    await semRolagemLateral(page);
    await devolver.getByRole('button', { name: 'Devolver itens' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Devolver itens' }).click();
    await expect(page.getByText(/^Devolução registrada:/)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Devoluções' })).toBeVisible();
    await expect(page.getByText('Cancelar esta venda')).toHaveCount(0);
  });

  await test.step('lista de Vendas: busca, período, filtros na URL, cancelada fora da soma e volta à mesma lista', async () => {
    await page.goto('/vendas');
    await pronta(page);
    const venda = (n: number) => page.getByRole('link', { name: `VD ${String(n).padStart(6, '0')}`, exact: true });
    const resumo = page.locator('.resumo-vendas');
    await expect(page.getByRole('link', { name: 'Hoje', exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(resumo).toContainText(/\d+ vendas hoje · \d+ canceladas?/);
    await expect(resumo).toContainText(/já sem R\$ [\d.,]+ devolvidos/);
    await semRolagemLateral(page);
    // busca pelo número: todas as datas
    await page.getByLabel('Buscar venda').fill('VD 000003');
    await page.getByLabel('Buscar venda').press('Enter');
    await expect(page).toHaveURL(/\/vendas\?busca=VD\+000003$/);
    await expect(venda(3)).toBeVisible();
    await expect(venda(1)).toHaveCount(0);
    await expect(resumo).toContainText('0 vendas em todas as datas · 1 cancelada');
    await expect(resumo).toContainText('R$ 0,00');
    // cliente + situação + atalho, tudo na URL: recarregar mantém
    await page.getByLabel('Buscar venda').fill('maria');
    await page.getByRole('button', { name: 'Buscar', exact: true }).click();
    await expect(venda(1)).toBeVisible();
    await page.getByRole('link', { name: '7 dias', exact: true }).click();
    await expect(page).toHaveURL(/busca=maria&periodo=7d$/);
    await page.getByLabel('Situação', { exact: true }).selectOption('concluida');
    await expect(page).toHaveURL(/busca=maria&periodo=7d&situacao=concluida$/);
    await page.reload();
    await pronta(page);
    await expect(page.getByLabel('Buscar venda')).toHaveValue('maria');
    await expect(page.getByLabel('Situação', { exact: true })).toHaveValue('concluida');
    await expect(resumo).toContainText('nos últimos 7 dias');
    await page.screenshot({ path: `telas/${info.project.name}/vendas-filtros.png`, fullPage: true });
    await semRolagemLateral(page);
    // abre a venda e volta à mesma lista
    await venda(1).click();
    await expect(page.getByRole('heading', { name: 'Venda VD 000001' })).toBeVisible();
    await page.getByRole('link', { name: '‹ Vendas' }).click();
    await expect(page).toHaveURL(/\/vendas\?busca=maria&periodo=7d&situacao=concluida$/);
    // o "voltar" do navegador também acerta os campos
    await page.goto('/vendas?periodo=7d');
    await pronta(page);
    await page.getByLabel('Situação', { exact: true }).selectOption('cancelada');
    await expect(resumo).toContainText(/canceladas? nos últimos 7 dias/);
    await page.goBack();
    await expect(page.getByLabel('Situação', { exact: true })).toHaveValue('todas');
    // período escolhido e busca que não acha
    await page.getByRole('link', { name: 'Período', exact: true }).click();
    await page.getByLabel('De', { exact: true }).fill('2026-01-01');
    await page.getByLabel('Até', { exact: true }).fill('2026-01-31');
    await page.getByRole('button', { name: 'Ver período' }).click();
    await expect(page.getByText('Nenhuma venda de 01/01/2026 a 31/01/2026')).toBeVisible();
    await page.screenshot({ path: `telas/${info.project.name}/vendas-periodo.png`, fullPage: true });
    await semRolagemLateral(page);
  });

  await test.step('planilha com modelo fora do catálogo: cadastra o modelo novo ali mesmo', async () => {
    const imeiMoto = imeiAleatorio();
    await page.goto('/estoque/entrada');
    await pronta(page);
    await page.getByRole('button', { name: 'Cadastrar estoque que já tenho' }).click();
    await page.getByRole('button', { name: 'Importar de uma planilha (Excel ou CSV)' }).click();
    await page.getByLabel('Ou cole as células copiadas da planilha').fill(`Aparelho\tIMEI\tValor\nMoto G84 256GB\t${imeiMoto}\t900,00\n`);
    await page.getByRole('button', { name: 'Ler células coladas' }).click();
    await page.getByRole('button', { name: 'cadastre “Moto G84 256GB” como modelo novo' }).click();
    const cadastro = page.getByRole('group', { name: 'Cadastrar modelo novo' });
    await expect(cadastro.getByLabel('Marca')).toHaveValue('Motorola');
    await expect(cadastro.getByLabel('Nome do modelo')).toHaveValue('Moto G84');
    await expect(cadastro.getByLabel('Capacidade (opcional)')).toHaveValue('256 GB');
    await cadastro.getByRole('button', { name: 'Cadastrar modelo' }).click();
    // o modelo novo entra no catálogo da loja e a planilha passa a reconhecer o texto sozinha
    await expect(cadastro).toBeHidden();
    await expect(page.getByText('1 aparelho pronto para a entrada.')).toBeVisible();
    await semRolagemLateral(page);
    await page.getByRole('button', { name: 'Adicionar 1 aparelho à entrada' }).click();
    await expect(page.getByLabel('Modelo (catálogo)')).toHaveValue('Moto G84 256 GB');
    await page.getByRole('button', { name: 'Salvar entrada' }).click();
    await expect(page).toHaveURL(/\/estoque\?entrada=\d+$/);
  });

  await test.step('orçamento de venda: salvar no PDV, cliente quer comprar pelo link, virar venda', async () => {
    await page.goto('/vender');
    await pronta(page);
    await page.getByLabel('Buscar aparelho ou produto').fill('Galaxy S23');
    await page.getByRole('button', { name: 'Adicionar Galaxy S23 256 GB Preto' }).click();
    await page.getByLabel('Preço de Galaxy S23 256 GB Preto (R$)').fill('2.500,00');
    await page.getByLabel('Buscar cliente (opcional)').fill('Maria');
    await page.getByRole('button', { name: /Maria Souza/ }).click();
    await page.getByLabel('Validade do orçamento').selectOption('15');
    await semRolagemLateral(page);
    await page.getByRole('button', { name: 'Salvar como orçamento' }).click();
    await expect(page.getByText('Orçamento OV 000001 salvo. Agora envie ao cliente.')).toBeVisible();
    const ov = page.getByRole('region', { name: 'OV 000001' });
    await expect(ov.getByText('Aguardando cliente')).toBeVisible();
    await expect(ov).toContainText('R$ 2.500,00');
    await expect(ov).toContainText('ou 3x de R$ 881,74');
    await semRolagemLateral(page);
    await pronta(page);
    await ov.getByRole('button', { name: 'Copiar link do OV 000001' }).click();
    await expect(ov.getByText('Link do orçamento copiado.')).toBeVisible();
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(link).toMatch(/\/o\/[A-Za-z0-9_-]{43}$/);

    // o cliente abre sem estar logado
    const cliente = await browser.newContext({ viewport: page.viewportSize(), locale: 'pt-BR' });
    const aba = await cliente.newPage();
    await aba.goto(link);
    await pronta(aba);
    await expect(aba.getByRole('heading', { name: 'Orçamento OV 000001' })).toBeVisible();
    await expect(aba.getByText(/^Para Maria · válido até/)).toBeVisible();
    await semRolagemLateral(aba);
    await aba.screenshot({ path: `telas/${info.project.name}/orcamento-cliente.png`, fullPage: true });
    await aba.getByRole('button', { name: 'Quero comprar' }).click();
    await expect(aba.getByText(/A loja (recebeu o aviso|já sabe que você quer comprar)/)).toBeVisible();
    await aba.reload();
    await expect(aba.getByText('A loja já sabe que você quer comprar', { exact: false })).toBeVisible();
    await aba.goto(link.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A')));
    await expect(aba.getByRole('heading', { name: 'Orçamento não encontrado' })).toBeVisible();

    // a loja vê o aviso e vira venda
    await page.goto('/');
    await expect(page.getByText('1 cliente quer comprar pelo orçamento.', { exact: false })).toBeVisible();
    await page.getByRole('link', { name: 'Ver orçamentos' }).click();
    await expect(ov.getByText('Cliente quer comprar', { exact: true })).toBeVisible();
    await ov.getByRole('link', { name: 'Virar venda OV 000001' }).click();
    await expect(page.getByText('Vendendo pelo orçamento OV 000001.')).toBeVisible();
    await pronta(page);
    await expect(page.getByLabel('Preço de Galaxy S23 256 GB Preto (R$)')).toHaveValue('2.500,00');
    await expect(page.locator('.total-cobrar')).toContainText('R$ 2.500,00');
    // no crédito com a taxa repassada, a venda cobra o parcelado que o link mostrou ao cliente
    await page.getByRole('button', { name: 'Crédito', exact: true }).click();
    await page.getByLabel('Parcelas do pagamento 1').selectOption('3');
    await page.getByLabel('Repassar a taxa para o cliente').check();
    await expect(page.locator('.total-cobrar strong')).toHaveText('R$ 2.645,22');
    await expect(page.getByLabel('Parcelas do pagamento 1').locator('option:checked')).toHaveText('3x de R$ 881,74');
    if ((page.viewportSize()?.width ?? 1280) < 900) {
      await expect(page.getByRole('group', { name: 'Fechar a venda' })).toContainText('Crédito 3x com taxaR$ 2.645,22');
    }
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/vender-repasse-marcado.png`, fullPage: true });
    await fotoEscura(page, `telas/${info.project.name}/escuro/vender-repasse-marcado.jpg`);
    await page.getByRole('button', { name: /^Finalizar venda/ }).click();
    await expect(page.getByRole('heading', { name: /^Venda VD \d+/ })).toBeVisible();
    // gravada no preço do aparelho, sem linha separada
    await expect(page.getByRole('row', { name: /Galaxy S23 256 GB Preto/ })).toContainText('R$ 2.645,22');
    await page.goto('/vendas/orcamentos');
    await expect(ov.getByText('Vendido', { exact: true })).toBeVisible();
    await expect(ov.getByRole('link', { name: /^VD \d+/ })).toBeVisible();
    await aba.goto(link);
    await expect(aba.getByText('Compra concluída. Obrigado!')).toBeVisible();

    // venda cancelada: a lista e o link do cliente acompanham
    await ov.getByRole('link', { name: /^VD \d+/ }).click();
    await pronta(page);
    await page.getByText('Cancelar esta venda').click();
    await page.getByLabel('Motivo do cancelamento').fill('Cliente desistiu');
    await page.getByRole('button', { name: 'Cancelar venda' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Cancelar venda' }).click();
    await expect(page.getByText(/^Venda VD \d+ cancelada\./)).toBeVisible();
    await page.goto('/vendas/orcamentos');
    await expect(ov.getByText('Cancelado', { exact: true })).toBeVisible();
    await expect(ov.getByText('(venda cancelada)', { exact: false })).toBeVisible();
    await aba.goto(link);
    await expect(aba.getByText('Este orçamento foi cancelado. Fale com a loja.')).toBeVisible();
    await cliente.close();
  });

  await test.step('exportar dados da loja (B4): .zip com uma planilha por assunto, baixado pelo dono', async () => {
    await page.goto('/configuracoes?aba=loja');
    await pronta(page);
    const painel = page.getByRole('region', { name: 'Exportar dados da loja' });
    await expect(painel.getByText(/CPF e WhatsApp\. Guarde com cuidado/)).toBeVisible();
    await semRolagemLateral(page);
    const [baixado] = await Promise.all([page.waitForEvent('download'), painel.getByRole('link', { name: 'Baixar todos os dados (.zip)' }).click()]);
    expect(baixado.suggestedFilename()).toMatch(/^givtec-loja-e2e-\d{4}-\d{2}-\d{2}\.zip$/);
    const zip = lerZip(await readFile(await baixado.path()));
    expect([...zip.keys()]).toEqual(expect.arrayContaining(['LEIA-ME.txt', 'clientes-e-fornecedores.csv', 'aparelhos.csv', 'produtos.csv', 'vendas.csv',
      'vendas-itens.csv', 'vendas-custos.csv', 'vendas-pagamentos.csv', 'ordens-de-servico.csv', 'financeiro-contas.csv', 'financeiro-movimentos-do-caixa.csv']));
    expect(zip.get('LEIA-ME.txt')).toContain('Dados da loja Loja E2E');
    expect(zip.get('clientes-e-fornecedores.csv')).toContain('Maria Souza;Cliente');
    expect(zip.get('aparelhos.csv')).toContain(imei);
    expect(zip.get('vendas.csv')).toMatch(/VD 000001;\d{2}\/\d{2}\/\d{4} \d{2}:\d{2};/);
    expect(zip.get('vendas-pagamentos.csv')).toContain(';Pix;');
    expect(zip.get('ordens-de-servico.csv')).toContain('OS 000001;');
    expect(zip.get('ordens-de-servico.csv')).not.toMatch(/senha_cifrada|Senha/);
    expect(zip.get('produtos.csv')).toContain('Capinha iPhone 13;Acessório');
  });

  await test.step('venda sem internet (tela 23): guarda no aparelho, comprovante provisório e envia quando a conexão volta', async () => {
    await page.goto('/vender');
    await pronta(page);
    // a cópia do estoque para buscar sem internet chega logo depois de abrir
    await page.waitForLoadState('networkidle');
    await page.context().setOffline(true);
    await expect(page.getByRole('alert').filter({ hasText: 'Sem internet.' })).toContainText('Você pode continuar vendendo');
    await page.getByLabel('Buscar aparelho ou produto').fill('Película');
    await page.getByRole('button', { name: 'Adicionar Película 3D' }).click();
    await expect(page.getByRole('button', { name: 'Adicionar troca' })).toBeDisabled();
    await page.getByRole('button', { name: 'Dinheiro', exact: true }).click();
    await page.getByRole('button', { name: 'Finalizar sem internet' }).click();
    await expect(page.getByRole('heading', { name: 'Comprovante provisório' })).toBeVisible();
    await expect(page.locator('.comprovante-provisorio')).toContainText('R$ 19,90');
    await expect(page.getByRole('heading', { name: '1 venda aguardando envio' })).toBeVisible();
    await expect(page.getByRole('alert').filter({ hasText: 'Sem internet.' })).toContainText('1 venda está guardada neste aparelho');
    // carrinho novo para a próxima venda
    await expect(page.getByText('Nenhum item ainda.', { exact: false })).toBeVisible();
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/vender-sem-internet.png`, fullPage: true });
    await page.context().setOffline(false);
    await expect(page.getByRole('heading', { name: '1 venda aguardando envio' })).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByText('Venda guardada enviada.')).toBeVisible();
    await page.goto('/vendas');
    await expect(page.getByRole('row').filter({ hasText: 'R$ 19,90' }).first()).toBeVisible();
  });

  await test.step('venda sem internet com a taxa do crédito repassada: entra pelo valor cobrado', async () => {
    const semRede = page.getByRole('alert').filter({ hasText: 'Sem internet.' });
    const guardada = page.getByRole('heading', { name: '1 venda aguardando envio' });
    const caixinha = page.getByLabel('Repassar a taxa para o cliente');
    const total = page.locator('.total-cobrar strong');
    const credito3x = async () => {
      await page.getByRole('button', { name: 'Crédito', exact: true }).click();
      await page.getByLabel('Parcelas do pagamento 1').selectOption('3');
      await expect(caixinha).not.toBeChecked();
      await caixinha.check();
      // 19,90 em 3x a 5,49%: 3x de R$ 7,02
      await expect(total).toHaveText('R$ 21,06');
    };
    const venderSemInternet = async () => {
      await page.goto('/vender');
      await pronta(page);
      await page.waitForLoadState('networkidle');
      await page.context().setOffline(true);
      await expect(semRede).toBeVisible();
      await page.getByLabel('Buscar aparelho ou produto').fill('Película');
      await page.getByRole('button', { name: 'Adicionar Película 3D' }).click();
      await credito3x();
      await page.getByRole('button', { name: 'Finalizar sem internet' }).click();
      const comprovante = page.locator('.comprovante-provisorio');
      await expect(comprovante).toContainText('TotalR$ 21,06');
      await expect(comprovante).toContainText('em 3xR$ 21,06');
      await expect(guardada).toBeVisible();
    };

    await venderSemInternet();
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/vender-sem-internet-repasse.png`, fullPage: true });
    await page.context().setOffline(false);
    await expect(guardada).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByText('Venda guardada enviada.')).toBeVisible();
    await page.goto('/vendas');
    await page.getByRole('row').filter({ hasText: 'R$ 21,06' }).first().getByRole('link', { name: /^VD / }).click();
    await expect(page.getByRole('heading', { name: /^Venda VD \d+/ })).toBeVisible();
    await expect(page.getByRole('row', { name: /Película 3D/ })).toContainText('R$ 21,06');

    // a taxa muda, por outro aparelho, com a venda ainda guardada: ela não entra com valor errado
    const outroAparelho = await browser.newContext({ viewport: page.viewportSize(), locale: 'pt-BR', storageState: await page.context().storageState() });
    const outra = await outroAparelho.newPage();
    const mudarTaxa3x = async (taxa: string) => {
      await outra.goto(new URL('/configuracoes/maquininhas', page.url()).toString());
      await pronta(outra);
      const azul = outra.getByRole('region', { name: /^Azul/ });
      await azul.getByText('Editar taxas e prazos').click();
      await azul.getByLabel('3x', { exact: true }).fill(taxa);
      await azul.getByRole('button', { name: 'Salvar' }).click();
      await expect(outra.getByText(`até 3x (${taxa}%)`, { exact: false })).toBeVisible();
    };
    await venderSemInternet();
    await mudarTaxa3x('6,00');
    await page.context().setOffline(false);
    await expect(page.getByText('Não entrou:', { exact: false })).toContainText('A taxa da maquininha mudou: agora são R$ 21,18 no crédito.', { timeout: 15_000 });
    await expect(guardada).toBeVisible();
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/vender-sem-internet-taxa-mudou.png`, fullPage: true });

    // o cliente já pagou R$ 21,06: com a taxa daquele dia de volta, a venda entra pelo valor pago
    await mudarTaxa3x('5,49');
    await outroAparelho.close();
    await page.getByRole('button', { name: 'Abrir no Vender' }).click();
    await expect(page.getByText('Resolvendo a venda guardada', { exact: false })).toBeVisible();
    await credito3x();
    await page.getByRole('button', { name: /^Finalizar venda/ }).click();
    await expect(page.getByRole('heading', { name: /^Venda VD \d+/ })).toBeVisible();
    await expect(page.getByRole('row', { name: /Película 3D/ })).toContainText('R$ 21,06');
    await page.goto('/vender');
    await pronta(page);
    await expect(guardada).toHaveCount(0);
  });

  await test.step('entrada: "Adicionar igual" repete o aparelho, a câmera lê o IMEI e o rascunho guarda', async () => {
    const [a, b] = [imeiAleatorio(), imeiAleatorio()];
    const selo = page.getByText('Repetido do anterior').filter({ visible: true });
    const janela = page.getByRole('dialog', { name: 'Aponte para o código de barras' });
    await page.goto('/estoque/entrada');
    await pronta(page);
    await page.getByLabel('Fornecedor').fill('Fornecedor E2E');
    await page.locator('#modelo-0').fill('iPhone 13 128 GB Estelar');
    await page.locator('#imei-0').fill(a);
    await page.locator('#condicao-0').selectOption('usado');
    await page.locator('#bateria-0').fill('88');
    await page.locator('#custo-0').fill('1.000,00');
    await page.locator('#preco-0').fill('1.500,00');
    await page.getByRole('button', { name: 'Adicionar igual' }).click();
    await expect(page.locator('#imei-1')).toBeFocused();
    await expect(page.locator('#modelo-1')).toHaveValue('iPhone 13 128 GB Estelar');
    await expect(page.locator('#condicao-1')).toHaveValue('usado');
    await expect(page.locator('#custo-1')).toHaveValue('1.000,00');
    await expect(page.locator('#preco-1')).toHaveValue('1.500,00');
    await expect(page.locator('#imei-1')).toHaveValue('');
    await expect(page.locator('#bateria-1')).toHaveValue('');
    await expect(selo).toHaveCount(1);

    const camera = page.getByRole('button', { name: 'Câmera do aparelho 2' });
    if (info.project.name === 'computador') {
      await expect(camera).toHaveCount(0);
      await page.locator('#imei-1').fill(b);
    } else {
      // câmera de mentira mostrando um código de barras; a leitura é a de verdade
      await cameraMostra(page, '7891234567895');
      await camera.click();
      await expect(page.getByText('O código lido não é um IMEI.', { exact: false })).toBeVisible();
      await expect(janela).toBeHidden();
      await cameraMostra(page, a);
      await camera.click();
      await expect(page.getByText(`O IMEI lido (final ${a.slice(-4)}) já está no aparelho 1.`, { exact: false })).toBeVisible();
      await expect(page.locator('#imei-1')).toHaveValue('');
      await semRolagemLateral(page);
      await page.screenshot({ path: `telas/${info.project.name}/estoque-entrada-camera-repetido.png`, fullPage: true });
      await cameraMostra(page, b);
      await camera.click();
      await expect(page.locator('#imei-1')).toHaveValue(b);
      await expect(page.getByText('já está no aparelho 1', { exact: false })).toHaveCount(0);
    }
    await expect(selo).toHaveCount(1);
    await expect(page.getByText(/^Rascunho salvo neste aparelho às/)).toBeVisible();
    await semRolagemLateral(page);
    await legivelNoEscuro(page);
    await page.screenshot({ path: `telas/${info.project.name}/estoque-entrada-igual.png`, fullPage: true });
    await fotoEscura(page, `telas/${info.project.name}/estoque-entrada-igual-escuro.jpg`);

    // o rascunho traz de volta o repetido, com a etiqueta; mudar o custo tira a etiqueta
    await expect.poll(() => page.evaluate((x) => Object.values(localStorage).some((v) => String(v).includes(x)), b)).toBe(true);
    await page.reload();
    await pronta(page);
    await expect(page.getByText(/2 aparelhos digitados/)).toBeVisible();
    await expect(page.locator('#imei-1')).toHaveValue(b);
    await expect(selo).toHaveCount(1);
    await page.locator('#custo-1').fill('1.100,00');
    await expect(selo).toHaveCount(0);

    // IMEI repetido digitado continua barrado ao salvar
    await page.locator('#imei-1').fill(a);
    await page.getByRole('radio', { name: 'Pago agora' }).click();
    await page.getByLabel('Saiu de').selectOption({ label: 'Conta bancária' });
    await page.getByRole('button', { name: 'Salvar entrada' }).click();
    await expect(page.getByText('Repetido na linha 1.', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Adicionar em branco' }).click();
    await expect(page.locator('#modelo-2')).toHaveValue('');
    await page.getByRole('button', { name: 'Começar do zero' }).click();
    await expect(page.locator('#imei-0')).toHaveValue('');
    await expect(page.locator('#imei-1')).toHaveCount(0);
  });

  await test.step('entrada pela metade: avisa ao sair, guarda o rascunho, continua, salva e o rascunho some', async () => {
    const [a, b] = [imeiAleatorio(), imeiAleatorio()];
    const aviso = page.getByRole('region', { name: 'Continuamos de onde você parou' });
    const janela = page.getByRole('alertdialog', { name: 'Sair sem salvar a entrada?' });
    const salvo = page.getByText(/^Rascunho salvo neste aparelho às \d{2}:\d{2}$/);
    const chaves = () => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('gestorcell.entrada.rascunho')).length);
    await page.goto('/estoque');
    await page.goto('/estoque/entrada');
    await pronta(page);
    await page.getByLabel('Fornecedor').fill('Fornecedor E2E');
    await page.getByLabel('Modelo (catálogo)').fill('iPhone 13 128 GB Estelar');
    await page.getByLabel('Custo (R$)').fill('1.000,00');
    await page.getByLabel('Bipe, digite ou cole vários IMEIs').fill(`${a}\n${b}`);
    await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
    // a linha com custo fica; os IMEIs colados viram duas linhas novas
    await page.getByRole('button', { name: 'Remover aparelho 1' }).click();
    await expect(page.locator('#imei-1')).toHaveValue(b);
    await expect(salvo).toBeVisible();

    // recarregar: volta tudo
    await page.reload();
    await pronta(page);
    await expect(aviso).toContainText(/2 aparelhos digitados hoje às \d{2}:\d{2}\./);
    await expect(page.getByLabel('Fornecedor')).toHaveValue('Fornecedor E2E');
    await expect(page.locator('#imei-0')).toHaveValue(a);
    await expect(page.locator('#modelo-1')).toHaveValue('iPhone 13 128 GB Estelar');
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/estoque-entrada-rascunho.png`, fullPage: true });
    await legivelNoEscuro(page);
    await aviso.getByRole('button', { name: 'Continuar' }).click();
    await expect(aviso).toBeHidden();
    await expect(page.locator('#imei-1')).toHaveValue(b);

    // link, "voltar" e busca geral perguntam antes; continuar não perde nada
    await page.getByRole('link', { name: '‹ Estoque' }).click();
    await expect(janela).toContainText('O rascunho fica neste aparelho para você continuar depois.');
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/estoque-entrada-sair.png` });
    await janela.getByRole('button', { name: 'Continuar a entrada' }).click();
    await expect(janela).toBeHidden();
    await page.evaluate(() => window.history.back());
    await expect(janela).toBeVisible();
    await janela.getByRole('button', { name: 'Continuar a entrada' }).click();
    await page.keyboard.press('Control+k');
    await page.getByLabel('Texto da busca geral').fill('Maria');
    await expect(page.getByRole('option', { name: /Maria/ }).first()).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(janela).toBeVisible();
    await janela.getByRole('button', { name: 'Continuar a entrada' }).click();
    await expect(page.locator('#imei-0')).toHaveValue(a);

    // sair pelo "voltar" depois de recarregar chega ao Estoque; ao abrir de novo, continua
    await page.evaluate(() => window.history.back());
    await janela.getByRole('button', { name: 'Sair e continuar depois' }).click();
    await expect(page).toHaveURL(/\/estoque$/);
    await page.goto('/estoque/entrada');
    await pronta(page);
    await expect(aviso).toContainText('2 aparelhos digitados');

    // salvamento recusado (sem custo e sem dizer como pagou): o rascunho continua
    await page.getByRole('button', { name: 'Salvar entrada' }).click();
    await expect(page.getByText(/^Corrija os \d+ campos marcados e salve de novo\.$/)).toBeVisible();
    expect(await chaves()).toBe(1);
    await page.locator('#custo-0').fill('1.000,00');
    await page.locator('#custo-1').fill('1.100,00');
    await page.getByRole('radio', { name: 'Pago agora' }).click();
    await page.getByLabel('Saiu de').selectOption({ label: 'Conta bancária' });
    await expect(salvo).toBeVisible();
    await page.getByRole('button', { name: 'Salvar entrada' }).click();
    await expect(page).toHaveURL(/\/estoque\?entrada=\d+$/);
    await expect(page.getByText(/Entrada EN \d+ salva/)).toBeVisible();
    expect(await chaves()).toBe(0);
    await page.goto('/estoque/entrada');
    await pronta(page);
    await expect(aviso).toHaveCount(0);
    await expect(page.locator('#imei-0')).toHaveValue('');
  });

  await test.step('custos da venda na ficha: criar a conta, ligar uma já lançada e remover', async () => {
    await page.goto('/vendas');
    await page.getByRole('link', { name: 'VD 000001' }).click();
    await pronta(page);
    const custos = page.getByRole('region', { name: 'Custos da venda' });
    await expect(custos.getByRole('listitem').filter({ hasText: 'Brinde: Carregador' })).toContainText('Sem conta a pagar');
    await custos.getByRole('button', { name: 'Adicionar custo' }).click();
    const novo = custos.getByRole('group', { name: 'Novo custo' });
    await novo.getByRole('button', { name: 'Frete' }).click();
    await novo.getByLabel('Descrição').fill('Entrega do aparelho');
    await novo.getByLabel('Valor (R$)').fill('100,00');
    await novo.getByRole('button', { name: 'Criar conta' }).click();
    await novo.getByRole('button', { name: 'Adicionar custo' }).click();
    const entrega = custos.getByRole('listitem').filter({ hasText: 'Frete: Entrega do aparelho' });
    await expect(entrega).toContainText('Ligado à conta a pagar');
    // removido: sai do lucro, fica no histórico e a conta continua a pagar
    await custos.getByRole('button', { name: 'Remover custo Entrega do aparelho' }).click();
    await expect(custos.getByText('A conta continua em Contas a pagar.', { exact: false })).toBeVisible();
    await expect(custos.getByText('Custos removidos (1)')).toBeVisible();
    // a conta que ficou aparece para ligar: descrição e valor vêm dela
    await custos.getByRole('button', { name: 'Adicionar custo' }).click();
    await novo.getByRole('button', { name: /^Entrega do aparelho \(VD 000001\)/ }).click();
    await expect(novo.getByLabel('Valor (R$)')).toHaveValue('100,00');
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/venda-novo-custo.png`, fullPage: true });
    await novo.getByRole('button', { name: 'Adicionar custo' }).click();
    await expect(custos.getByRole('listitem').filter({ hasText: 'Brinde: Entrega do aparelho (VD 000001)' })).toContainText('Ligado à conta a pagar');
    await page.getByRole('button', { name: 'Mostrar lucro' }).click();
    await expect(page.getByRole('region', { name: 'Total' })).toContainText('− R$ 190,00');
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${info.project.name}/venda-custos.png`, fullPage: true });
    // no recibo do cliente o custo não aparece
    await expect(page.getByRole('region', { name: 'Itens' })).not.toContainText('Carregador');
  });

  await test.step('galeria: foto de cada tela para revisar o layout', async () => {
    // Fotos guardadas pelo CI (artefato "telas"); não conferem nada, só registram.
    const projeto = info.project.name;
    const telas: [string, string][] = [
      ['inicio', '/'], ['vender', '/vender'], ['vendas', '/vendas'], ['vendas-orcamentos', '/vendas/orcamentos'], ['assistencia-quadro', '/assistencia'],
      ['assistencia-lista', '/assistencia?ver=lista'], ['assistencia-nova', '/assistencia/nova'], ['assistencia-servicos', '/assistencia/servicos'], ['caixa', '/caixa'],
      ['estoque', '/estoque'], ['estoque-entrada', '/estoque/entrada'],
      ['produtos', '/estoque/produtos'], ['produto-novo', '/estoque/produtos/novo'], ['produtos-importar', '/estoque/produtos/importar'],
      ['inventario', '/estoque/inventario'], ['etiquetas', '/estoque/etiquetas'], ['calculadora', '/calculadora'],
      ['clientes', '/clientes'], ['clientes-novo', '/clientes/novo'], ['clientes-importar', '/clientes/importar'], ['clientes-aniversariantes', '/clientes?ver=aniversariantes'], ['clientes-posvenda', '/clientes?ver=posvenda'], ['relatorios', '/relatorios'], ['relatorios-vendas', '/relatorios?tipo=vendas'], ['relatorios-estoque', '/relatorios?tipo=estoque'], ['relatorios-comissao', '/relatorios?tipo=comissao'], ['financeiro', '/financeiro'], ['financeiro-nova', '/financeiro/nova'], ['financeiro-contas', '/financeiro/contas'], ['financeiro-crediario', '/financeiro/crediario'], ['financeiro-crediario-importar', '/financeiro/crediario/importar'], ['financeiro-resultado', '/financeiro/resultado'], ['configuracoes', '/configuracoes'], ['configuracoes-maquininhas', '/configuracoes?aba=maquininhas'], ['configuracoes-garantia', '/configuracoes?aba=garantia'], ['configuracoes-listas', '/configuracoes?aba=listas'], ['configuracoes-loja', '/configuracoes?aba=loja'], ['configuracoes-novo-perfil', '/configuracoes?aba=permissoes&novo=1'], ['equipe', '/configuracoes/equipe'], ['maquininhas', '/configuracoes/maquininhas'],
    ];
    for (const [nome, url] of telas) {
      await page.goto(url);
      await pronta(page);
      await page.screenshot({ path: `telas/${projeto}/${nome}.png`, fullPage: true });
      await legivelNoEscuro(page);
      await fotoEscura(page, `telas/${projeto}/escuro/${nome}.jpg`);
    }
    // fichas: a primeira de cada lista
    await page.goto('/vendas');
    await page.getByRole('link', { name: /^VD / }).first().click();
    await pronta(page);
    await page.screenshot({ path: `telas/${projeto}/venda.png`, fullPage: true });
    await legivelNoEscuro(page);
    await fotoEscura(page, `telas/${projeto}/escuro/venda.jpg`);
    await page.goto('/assistencia?status=todas');
    await page.getByRole('link', { name: /^OS / }).first().click();
    await pronta(page);
    await page.screenshot({ path: `telas/${projeto}/os.png`, fullPage: true });
    await legivelNoEscuro(page);
    await fotoEscura(page, `telas/${projeto}/escuro/os.jpg`);
    await page.goto('/estoque');
    await page.locator('.link-aparelho').first().click();
    await pronta(page);
    await page.screenshot({ path: `telas/${projeto}/aparelho.png`, fullPage: true });
    await legivelNoEscuro(page);
    await fotoEscura(page, `telas/${projeto}/escuro/aparelho.jpg`);
    // entrada de aparelhos em duas colunas só cabe a partir de ~1400 px (tela de notebook grande)
    if (projeto === 'computador') {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto('/estoque/entrada');
      await pronta(page);
      const principal = await page.locator('.entrada-principal').boundingBox();
      const resumo = await page.locator('.entrada-resumo').boundingBox();
      expect(resumo!.x, 'resumo ao lado do formulário').toBeGreaterThan(principal!.x + principal!.width - 1);
      await semRolagemLateral(page);
      await page.screenshot({ path: `telas/${projeto}/estoque-entrada-1440.png`, fullPage: true });
      await page.setViewportSize({ width: 1280, height: 800 });
    }
    // telas sem login
    const anonimo = await browser.newContext({ viewport: page.viewportSize(), locale: 'pt-BR' });
    const aba = await anonimo.newPage();
    for (const [nome, url] of [['entrar', '/entrar'], ['criar-conta', '/criar-conta'], ['esqueci-senha', '/esqueci-senha']] as const) {
      await aba.goto(url);
      await aba.screenshot({ path: `telas/${projeto}/${nome}.png`, fullPage: true });
    }
    await anonimo.close();
  });

  await test.step('assinatura: faixa do teste acabando e loja só para ver e exportar', async () => {
    const projeto = info.project.name;
    await mudarAssinatura(dono, { testeAteEmDias: 1 });
    await page.goto('/');
    await pronta(page);
    const faixa = page.locator('.faixa-assinatura');
    await expect(faixa).toContainText('Seu teste grátis acaba amanhã.');
    await expect(faixa.getByRole('link', { name: 'Assinar' })).toHaveAttribute('href', '/configuracoes?aba=assinatura');
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${projeto}/assinatura-faixa-teste.png`, fullPage: true });
    // o teste acabou sem cartão: só ver e exportar
    await mudarAssinatura(dono, { situacao: 'sem_assinatura' });
    await page.goto('/');
    await expect(faixa).toContainText('O teste grátis acabou: a loja está só para ver e exportar. Nada foi apagado.');
    await semRolagemLateral(page);
    await page.screenshot({ path: `telas/${projeto}/assinatura-so-leitura.png`, fullPage: true });
    // ver continua; gravar para na tela que explica
    await page.goto('/configuracoes?aba=margens');
    await pronta(page);
    await page.getByRole('button', { name: 'Salvar margens' }).click();
    await expect(page.getByRole('heading', { name: 'A loja está só para ver e exportar' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ir para Assinatura' })).toBeVisible();
    // exportar e a assinatura continuam
    expect((await page.request.get('/configuracoes/exportar')).status()).toBe(200);
    await page.goto('/configuracoes?aba=assinatura');
    await expect(page.getByRole('heading', { name: 'O teste grátis acabou' })).toBeVisible();
    // quem administra dá a cortesia: a loja volta a gravar e não vê cobrança
    const plataforma = await cortesiaNaPlataforma(browser, dono, 'Dar cortesia', page.viewportSize());
    const naLista = plataforma.getByRole('listitem').filter({ hasText: dono });
    await expect(naLista.getByText('Cortesia: não paga')).toBeVisible();
    await expect(naLista.getByRole('button', { name: 'Tirar cortesia' })).toBeVisible();
    await semRolagemLateral(plataforma);
    await plataforma.screenshot({ path: `telas/${projeto}/lojas-cortesia.png`, fullPage: true });
    await page.goto('/configuracoes?aba=assinatura');
    await expect(page.getByRole('heading', { name: 'Sua loja não paga assinatura' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Assinar com cartão' })).toHaveCount(0);
    await page.goto('/');
    await pronta(page);
    await expect(page.locator('.faixa-assinatura')).toHaveCount(0);
    // tira a cortesia: a loja ganha 7 dias de teste a partir de hoje
    await cortesiaNaPlataforma(browser, dono, 'Tirar cortesia', page.viewportSize(), plataforma);
    await expect(plataforma.getByRole('listitem').filter({ hasText: dono }).getByRole('button', { name: 'Dar cortesia' })).toBeVisible();
    await plataforma.context().close();
    await page.goto('/configuracoes?aba=assinatura');
    await expect(page.getByRole('heading', { name: 'Faltam 6 dias de teste' })).toBeVisible();
  });
});
