import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ehDispensavel, fazerAgora, passosPrimeiroAcesso, resumoPassos, subtituloBoasVindas } from './passos.ts';

test('loja nova: nenhum passo feito, na ordem do protótipo (com clientes antes da equipe)', () => {
  const p = passosPrimeiroAcesso({ temCnpj: false, aparelhos: 0, usuariosAtivos: 1, maquininhas: 0, clientes: 0, vendas: 0, dispensados: [] });
  assert.deepEqual(p.map((x) => [x.chave, x.feito]), [['dados_loja', false], ['maquininha', false], ['aparelhos', false], ['clientes', false], ['equipe', false], ['venda', false]]);
  assert.deepEqual(p.slice(0, 2).map((x) => x.titulo), ['Dados da loja', 'Formas de pagamento']);
  assert.deepEqual(resumoPassos(p), { feitos: 0, total: 6, completo: false });
});

test('primeira venda: de teste enquanto há exemplos', () => {
  const base = { temCnpj: false, aparelhos: 0, usuariosAtivos: 1, maquininhas: 0, clientes: 0, vendas: 0, dispensados: [] };
  assert.match(passosPrimeiroAcesso({ ...base, exemplos: 13 }).at(-1)!.descricao, /venda de teste com os dados de exemplo/);
  assert.doesNotMatch(passosPrimeiroAcesso({ ...base, exemplos: 0 }).at(-1)!.descricao, /exemplo/);
});

test('frase de boas-vindas: exemplos só quando a loja tem, passo no singular', () => {
  assert.equal(subtituloBoasVindas(4, true), 'Sua loja já vem com dados de exemplo para você ver o sistema funcionando. Faltam 4 passos para começar de verdade.');
  assert.equal(subtituloBoasVindas(1, false), 'Falta 1 passo para começar de verdade.');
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
  // primeira venda não se dispensa
  assert.ok(!resumoPassos(passosPrimeiroAcesso({ ...loja, vendas: 0, dispensados: [...dispensados, 'venda'] })).completo);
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
