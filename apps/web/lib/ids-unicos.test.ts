// Ids repetidos na mesma página quebram o rótulo do campo (o clique e o leitor
// de tela vão para o campo errado). Confere os formulários que dividem página.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('formulários da ficha do produto não repetem id de campo', () => {
  const fonte = readFileSync(new URL('../app/(loja)/estoque/produtos/Formularios.tsx', import.meta.url), 'utf8');
  // só os formulários que aparecem juntos na ficha (tudo menos o de novo produto)
  const ficha = fonte.slice(fonte.indexOf('export function FormularioEditarProduto'));
  const ids = [...ficha.matchAll(/<Campo nome="([^"]+)"(?: id="([^"]+)")?/g)].map((m) => m[2] ?? m[1]);
  const repetidos = ids.filter((id, i) => ids.indexOf(id) !== i);
  assert.deepEqual(repetidos, [], `ids repetidos: ${repetidos.join(', ')}`);
});
