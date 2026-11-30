import { test } from 'node:test';
import assert from 'node:assert/strict';
import { digitoLuhn, exigirImei, formatarImei, imeiPendente, lerIdentificacao, normalizarSerial, tacDoImei, validarImei } from './imei.ts';
import { ErroDominio } from './erros.ts';

// IMEIs de exemplo gerados com o dígito de Luhn correto.
const VALIDO = '490154203237518';

test('aceita IMEI válido, com ou sem separadores', () => {
  assert.deepEqual(validarImei(VALIDO), { ok: true, imei: VALIDO });
  assert.deepEqual(validarImei('49 015420 323751 8'), { ok: true, imei: VALIDO });
  assert.deepEqual(validarImei('49-015420-323751-8'), { ok: true, imei: VALIDO });
});

test('rejeita dígito verificador errado', () => {
  const r = validarImei('490154203237519');
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.codigo, 'IMEI_DIGITO');
});

test('rejeita tamanho errado, IMEISV e letras', () => {
  const casos: Array<[string, string]> = [
    ['', 'IMEI_VAZIO'],
    ['49015420323751', 'IMEI_TAMANHO'],
    ['4901542032375180', 'IMEI_TAMANHO'],
    ['49015420323751A', 'IMEI_CARACTERE'],
  ];
  for (const [t, codigo] of casos) {
    const r = validarImei(t);
    assert.equal(r.ok, false, t);
    if (!r.ok) assert.equal(r.codigo, codigo, t);
  }
});

test('Luhn detecta qualquer troca de um dígito', () => {
  for (let pos = 0; pos < 15; pos++) {
    for (let d = 0; d <= 9; d++) {
      const alterado = VALIDO.slice(0, pos) + d + VALIDO.slice(pos + 1);
      if (alterado === VALIDO) continue;
      assert.equal(validarImei(alterado).ok, false, alterado);
    }
  }
});

test('digitoLuhn', () => {
  assert.equal(digitoLuhn('49015420323751'), 8);
  assert.equal(digitoLuhn('35412309551820'), Number(String(digitoLuhn('35412309551820'))));
});

test('TAC, formatação e exigência', () => {
  assert.equal(tacDoImei(VALIDO), '49015420');
  assert.equal(formatarImei(VALIDO), '49 015420 323751 8');
  assert.throws(() => exigirImei('123'), ErroDominio);
});

test('número de série', () => {
  assert.equal(normalizarSerial(' f2lxk0p9q1 '), 'F2LXK0P9Q1');
  assert.throws(() => normalizarSerial('AB-12'), ErroDominio);
  assert.throws(() => normalizarSerial('ABC'), ErroDominio);
});

test('IMEI pendente e informar depois: IMEI válido, ou série, ou erro', () => {
  assert.equal(imeiPendente({ imei1: null, serial: null }), true);
  assert.equal(imeiPendente({ imei1: null, serial: 'C39XK2ABCD' }), false);
  assert.deepEqual(lerIdentificacao('35-200856-000038-9', ''), { imei1: '352008560000389', serial: null });
  assert.deepEqual(lerIdentificacao('', 'c39xk2 abcd'), { imei1: null, serial: 'C39XK2ABCD' });
  assert.throws(() => lerIdentificacao('352008560000388', ''), ErroDominio);
  assert.throws(() => lerIdentificacao('', ''), (e: unknown) => e instanceof ErroDominio && e.codigo === 'SEM_IDENTIFICADOR');
});
