// Trava limites que já existem: tamanho das listas importadas, tamanho do
// envio, link de cliente impossível de adivinhar e aviso claro quando o login
// recusa por excesso de pedidos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mensagemErroLogin } from './auth/regras.ts';
import { mensagemErroCadastro } from './cadastro/regras.ts';
import { mensagemErroConvite } from './equipe/regras.ts';
import { TAMANHO_MAXIMO } from './fotos/regras.ts';
import { limparLinhasClientes, LIMITE_CLIENTES } from './importacao/clientes.ts';
import { limparLinhasCrediario, LIMITE_PARCELAS } from './importacao/crediario.ts';

const ler = (caminho: string) => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8');

test('pedido recusado por excesso vira aviso para esperar', () => {
  for (const codigo of ['over_request_rate_limit', 'over_email_send_rate_limit']) {
    assert.match(mensagemErroLogin(codigo), /Espere/);
    assert.match(mensagemErroCadastro(codigo).mensagem, /Espere/);
    assert.match(mensagemErroConvite(codigo), /Espere/);
  }
});

test('o servidor corta a lista importada no limite, venha o que vier do navegador', () => {
  const muitas = (n: number) => Array.from({ length: n + 5 }, () => ({}));
  assert.equal(limparLinhasClientes(muitas(LIMITE_CLIENTES)).length, LIMITE_CLIENTES);
  assert.equal(limparLinhasCrediario(muitas(LIMITE_PARCELAS)).length, LIMITE_PARCELAS);
});

test('o envio pela tela tem teto, e a foto cabe nele', () => {
  const teto = /bodySizeLimit:\s*'([\d.]+)mb'/.exec(ler('next.config.ts'))?.[1];
  assert.ok(teto, 'next.config.ts precisa fixar bodySizeLimit');
  assert.ok(TAMANHO_MAXIMO < Number(teto) * 1024 * 1024);
});

test('links de cliente (recibo, orçamento e OS) usam 32 bytes aleatórios', () => {
  for (const arquivo of ['lib/recibo/dados.ts', 'lib/orcamentos/dados.ts', 'lib/os/dados.ts']) {
    assert.match(ler(arquivo), /const token = randomBytes\(32\)\.toString\('base64url'\);/, arquivo);
  }
});
