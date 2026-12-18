import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PERFIS_PADRAO, TODAS_PERMISSOES, ehPermissao, perfisParaCadastro, pode, podeVerValoresDoCliente } from './permissoes.ts';

test('perfisParaCadastro lista os perfis padrão com chave, dono primeiro', () => {
  const lista = perfisParaCadastro();
  assert.deepEqual(lista.map((p) => p.chave), ['dono', 'gerente', 'vendedor', 'tecnico']);
  assert.equal(lista[0]?.nome, 'Dono');
  assert.deepEqual(lista[0]?.permissoes, TODAS_PERMISSOES);
  for (const p of lista) {
    assert.deepEqual(p.permissoes, [...PERFIS_PADRAO[p.chave].permissoes]);
    assert.ok(p.permissoes.every(ehPermissao));
  }
});

test('perfisParaCadastro devolve cópias: mexer na lista não muda o padrão', () => {
  const lista = perfisParaCadastro();
  lista[0]?.permissoes.pop();
  assert.equal(perfisParaCadastro()[0]?.permissoes.length, TODAS_PERMISSOES.length);
});

test('gerente não gerencia assinatura, não exclui definitivamente, não cancela OS nem exporta os dados', () => {
  const gerente = PERFIS_PADRAO.gerente.permissoes;
  assert.ok(!pode(gerente, 'config.assinatura'));
  assert.ok(!pode(gerente, 'dados.excluir_definitivo'));
  assert.ok(!pode(gerente, 'os.cancelar')); // cancelar OS: só o Dono, por padrão
  assert.ok(!pode(gerente, 'dados.exportar')); // exportar todos os dados (B4): só o Dono, como no protótipo
  assert.ok(pode(PERFIS_PADRAO.dono.permissoes, 'os.cancelar'));
  assert.ok(!pode(gerente, 'estoque.estornar_baixa')); // estornar baixa: só o Dono, por padrão
  assert.ok(pode(PERFIS_PADRAO.dono.permissoes, 'estoque.estornar_baixa'));
  assert.ok(pode(gerente, 'estoque.entrada'));
});

test('valores do cliente (gasto e crediário): só com financeiro ou faturamento', () => {
  assert.ok(podeVerValoresDoCliente(PERFIS_PADRAO.dono.permissoes));
  assert.ok(podeVerValoresDoCliente(PERFIS_PADRAO.gerente.permissoes));
  assert.ok(!podeVerValoresDoCliente(PERFIS_PADRAO.vendedor.permissoes));
  assert.ok(!podeVerValoresDoCliente(PERFIS_PADRAO.tecnico.permissoes));
  assert.ok(podeVerValoresDoCliente(['clientes.ver', 'financeiro.ver']));
  assert.ok(podeVerValoresDoCliente(['clientes.ver', 'dados.faturamento']));
});
