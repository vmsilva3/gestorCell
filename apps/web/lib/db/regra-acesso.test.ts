// Garante a regra do CLAUDE.md: só lib/db fala com o banco. Qualquer outro
// arquivo da aplicação usa `comEmpresa` (de '@/lib/db'), nunca o driver direto.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = fileURLToPath(new URL('../..', import.meta.url));
const PASTA_DB = join('lib', 'db') + sep;
// O ajudante do e2e muda a assinatura no banco local do teste (a Stripe não
// está ligada no CI). Não é a aplicação: não vai para o servidor.
const AJUDANTE_E2E = join('e2e', 'apoio.ts');

function arquivos(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    if (d.name === 'node_modules' || d.name.startsWith('.')) return [];
    const caminho = join(dir, d.name);
    if (d.isDirectory()) return arquivos(caminho);
    return /\.(ts|tsx|js|jsx|mjs|cjs)$/.test(d.name) ? [caminho] : [];
  });
}

test('só lib/db importa o driver do Postgres ou mexe em set_config', () => {
  const fora = arquivos(WEB)
    .map((a) => ({ a: relative(WEB, a), texto: readFileSync(a, 'utf8') }))
    .filter(({ a }) => !a.startsWith(PASTA_DB) && a !== AJUDANTE_E2E)
    .filter(({ texto }) => /from\s+['"](postgres|pg)['"]|require\(\s*['"](postgres|pg)['"]|set_config\s*\(/.test(texto))
    .map(({ a }) => a);
  assert.deepEqual(fora, [], `acesso direto ao banco fora de lib/db: ${fora.join(', ')}`);
});

test('dentro de lib/db, só conexao.ts cria o cliente', () => {
  const criam = arquivos(join(WEB, 'lib', 'db'))
    .filter((a) => !a.endsWith('.test.ts') && !a.endsWith('.banco.ts'))
    .filter((a) => /^import\s+postgres\s+from\s+['"]postgres['"]/m.test(readFileSync(a, 'utf8')))
    .map((a) => relative(WEB, a));
  assert.deepEqual(criam, [join('lib', 'db', 'conexao.ts')]);
});
