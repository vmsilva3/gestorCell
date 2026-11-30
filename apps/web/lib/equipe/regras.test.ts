import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lerComissoes, mensagemErroConvite, motivoParaNaoGerenciar, podeAtribuirPerfil, situacaoMembro, validarConvite } from './regras.ts';

const P = '0b7f5c1e-9a1d-4c2b-8f3e-1a2b3c4d5e6f';

test('convite: limpa nome e e-mail, exige perfil', () => {
  assert.deepEqual(validarConvite({ nome: '  Ana  Lima ', email: ' Ana@Loja.com.BR ', perfilId: P }),
    { dados: { nome: 'Ana Lima', email: 'ana@loja.com.br', perfilId: P }, erros: {} });
  const r = validarConvite({ nome: '', email: 'ana@', perfilId: 'x' });
  assert.deepEqual(Object.keys(r.erros).sort(), ['email', 'nome', 'perfilId']);
});

test('não dá perfil com permissão que não tem', () => {
  assert.ok(podeAtribuirPerfil(['a', 'b', 'c'], ['a', 'b']));
  assert.ok(podeAtribuirPerfil(['a'], []));
  assert.ok(!podeAtribuirPerfil(['a', 'b'], ['a', 'config.assinatura']));
});

test('não altera o próprio acesso nem quem tem mais permissão', () => {
  const eu = { usuarioId: 'u1', permissoes: ['config.usuarios', 'estoque.ver'] };
  assert.match(motivoParaNaoGerenciar(eu, { usuarioId: 'u1', permissoesDoPerfil: [] }) ?? '', /próprio acesso/);
  assert.match(motivoParaNaoGerenciar(eu, { usuarioId: 'u2', permissoesDoPerfil: ['config.assinatura'] }) ?? '', /permissões que você não tem/);
  assert.equal(motivoParaNaoGerenciar(eu, { usuarioId: 'u2', permissoesDoPerfil: ['estoque.ver'] }), null);
});

test('situação do membro', () => {
  assert.equal(situacaoMembro(false, { confirmadoEm: '2026-11-26' }), 'desativado');
  assert.equal(situacaoMembro(true, { confirmadoEm: null }), 'convite_pendente');
  assert.equal(situacaoMembro(true, undefined), 'convite_pendente');
  assert.equal(situacaoMembro(true, { confirmadoEm: '2026-11-26' }), 'ativo');
});

test('erros do convite em português', () => {
  assert.match(mensagemErroConvite('email_exists'), /já tem conta/);
  assert.match(mensagemErroConvite('over_email_send_rate_limit'), /Espere/);
  assert.match(mensagemErroConvite(undefined), /Tente de novo/);
});

test('comissão: percentual digitado vira pontos-base; vazio é zero; texto estranho dá erro', () => {
  assert.deepEqual(lerComissoes('5', '30,5'), { vendaBps: 500, servicoBps: 3050 });
  assert.deepEqual(lerComissoes('', undefined), { vendaBps: 0, servicoBps: 0 });
  const r = lerComissoes('cinco', '');
  assert.ok('erro' in r && r.erro.includes('comissão sobre vendas'));
});
