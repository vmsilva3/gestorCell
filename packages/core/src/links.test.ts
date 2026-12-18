import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ehTipoLinkCliente, PRAZO_LINK_ORCAMENTO_DIAS, PRAZO_LINK_OS_DIAS, PRAZO_LINK_RECIBO_DIAS } from './links.ts';

test('prazo dos links: o banco usa os mesmos números do código', () => {
  const sql = readFileSync(new URL('../../db/migrations/0066_prazo_links_cliente.sql', import.meta.url), 'utf8');
  const prazo = (funcao: string) => {
    const m = new RegExp(`FUNCTION ${funcao}\\([\\s\\S]*?interval '(\\d+) days'`).exec(sql);
    assert.ok(m, `prazo de ${funcao} não encontrado`);
    return Number(m[1]);
  };
  assert.equal(prazo('link_recibo_aberto'), PRAZO_LINK_RECIBO_DIAS);
  assert.equal(prazo('link_os_aberto'), PRAZO_LINK_OS_DIAS);
  assert.equal(prazo('link_orcamento_aberto'), PRAZO_LINK_ORCAMENTO_DIAS);
  assert.equal(PRAZO_LINK_RECIBO_DIAS, 365); // 1 ano, decisão do dono
});

test('tipo de link do cliente', () => {
  assert.ok(ehTipoLinkCliente('recibo') && ehTipoLinkCliente('os') && ehTipoLinkCliente('orcamento'));
  assert.ok(!ehTipoLinkCliente('venda'));
});
