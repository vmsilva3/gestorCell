import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  chaveDoItemNovo, checklistPadrao, conferirAjusteChecklist, itensAtivos, itensDoRegistro, limparRotuloChecklist, montarChecklist,
  type AjusteChecklist,
} from './checklist.ts';
import { ErroDominio } from './erros.ts';

test('sem ajuste, o checklist da loja é o padrão do sistema', () => {
  assert.deepEqual(montarChecklist('troca', []), checklistPadrao('troca'));
  assert.equal(montarChecklist('os', []).length, 11);
  assert.ok(montarChecklist('troca', []).find((i) => i.chave === 'conta')?.obrigatorio);
});

test('ajustes: desliga padrão, obrigatório só na troca, conta não muda, próprios no fim', () => {
  const ajustes: AjusteChecklist[] = [
    { uso: 'troca', chave: 'sinal', rotulo: null, obrigatorio: false, ativo: false },
    { uso: 'troca', chave: 'cameras', rotulo: null, obrigatorio: true, ativo: true },
    { uso: 'troca', chave: 'conta', rotulo: null, obrigatorio: false, ativo: false },
    { uso: 'troca', chave: 'p2', rotulo: 'Nota fiscal', obrigatorio: false, ativo: true },
    { uso: 'troca', chave: 'p1', rotulo: 'Caixa original', obrigatorio: true, ativo: true },
    { uso: 'os', chave: 'p1', rotulo: 'Chip na gaveta', obrigatorio: true, ativo: true },
  ];
  const t = montarChecklist('troca', ajustes);
  assert.equal(t.find((i) => i.chave === 'sinal')?.ativo, false);
  assert.equal(t.find((i) => i.chave === 'cameras')?.obrigatorio, true);
  assert.deepEqual(t.find((i) => i.chave === 'conta'), { chave: 'conta', rotulo: 'iCloud ou conta Google desvinculada', obrigatorio: true, ativo: true, padrao: true });
  assert.deepEqual(t.slice(-2).map((i) => i.rotulo), ['Caixa original', 'Nota fiscal']);
  assert.equal(itensAtivos(t).length, t.length - 1);
  const os = montarChecklist('os', ajustes);
  assert.deepEqual(os.at(-1), { chave: 'p1', rotulo: 'Chip na gaveta', obrigatorio: false, ativo: true, padrao: false });
});

test('item novo: chave seguinte, recusa repetido e passar de 15', () => {
  assert.equal(chaveDoItemNovo('os', [], 'Chip na gaveta'), 'p1');
  const ajustes: AjusteChecklist[] = [{ uso: 'os', chave: 'p3', rotulo: 'X', obrigatorio: false, ativo: false }];
  assert.equal(chaveDoItemNovo('os', ajustes, 'Y'), 'p4');
  assert.throws(() => chaveDoItemNovo('os', ajustes, 'x'), (e: unknown) => e instanceof ErroDominio && e.codigo === 'ITEM_REPETIDO');
  assert.throws(() => chaveDoItemNovo('troca', [], 'câmeras frontal e traseira'), (e: unknown) => e instanceof ErroDominio && e.codigo === 'ITEM_REPETIDO');
  const cheio = Array.from({ length: 15 }, (_, i): AjusteChecklist => ({ uso: 'os', chave: `p${i + 1}`, rotulo: `Item ${i + 1}`, obrigatorio: false, ativo: false }));
  assert.throws(() => chaveDoItemNovo('os', cheio, 'Outro'), (e: unknown) => e instanceof ErroDominio && e.codigo === 'CHECKLIST_CHEIO');
});

test('ajuste: conta desvinculada é fixa; OS não tem obrigatório', () => {
  assert.throws(() => conferirAjusteChecklist('troca', 'conta', { ativo: false, obrigatorio: true }), (e: unknown) => e instanceof ErroDominio && e.codigo === 'ITEM_FIXO');
  assert.throws(() => conferirAjusteChecklist('os', 'liga', { ativo: true, obrigatorio: true }), (e: unknown) => e instanceof ErroDominio && e.codigo === 'OS_SEM_OBRIGATORIO');
  assert.doesNotThrow(() => conferirAjusteChecklist('troca', 'tela', { ativo: false, obrigatorio: false }));
});

test('registro salvo mostra os itens conferidos nele; nome de item novo', () => {
  const itens = montarChecklist('os', [{ uso: 'os', chave: 'liga', rotulo: null, obrigatorio: false, ativo: false }]);
  assert.deepEqual(itensDoRegistro(itens, { liga: 'ok', tela: 'problema' }).map((i) => i.chave), ['liga', 'tela']);
  assert.equal(itensDoRegistro(itens, null).length, 10);
  assert.equal(limparRotuloChecklist('  Chip   na gaveta '), 'Chip na gaveta');
  assert.equal(limparRotuloChecklist(''), null);
  assert.equal(limparRotuloChecklist('a'.repeat(61)), null);
});

test('chaves padrão do core e da migração 0051 (checklist_item) são iguais', () => {
  const sql = readFileSync(new URL('../../db/migrations/0051_checklist_e_margens.sql', import.meta.url), 'utf8');
  const troca = /chave IN \(([^)]*)\)\s*-- checklist:troca/.exec(sql)?.[1];
  const os = /chave IN \(([^)]*)\)\s*-- checklist:os/.exec(sql)?.[1];
  const chaves = (t: string | undefined) => [...(t ?? '').matchAll(/'(\w+)'/g)].map((m) => m[1]);
  assert.deepEqual(chaves(troca), checklistPadrao('troca').map((i) => i.chave).filter((c) => c !== 'conta'));
  assert.deepEqual(chaves(os), checklistPadrao('os').map((i) => i.chave));
});
