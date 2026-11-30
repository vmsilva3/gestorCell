import { test } from 'node:test';
import assert from 'node:assert/strict';
import { passosPrimeiroAcesso, resumoPassos } from './passos.ts';

test('loja nova: só a conta está feita', () => {
  const p = passosPrimeiroAcesso({ temCnpj: false, aparelhos: 0, usuariosAtivos: 1, maquininhas: 0, clientes: 0, vendas: 0 });
  assert.deepEqual(p.map((x) => [x.chave, x.feito]), [['conta', true], ['dados_loja', false], ['aparelhos', false], ['maquininha', false], ['clientes', false], ['equipe', false], ['venda', false]]);
  assert.deepEqual(resumoPassos(p), { feitos: 1, total: 7, completo: false });
});

test('cada passo marca feito pela situação real', () => {
  const p = passosPrimeiroAcesso({ temCnpj: true, aparelhos: 3, usuariosAtivos: 2, maquininhas: 1, clientes: 5, vendas: 1 });
  assert.ok(resumoPassos(p).completo);
});

test('link do passo só aparece quando a tela existe', () => {
  assert.ok(passosPrimeiroAcesso({ temCnpj: false, aparelhos: 0, usuariosAtivos: 1, maquininhas: 0, clientes: 0, vendas: 0 }, {}).every((x) => x.href === null));
  assert.equal(passosPrimeiroAcesso({ temCnpj: false, aparelhos: 0, usuariosAtivos: 1, maquininhas: 0, clientes: 0, vendas: 0 }).find((x) => x.chave === 'aparelhos')?.href, '/estoque/entrada');
  const p = passosPrimeiroAcesso({ temCnpj: false, aparelhos: 0, usuariosAtivos: 1, maquininhas: 0, clientes: 0, vendas: 0 }, { aparelhos: '/estoque/entrada' });
  assert.equal(p.find((x) => x.chave === 'aparelhos')?.href, '/estoque/entrada');
});
