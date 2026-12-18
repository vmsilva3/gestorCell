import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { SENHA_VAZADA_DE_TESTE, senhaJaVazou, URL_FAIXA } from './senha-vazada.ts';

const SENHA = 'uma-senha-qualquer-9';
const hash = createHash('sha1').update(SENHA).digest('hex').toUpperCase();

function servico(corpo: string, status = 200) {
  const pedidos: { url: string; init: RequestInit }[] = [];
  const buscar = async (url: string, init: RequestInit) => {
    pedidos.push({ url, init });
    return new Response(corpo, { status });
  };
  return { pedidos, buscar };
}

test('envia só os 5 primeiros caracteres do hash, com enchimento, e nunca a senha', async () => {
  const s = servico('');
  await senhaJaVazou(SENHA, { modo: '', buscar: s.buscar, log: () => {} });
  assert.equal(s.pedidos.length, 1);
  assert.equal(s.pedidos[0]!.url, `${URL_FAIXA}${hash.slice(0, 5)}`);
  assert.equal((s.pedidos[0]!.init.headers as Record<string, string>)['Add-Padding'], 'true');
  const tudo = JSON.stringify(s.pedidos);
  assert.ok(!tudo.includes(SENHA) && !tudo.includes(hash.slice(5)));
});

test('recusa quando o final do hash está na resposta', async () => {
  const s = servico(`AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA:0\r\n${hash.slice(5)}:42\r\n`);
  assert.equal(await senhaJaVazou(SENHA, { modo: '', buscar: s.buscar }), true);
});

test('aceita quando não está ou só aparece como enchimento', async () => {
  assert.equal(await senhaJaVazou(SENHA, { modo: '', buscar: servico('ABC:3').buscar }), false);
  assert.equal(await senhaJaVazou(SENHA, { modo: '', buscar: servico(`${hash.slice(5)}:0`).buscar }), false);
});

test('serviço fora do ar ou lento: deixa seguir e registra sem a senha', async () => {
  const logs: string[] = [];
  const log = (m: string) => logs.push(m);
  assert.equal(await senhaJaVazou(SENHA, { modo: '', buscar: servico('', 503).buscar, log }), false);
  const falha = async () => { throw new TypeError('fetch failed'); };
  assert.equal(await senhaJaVazou(SENHA, { modo: '', buscar: falha, log }), false);
  const lento = (_u: string, init: RequestInit) => new Promise<Response>((_r, rejeitar) => {
    init.signal?.addEventListener('abort', () => rejeitar(init.signal?.reason));
  });
  // o relógio do AbortSignal.timeout não segura o processo: este segura
  const segura = setTimeout(() => {}, 1000);
  assert.equal(await senhaJaVazou(SENHA, { modo: '', buscar: lento, tempoLimiteMs: 20, log }), false);
  clearTimeout(segura);
  assert.equal(logs.length, 3);
  assert.match(logs[2] ?? '', /demorou demais/);
  assert.ok(logs.every((l) => !l.includes(SENHA)));
});

test('modo desligada não consulta; modo simulada não sai para a internet', async () => {
  const s = servico(`${hash.slice(5)}:1`);
  assert.equal(await senhaJaVazou(SENHA, { modo: 'desligada', buscar: s.buscar }), false);
  assert.equal(await senhaJaVazou(SENHA, { modo: 'simulada', buscar: s.buscar }), false);
  assert.equal(await senhaJaVazou(SENHA_VAZADA_DE_TESTE, { modo: 'simulada', buscar: s.buscar }), true);
  assert.equal(s.pedidos.length, 0);
});
