import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  CAMPOS_ETIQUETA, MODELOS_ETIQUETA_PADRAO, TAMANHOS_ETIQUETA, camposDoUso, parcelaDaEtiqueta, repetirCopias, rotuloCampo, validarModeloEtiqueta,
} from './etiqueta.ts';
import { cobrarParaReceber } from './taxas.ts';

const sql = readFileSync(new URL('../../db/migrations/0049_modelos_etiqueta.sql', import.meta.url), 'utf8');

test('modelos padrão do core e da migração 0049 (modelos_etiqueta_padrao) são iguais', () => {
  const bloco = /-- modelos:inicio([\s\S]*?)-- modelos:fim/.exec(sql);
  assert.ok(bloco, 'marcadores dos modelos não encontrados na migração');
  const doBanco = [...(bloco[1] ?? '').matchAll(/\((\d+), '([^']+)', '(\w+)', '(\w+)', ARRAY\[([^\]]*)\], (\d+), (\d+), (true|false)\)/g)]
    .map((m) => [m[2], m[3], m[4], (m[5] ?? '').replaceAll("'", '').split(', ').join(','), m[6], m[7], m[8]].join('|'));
  const doCore = MODELOS_ETIQUETA_PADRAO.map((m) => [m.nome, m.uso, m.tamanho, m.campos.join(','), m.parcelas, m.copias, m.padrao].join('|'));
  assert.deepEqual(doBanco, doCore);
});

test('tamanhos e campos do core são os mesmos das regras da tabela', () => {
  const tamanhos = /tamanho\s+text NOT NULL CHECK \(tamanho IN \(([^)]*)\)\)/.exec(sql)?.[1]?.replaceAll("'", '').split(', ');
  assert.deepEqual(tamanhos, [...TAMANHOS_ETIQUETA]);
  const campos = /campos <@ ARRAY\[([^\]]*)\]/.exec(sql)?.[1]?.replaceAll("'", '').split(', ');
  assert.deepEqual(campos, [...CAMPOS_ETIQUETA]);
});

test('um padrão por uso entre os modelos de toda loja nova', () => {
  for (const uso of ['aparelho', 'produto'] as const) assert.equal(MODELOS_ETIQUETA_PADRAO.filter((m) => m.uso === uso && m.padrao).length, 1);
});

test('produto não tem condição nem bateria', () => {
  assert.ok(camposDoUso('aparelho').includes('bateria'));
  assert.ok(!camposDoUso('produto').includes('bateria'));
  assert.ok(!camposDoUso('produto').includes('condicao'));
  assert.equal(rotuloCampo('codigo_barras', 'produto'), 'Código de barras');
  assert.equal(rotuloCampo('codigo_barras', 'aparelho'), 'Código de barras do IMEI');
});

test('validar modelo: arruma o nome, tira campo que não é do uso e confere limites', () => {
  const m = validarModeloEtiqueta({ nome: '  Vitrine   nova ', uso: 'produto', tamanho: '50x25', campos: ['modelo', 'bateria', 'preco'], parcelas: '12', copias: '2' });
  assert.deepEqual(m, { nome: 'Vitrine nova', uso: 'produto', tamanho: '50x25', campos: ['modelo', 'preco'], parcelas: 12, copias: 2 });
  const base = { nome: 'X', uso: 'aparelho', tamanho: 'a4', campos: ['qr'], parcelas: 10, copias: 1 };
  assert.throws(() => validarModeloEtiqueta({ ...base, nome: ' ' }), { codigo: 'NOME_OBRIGATORIO' });
  assert.throws(() => validarModeloEtiqueta({ ...base, nome: 'x'.repeat(31) }), { codigo: 'NOME_LONGO' });
  assert.throws(() => validarModeloEtiqueta({ ...base, uso: 'outro' }), { codigo: 'USO_INVALIDO' });
  assert.throws(() => validarModeloEtiqueta({ ...base, tamanho: '70x30' }), { codigo: 'TAMANHO_INVALIDO' });
  assert.throws(() => validarModeloEtiqueta({ ...base, campos: [] }), { codigo: 'ETIQUETA_VAZIA' });
  assert.throws(() => validarModeloEtiqueta({ ...base, campos: ['custo'] }), { codigo: 'CAMPO_INVALIDO' });
  assert.throws(() => validarModeloEtiqueta({ ...base, parcelas: 1 }), { codigo: 'PARCELAS_INVALIDAS' });
  assert.throws(() => validarModeloEtiqueta({ ...base, parcelas: 25 }), { codigo: 'PARCELAS_INVALIDAS' });
  assert.throws(() => validarModeloEtiqueta({ ...base, copias: 0 }), { codigo: 'COPIAS_INVALIDAS' });
  assert.throws(() => validarModeloEtiqueta({ ...base, copias: 1.5 }), { codigo: 'COPIAS_INVALIDAS' });
});

test('parcela da etiqueta repassa a taxa da maquininha, como a calculadora', () => {
  const tabela = { debitoBps: 199, creditoBps: [315, 450, 500, 550, 600, 650, 700, 750, 800, 1290] };
  const p = parcelaDaEtiqueta(339000, tabela, 10);
  const c = cobrarParaReceber(339000, 1290, 10);
  assert.deepEqual(p, { parcelas: 10, valorParcela: c.valorParcela, total: c.bruto });
  assert.ok(p && p.total > 339000 && p.valorParcela * 10 === p.total);
  // sem taxa para 12x, sem maquininha ou sem preço: não sai
  assert.equal(parcelaDaEtiqueta(339000, tabela, 12), null);
  assert.equal(parcelaDaEtiqueta(339000, null, 10), null);
  assert.equal(parcelaDaEtiqueta(null, tabela, 10), null);
  assert.equal(parcelaDaEtiqueta(0, tabela, 10), null);
});

test('cópias por aparelho, sem passar do limite', () => {
  assert.deepEqual(repetirCopias(['a', 'b'], 2, 300), ['a', 'a', 'b', 'b']);
  assert.deepEqual(repetirCopias(['a', 'b'], 3, 4), ['a', 'a', 'a', 'b']);
  assert.deepEqual(repetirCopias(['a'], 0, 10), ['a']);
});
