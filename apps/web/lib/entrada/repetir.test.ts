import { test } from 'node:test';
import assert from 'node:assert/strict';
import { digitoLuhn } from '@gestorcell/core';
import type { LinhaFormulario } from './formulario.ts';
import { avisoDoImeiLido, mudarCampo, repetirLinha } from './repetir.ts';

const imei = (b: string) => b + digitoLuhn(b);
const A = imei('35678123450987');
const B = imei('35112093887650');
const linha = (x: Partial<LinhaFormulario> = {}): LinhaFormulario =>
  ({ modeloId: 'm1', imei: A, serial: 'S1', condicao: 'usado', bateria: '91', custo: '2.000,00', preco: '2.590,00', checklist: { conta: true }, ...x });

test('repete modelo, condição, custo e preço; IMEI, série, bateria e checklist ficam vazios', () => {
  assert.deepEqual(repetirLinha(linha(), 'iPhone 13'),
    { modeloId: 'm1', imei: '', serial: '', condicao: 'usado', bateria: '', custo: '2.000,00', preco: '2.590,00', repetido: true });
});

test('sem preço digitado continua sem preço (vale o sugerido); modelo fora do catálogo também conta como repetido', () => {
  assert.equal(repetirLinha(linha({ preco: '' }), 'iPhone 13').preco, '');
  assert.equal(repetirLinha(linha({ modeloId: '', custo: '', preco: '' }), 'Modelo novo').repetido, true);
});

test('anterior sem nada para repetir: linha nova sem a etiqueta', () => {
  assert.equal(repetirLinha(linha({ modeloId: '', custo: '', preco: '' }), '').repetido, undefined);
});

test('a etiqueta sai ao mudar o que foi repetido e fica ao preencher IMEI, série e bateria', () => {
  const r = repetirLinha(linha(), 'iPhone 13');
  for (const c of ['imei', 'serial', 'bateria'] as const) assert.equal(mudarCampo(r, c, '9').repetido, true, c);
  for (const c of ['modeloId', 'condicao', 'custo', 'preco'] as const) assert.equal('repetido' in mudarCampo(r, c, '9'), false, c);
  assert.equal(mudarCampo(r, 'imei', B).imei, B);
});

test('câmera: IMEI bom entra limpo; reler o do próprio aparelho não é repetido', () => {
  const linhas = [linha(), linha({ imei: '' })];
  assert.deepEqual(avisoDoImeiLido(` ${B} `, linhas, 1), { imei: B });
  assert.deepEqual(avisoDoImeiLido(A, linhas, 0), { imei: A });
});

test('câmera: IMEI que já está em outro aparelho, mesmo com espaços, não entra', () => {
  const r = avisoDoImeiLido(A, [linha({ imei: `${A.slice(0, 2)} ${A.slice(2)}` }), linha({ imei: '' })], 1);
  assert.deepEqual(r, { aviso: `O IMEI lido (final ${A.slice(-4)}) já está no aparelho 1. Leia o do outro aparelho.` });
});

test('câmera: código do produto, série ou IMEI com dígito errado não entra', () => {
  const errado = A.slice(0, 14) + String((Number(A[14]) + 1) % 10);
  for (const c of ['7891234567895', 'F2LXK0ABCD12', errado, '']) {
    const r = avisoDoImeiLido(c, [linha({ imei: '' })], 0);
    assert.ok('aviso' in r && r.aviso.startsWith('O código lido não é um IMEI.'), c);
  }
});
