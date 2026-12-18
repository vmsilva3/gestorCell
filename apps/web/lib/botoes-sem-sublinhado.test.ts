// Link com cara de botão ("Falar com o suporte", "Fazer agora", atalhos) não leva
// sublinhado, como no protótipo. Confere a regra central do globais.css e que todo
// link (<a> ou <Link>) com classe de botão nas telas está coberto por ela.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const css = readFileSync(join(raiz, 'app/globais.css'), 'utf8');

const achou = css.match(/a:is\(([^)]*)\),\s*a:is\(\1\):is\(([^)]*)\)\s*\{\s*text-decoration:\s*none;\s*\}/);
const classes = achou?.[1] ?? '';
const estados = achou?.[2] ?? '';

test('globais.css tira o sublinhado dos links com classe de botão, em todos os estados', () => {
  assert.ok(achou, 'regra central "a:is(...) { text-decoration: none }" não encontrada no globais.css');
  assert.match(classes, /\[class\*='botao'\]/);
  for (const estado of [':hover', ':focus-visible', ':visited']) assert.ok(estados.includes(estado), `falta ${estado}`);
  // o contorno do foco pelo teclado continua
  assert.match(css, /:focus-visible\s*\{\s*outline:/);
});

function arquivos(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) return arquivos(caminho);
    return caminho.endsWith('.tsx') ? [caminho] : [];
  });
}

test('todo link com classe de botão nas telas está na regra sem sublinhado', () => {
  const cobertas = new Set([...classes.matchAll(/\.([a-z-]+)/g)].map((m) => m[1] ?? ''));
  const coberta = (c: string) => c.includes('botao') || cobertas.has(c);
  // classes que desenham botão (fundo ou borda com cantos) e aparecem em links
  const pareceBotao = (c: string) => /botao|^atalho|^pilula$|^aba(-clientes)?$|^filtro-conta$/.test(c);
  const faltando = new Set<string>();
  for (const arq of [...arquivos(join(raiz, 'app')), ...arquivos(join(raiz, 'components'))]) {
    const fonte = readFileSync(arq, 'utf8');
    for (const m of fonte.matchAll(/<(?:a|Link)\b[^>]*?className="([^"]+)"/g)) {
      for (const c of (m[1] ?? '').split(/\s+/)) if (pareceBotao(c) && !coberta(c)) faltando.add(c);
    }
  }
  assert.deepEqual([...faltando], [], `classes de botão sem a regra: ${[...faltando].join(', ')}`);
});
