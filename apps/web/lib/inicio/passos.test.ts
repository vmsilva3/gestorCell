import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ehDispensavel, fazerAgora, passosPrimeiroAcesso, resumoPassos } from './passos.ts';

test('loja nova: só a conta está feita', () => {
  const p = passosPrimeiroAcesso({ temCnpj: false, aparelhos: 0, usuariosAtivos: 1, maquininhas: 0, clientes: 0, vendas: 0, dispensados: [] });
  assert.deepEqual(p.map((x) => [x.chave, x.feito]), [['conta', true], ['dados_loja', false], ['aparelhos', false], ['maquininha', false], ['clientes', false], ['equipe', false], ['venda', false]]);
  assert.deepEqual(resumoPassos(p), { feitos: 1, total: 7, completo: false });
});

test('cada passo marca feito pela situação real', () => {
  const p = passosPrimeiroAcesso({ temCnpj: true, aparelhos: 3, usuariosAtivos: 2, maquininhas: 1, clientes: 5, vendas: 1, dispensados: [] });
  assert.ok(resumoPassos(p).completo);
});

test('link do passo só aparece quando a tela existe', () => {
  assert.ok(passosPrimeiroAcesso({ temCnpj: false, aparelhos: 0, usuariosAtivos: 1, maquininhas: 0, clientes: 0, vendas: 0, dispensados: [] }, {}).every((x) => x.href === null));
  assert.equal(passosPrimeiroAcesso({ temCnpj: false, aparelhos: 0, usuariosAtivos: 1, maquininhas: 0, clientes: 0, vendas: 0, dispensados: [] }).find((x) => x.chave === 'aparelhos')?.href, '/estoque/entrada?tipo=ajuste');
  const p = passosPrimeiroAcesso({ temCnpj: false, aparelhos: 0, usuariosAtivos: 1, maquininhas: 0, clientes: 0, vendas: 0, dispensados: [] }, { aparelhos: '/estoque/entrada' });
  assert.equal(p.find((x) => x.chave === 'aparelhos')?.href, '/estoque/entrada');
});

test('passo dispensado conta como resolvido, menos os obrigatórios; feito de verdade vale mais', () => {
  const loja = { temCnpj: false, aparelhos: 2, usuariosAtivos: 1, maquininhas: 0, clientes: 0, vendas: 1 };
  const dispensados = ['dados_loja', 'maquininha', 'clientes', 'equipe'];
  const p = passosPrimeiroAcesso({ ...loja, dispensados });
  assert.ok(resumoPassos(p).completo);
  assert.equal(p.find((x) => x.chave === 'equipe')!.dispensado, true);
  // contratou alguém: deixa de ser "não uso" e fica feito
  const depois = passosPrimeiroAcesso({ ...loja, usuariosAtivos: 2, dispensados }).find((x) => x.chave === 'equipe')!;
  assert.deepEqual([depois.feito, depois.dispensado], [true, false]);
  // conta e primeira venda não se dispensam
  assert.ok(!resumoPassos(passosPrimeiroAcesso({ ...loja, vendas: 0, dispensados: [...dispensados, 'venda', 'conta'] })).completo);
  assert.deepEqual(['equipe', 'venda', 'conta', 'toString', null].map(ehDispensavel), [true, false, false, false, false]);
});

test('"Fazer agora" em todo passo pendente que a pessoa pode abrir, não só no próximo', () => {
  // loja real: maquininha e equipe faltando ao mesmo tempo, fora de ordem
  const p = passosPrimeiroAcesso({ temCnpj: true, aparelhos: 3, usuariosAtivos: 1, maquininhas: 0, clientes: 5, vendas: 1, dispensados: [] });
  const dono = ['config.loja', 'config.usuarios', 'estoque.entrada', 'clientes.editar', 'venda.criar'];
  assert.deepEqual(p.filter((x) => fazerAgora(x, dono)).map((x) => [x.chave, x.href]), [['maquininha', '/configuracoes/maquininhas'], ['equipe', '/configuracoes/equipe']]);
  // sem permissão de gerenciar a equipe, o passo da equipe fica sem botão
  assert.deepEqual(p.filter((x) => fazerAgora(x, ['config.loja'])).map((x) => x.chave), ['maquininha']);
  // dispensado ("Trabalho sozinho") ou sem tela pronta: sem botão
  const equipe = passosPrimeiroAcesso({ temCnpj: true, aparelhos: 3, usuariosAtivos: 1, maquininhas: 0, clientes: 5, vendas: 1, dispensados: ['equipe'] }).find((x) => x.chave === 'equipe')!;
  assert.equal(fazerAgora(equipe, dono), false);
  assert.equal(fazerAgora({ ...p.find((x) => x.chave === 'equipe')!, href: null }, dono), false);
});
