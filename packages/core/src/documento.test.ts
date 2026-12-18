import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ErroDominio } from './erros.ts';
import { cnpjValido, digitosCnpj, exigirCnpj, formatarCnpj, normalizarCnpj } from './documento.ts';

test('CNPJ numérico conhecido', () => {
  assert.ok(cnpjValido('11.222.333/0001-81'));
  assert.ok(cnpjValido('11222333000181'));
  assert.ok(!cnpjValido('11.222.333/0001-82'));
});

test('CNPJ alfanumérico: exemplo da Receita e cálculo de ida e volta', () => {
  assert.ok(cnpjValido('12.ABC.345/01DE-35'));
  assert.ok(cnpjValido('12abc34501de35'));
  for (const base of ['ABCDEFGHIJKL', 'Z1Y2X3W4V5U6', '000000000001']) {
    assert.ok(cnpjValido(base + digitosCnpj(base)), base);
  }
  assert.ok(!cnpjValido('12ABC34501DE36'));
});

test('formatos e sequências inválidos', () => {
  for (const ruim of ['', '123', '1122233300018', '112223330001811', '11222333000I81'.replace('I', '?'), '00000000000000', '11111111111111', '12ABC34501DEAB']) {
    assert.ok(!cnpjValido(ruim), ruim);
  }
});

test('normaliza, exige e formata', () => {
  assert.equal(normalizarCnpj(' 12.abc.345/01de-35 '), '12ABC34501DE35');
  assert.equal(exigirCnpj('11.222.333/0001-81'), '11222333000181');
  assert.throws(() => exigirCnpj('11.222.333/0001-00'), (e: unknown) => e instanceof ErroDominio && e.codigo === 'CNPJ_INVALIDO');
  assert.equal(formatarCnpj('12ABC34501DE35'), '12.ABC.345/01DE-35');
  assert.equal(formatarCnpj('11222333000181'), '11.222.333/0001-81');
});

test('WhatsApp: com ou sem 55, máscara e DDD obrigatório', async () => {
  const { lerWhatsapp, formatarWhatsapp } = await import('./documento.ts');
  assert.equal(lerWhatsapp('(11) 98765-4321'), '11987654321');
  assert.equal(lerWhatsapp('+55 11 98765-4321'), '11987654321');
  assert.equal(lerWhatsapp('1132654321'), '1132654321');
  assert.throws(() => lerWhatsapp('98765-4321'), /DDD/);
  assert.throws(() => lerWhatsapp('0198765432'), /DDD/);
  assert.equal(formatarWhatsapp('11987654321'), '(11) 98765-4321');
  assert.equal(formatarWhatsapp('1132654321'), '(11) 3265-4321');
});

test('CPF: dígitos verificadores, máscara e sequências repetidas', async () => {
  const { cpfValido, lerCpf, formatarCpf } = await import('./documento.ts');
  assert.equal(cpfValido('529.982.247-25'), true);
  assert.equal(cpfValido('529.982.247-24'), false);
  assert.equal(cpfValido('111.111.111-11'), false);
  assert.equal(cpfValido('1234'), false);
  assert.equal(lerCpf('529.982.247-25'), '52998224725');
  assert.throws(() => lerCpf('000'), /CPF/);
  assert.equal(formatarCpf('52998224725'), '529.982.247-25');
});

test('CPF mascarado para o link do cliente; CNPJ sai como está', async () => {
  const { mascararCpf, formatarCpf } = await import('./documento.ts');
  assert.equal(mascararCpf('52998224725'), '***.982.247-**');
  assert.equal(mascararCpf('529.982.247-25'), '***.982.247-**');
  assert.equal(mascararCpf('11222333000181'), '11222333000181');
  // o recibo formata de novo: a máscara não pode voltar a ser o CPF
  assert.equal(formatarCpf(mascararCpf('52998224725')), '***.982.247-**');
});
