// Regras de proteção do navegador que o código já cumpre e não pode perder.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('../../', import.meta.url));

function arquivos(pasta: string): string[] {
  return readdirSync(join(raiz, pasta), { withFileTypes: true }).flatMap((e) => {
    const caminho = join(pasta, e.name);
    if (e.isDirectory()) return arquivos(caminho);
    return /\.tsx?$/.test(e.name) && !/\.(test|banco)\.ts$/.test(e.name) ? [caminho] : [];
  });
}

const ler = (caminho: string) => readFileSync(join(raiz, caminho), 'utf8');

test('rota que responde com dado de loja não deixa o navegador guardar a resposta', () => {
  const rotas = arquivos('app').filter((a) => a.endsWith(`${sep}route.ts`) && /\bcontexto\(/.test(ler(a)));
  assert.ok(rotas.length >= 5, 'a busca por rotas com dado de loja não achou o esperado');
  const sem = rotas.filter((a) => !/['"]?cache-control['"]?\s*:\s*['"]no-store['"]/i.test(ler(a))).map((a) => relative(raiz, join(raiz, a)));
  assert.deepEqual(sem, [], 'acrescente o cabeçalho Cache-Control: no-store nestas rotas');
});

test('ações do servidor só aceitam envio do próprio site', () => {
  // allowedOrigins libera outros sites; só pode entrar com decisão registrada.
  assert.doesNotMatch(ler('next.config.ts'), /allowedOrigins/);
});

test('nenhuma resposta nossa é liberada para outro site ler', () => {
  const abertos = ['app', 'lib', 'components'].flatMap(arquivos).concat('next.config.ts', 'proxy.ts')
    .filter((a) => /access-control-allow-origin/i.test(ler(a)));
  assert.deepEqual(abertos, []);
});

test('o servidor não anuncia a tecnologia usada', () => {
  assert.match(ler('next.config.ts'), /poweredByHeader:\s*false/);
});
