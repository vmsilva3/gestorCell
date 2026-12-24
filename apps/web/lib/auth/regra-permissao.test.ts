// Garante a regra 11 do CLAUDE.md: toda tela da loja, toda ação do servidor e
// toda rota confere quem é a pessoa. Ação ou rota nova sem conferência quebra
// aqui; se for pública de propósito, entre na lista abaixo e diga por quê.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = fileURLToPath(new URL('../..', import.meta.url));

/** Abrem sem a conferência: login, cadastro e o que o cliente faz pelo link. */
const SEM_SESSAO = new Set([
  'app/acompanhar/[token]/acoes.ts:decidirOrcamentoPublicoAcao',
  'app/o/[token]/acoes.ts:aceitarOrcamentoAcao',
  'app/api/erro-cliente/route.ts:POST',
  'app/api/saude/route.ts:GET',
  // aviso da Stripe: quem prova a origem é a assinatura (HMAC) do corpo
  'app/api/stripe/aviso/route.ts:POST',
  // botões de WhatsApp da página de venda: só redireciona, sem dado de loja
  'app/site/whatsapp/route.ts:GET',
  'app/auth/confirmar/route.ts:GET',
  'app/auth/confirmar/route.ts:POST',
  'lib/auth/acoes.ts:entrar',
  'lib/auth/acoes.ts:sair',
  'lib/auth/senha.ts:definirSenha',
  'lib/auth/senha.ts:esqueciSenha',
  'lib/cadastro/acoes.ts:criarConta',
  'lib/cadastro/acoes.ts:concluirCadastro',
]);

/** Telas de (loja) que só exigem a sessão ou só redirecionam. */
const TELAS_SEM_PERMISSAO = new Set(['app/(loja)/sem-acesso/page.tsx', 'app/(loja)/caixa/fechar/page.tsx']);

const CONFERE = /\b(exigirPermissao|exigirPermissaoConsulta|exigirSessao|exigirPlataforma|sessaoLiberada)\(/;

/**
 * Funções que conferem a permissão sem a trava da assinatura (funcionam com a
 * loja só para ver e exportar): só consultam. Nova aqui só se não grava nada.
 */
const CONSULTAS = new Set([
  'app/(loja)/estoque/inventario/[id]/planilha/route.ts:GET',
  'app/(loja)/financeiro/contador/route.ts:GET',
  'app/(loja)/relatorios/csv/route.ts:GET',
  'lib/inicio/acoes.ts:avisarOsProntaAcao',
  'lib/orcamentos/acoes.ts:linkDoOrcamentoAcao',
  'lib/os/acoes.ts:linkDaOsAcao',
  'lib/recibo/acoes.ts:linkDoReciboAcao',
]);

function arquivos(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    if (d.name === 'node_modules' || d.name.startsWith('.')) return [];
    const caminho = join(dir, d.name);
    if (d.isDirectory()) return arquivos(caminho);
    return /\.tsx?$/.test(d.name) && !/\.(test|banco)\.ts$/.test(d.name) ? [caminho] : [];
  });
}

const fontes = ['app', 'lib', 'components']
  .flatMap((p) => arquivos(join(WEB, p)))
  .map((a) => ({ a: relative(WEB, a).replaceAll('\\', '/'), texto: readFileSync(a, 'utf8') }));

/**
 * Cada função exportada com o seu corpo. A conferência pode estar numa função
 * local do mesmo arquivo (como `executar`), chamada pela exportada.
 */
function exportadas(texto: string): { nome: string; confere: boolean }[] {
  const funcoes = texto.split(/^(?=(?:export )?(?:default )?(?:async )?function )/m).flatMap((corpo) => {
    const m = /^(export )?(?:default )?(?:async )?function (\w+)/.exec(corpo);
    return m ? [{ exportada: Boolean(m[1]), nome: m[2]!, corpo }] : [];
  });
  const auxiliares = funcoes.filter((f) => !f.exportada && CONFERE.test(f.corpo)).map((f) => f.nome);
  return funcoes.filter((f) => f.exportada).map(({ nome, corpo }) => ({
    nome,
    confere: CONFERE.test(corpo) || auxiliares.some((x) => new RegExp(`\\b${x}\\(`).test(corpo)),
  }));
}

test('toda ação do servidor e toda rota confere a sessão', () => {
  const portas = fontes.filter(({ a, texto }) => /^['"]use server['"]/m.test(texto) || a.endsWith('/route.ts'));
  const sem = portas.flatMap(({ a, texto }) => exportadas(texto).filter((f) => !f.confere).map((f) => `${a}:${f.nome}`));
  assert.deepEqual(sem.filter((x) => !SEM_SESSAO.has(x)), [], 'sem conferência de sessão');
  assert.deepEqual([...SEM_SESSAO].filter((x) => !sem.includes(x)), [], 'sobrando na lista das que abrem sem sessão');
});

test('só as consultas da lista passam por cima da trava da assinatura', () => {
  const usam = fontes.filter(({ a }) => a !== 'lib/auth/sessao.ts').flatMap(({ a, texto }) => texto.split(/^(?=(?:export )?(?:default )?(?:async )?function )/m)
    .flatMap((corpo) => {
      const m = /^export (?:default )?(?:async )?function (\w+)/.exec(corpo);
      return m && /\bexigirPermissaoConsulta\(/.test(corpo) ? [`${a}:${m[1]}`] : [];
    }));
  assert.deepEqual(usam.sort(), [...CONSULTAS].sort());
});

test('toda ação é uma função declarada, que o teste acima enxerga', () => {
  const fora = fontes.filter(({ a, texto }) => (/^['"]use server['"]/m.test(texto) || a.endsWith('/route.ts'))
    && /^export (const|let|var|default (?!async function|function)|\{)/m.test(texto.replace(/^export const (dynamic|runtime|maxDuration|revalidate)\b.*$/gm, '')));
  assert.deepEqual(fora.map((f) => f.a), []);
});

test('não há "use server" dentro de função', () => {
  assert.deepEqual(fontes.filter(({ texto }) => /^[ \t]+['"]use server['"]/m.test(texto)).map((f) => f.a), []);
});

test('toda tela da loja confere a permissão', () => {
  const sem = fontes
    .filter(({ a }) => a.startsWith('app/(loja)/') && a.endsWith('/page.tsx') && !TELAS_SEM_PERMISSAO.has(a))
    .filter(({ texto }) => !/await exigirPermissaoTela\(/.test(texto))
    .map((f) => f.a);
  assert.deepEqual(sem, []);
});
