import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { COR_BARRA, normalizarTema, SCRIPT_TEMA } from './regras.ts';

/** Navegador mínimo para rodar o script do <head> de verdade. */
function navegador({ escuro = false, guardado = null as string | null, bloqueado = false } = {}) {
  const atributos: Record<string, string> = {};
  const metas: { name: string; content: string }[] = [];
  const guarda = new Map<string, string>(guardado ? [['tema', guardado]] : []);
  const ouvintes: Record<string, () => void> = {};
  const aparelho = { matches: escuro, addEventListener: (_: string, f: () => void) => { ouvintes.aparelho = f; } };
  const falha = () => { throw new Error('bloqueado'); };
  const window = { matchMedia: () => aparelho, addEventListener: () => {}, dispatchEvent: () => true } as Record<string, unknown>;
  runInNewContext(SCRIPT_TEMA, {
    window,
    Event: class {},
    localStorage: bloqueado ? { getItem: falha, setItem: falha } : { getItem: (k: string) => guarda.get(k) ?? null, setItem: (k: string, v: string) => guarda.set(k, v) },
    document: {
      documentElement: { setAttribute: (n: string, v: string) => { atributos[n] = v; } },
      querySelector: () => metas[0] ?? null,
      createElement: () => ({ name: '', content: '' }),
      head: { appendChild: (m: { name: string; content: string }) => metas.push(m) },
    },
  });
  return {
    tema: () => atributos['data-tema'],
    barra: () => metas[0]?.content,
    escolher: (p: string) => (window.gestorcellTema as (p: string) => void)(p),
    mudarAparelho: (e: boolean) => { aparelho.matches = e; ouvintes.aparelho?.(); },
    guarda,
  };
}

test('sem escolha, o tema segue o aparelho e acompanha a troca', () => {
  const n = navegador({ escuro: true });
  assert.equal(n.tema(), 'escuro');
  assert.equal(n.barra(), COR_BARRA.escuro);
  n.mudarAparelho(false);
  assert.equal(n.tema(), 'claro');
  assert.equal(n.barra(), COR_BARRA.claro);
});

test('a escolha manual vale mais que o aparelho e fica guardada', () => {
  assert.equal(navegador({ escuro: true, guardado: 'claro' }).tema(), 'claro');
  assert.equal(navegador({ guardado: 'escuro' }).tema(), 'escuro');
  const n = navegador();
  n.escolher('escuro');
  assert.equal(n.tema(), 'escuro');
  assert.equal(n.guarda.get('tema'), 'escuro');
  n.escolher('automatico');
  assert.equal(n.tema(), 'claro');
});

test('com o armazenamento bloqueado, a escolha ainda vale na tela', () => {
  const n = navegador({ bloqueado: true });
  assert.equal(n.tema(), 'claro');
  n.escolher('escuro');
  assert.equal(n.tema(), 'escuro');
});

test('valor desconhecido guardado vira Automático', () => {
  assert.equal(normalizarTema('roxo'), 'automatico');
  assert.equal(normalizarTema(null), 'automatico');
  assert.equal(normalizarTema('escuro'), 'escuro');
});
