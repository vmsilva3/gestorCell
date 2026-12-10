import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { pode, PERFIS_PADRAO } from '@gestorcell/core';

const fonte = readFileSync(new URL('./acoesSinal.ts', import.meta.url), 'utf8');

test('registrar e devolver sinal pedem permissão de vender e de mexer na OS', () => {
  for (const acao of ['registrarSinalAcao', 'devolverSinalAcao']) {
    const corpo = fonte.slice(fonte.indexOf(`function ${acao}(`)).split('\n}\n')[0]!;
    assert.match(corpo, /exigirPermissao\('venda\.criar'\)/, acao);
    assert.match(corpo, /exigirPermissao\('os\.criar'\)/, acao);
  }
});

test('nos perfis padrão, o Técnico não vende e o Vendedor vende', () => {
  assert.equal(pode(PERFIS_PADRAO.tecnico.permissoes, 'venda.criar'), false);
  assert.equal(pode(PERFIS_PADRAO.vendedor.permissoes, 'venda.criar'), true);
});
