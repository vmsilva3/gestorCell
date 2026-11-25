import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  lerDadosGuardados, limparTexto, mensagemErroCadastro, origemDoApp, temErros, validarConta, validarLoja,
} from './regras.ts';

const ok = { loja: 'Mais iPhones', nome: 'Vitor', email: 'Vitor@Exemplo.com.br ', senha: 'segredo123' };

test('conta válida: limpa espaços e põe o e-mail em minúsculas', () => {
  const { dados, erros } = validarConta({ ...ok, loja: '  Mais   iPhones ' });
  assert.deepEqual(erros, {});
  assert.equal(dados.loja, 'Mais iPhones');
  assert.equal(dados.email, 'vitor@exemplo.com.br');
  assert.equal(dados.senha, 'segredo123');
});

test('campos vazios: uma mensagem por campo', () => {
  const { erros } = validarConta({ loja: '', nome: ' ', email: '', senha: '' });
  assert.deepEqual(Object.keys(erros).sort(), ['email', 'loja', 'nome', 'senha']);
  assert.ok(temErros(erros));
});

test('e-mail e senha inválidos', () => {
  assert.match(validarConta({ ...ok, email: 'vitor@' }).erros.email ?? '', /Confira o e-mail/);
  assert.match(validarConta({ ...ok, senha: '1234567' }).erros.senha ?? '', /pelo menos 8/);
  assert.match(validarConta({ ...ok, senha: ' segredo123' }).erros.senha ?? '', /espaço/);
  assert.match(validarConta({ ...ok, senha: 'a'.repeat(73) }).erros.senha ?? '', /72/);
});

test('limites de tamanho iguais aos do banco', () => {
  assert.deepEqual(validarLoja({ loja: 'a'.repeat(120), nome: 'b'.repeat(120) }).erros, {});
  assert.ok(validarLoja({ loja: 'a'.repeat(121), nome: 'x' }).erros.loja);
  assert.ok(validarLoja({ loja: 'x', nome: 'b'.repeat(121) }).erros.nome);
});

test('valores que não são texto viram vazio', () => {
  assert.equal(limparTexto(undefined), '');
  assert.equal(limparTexto(42), '');
  assert.ok(validarConta({ loja: null, nome: {}, email: 1, senha: undefined }).erros.senha);
});

test('erros do Supabase Auth apontam o campo certo', () => {
  assert.equal(mensagemErroCadastro('user_already_exists').campo, 'email');
  assert.equal(mensagemErroCadastro('weak_password').campo, 'senha');
  assert.match(mensagemErroCadastro(undefined).mensagem, /Tente de novo/);
});

test('dados guardados no login são lidos com cuidado', () => {
  assert.deepEqual(lerDadosGuardados({ loja: ' Loja  X ', nome: 'Ana' }), { loja: 'Loja X', nome: 'Ana' });
  assert.deepEqual(lerDadosGuardados(null), { loja: '', nome: '' });
  assert.deepEqual(lerDadosGuardados({ loja: 5 }), { loja: '', nome: '' });
  assert.equal(lerDadosGuardados({ loja: 'a'.repeat(300) }).loja.length, 120);
});

test('origemDoApp: APP_URL manda; produção sem APP_URL é erro', () => {
  assert.equal(origemDoApp({ APP_URL: 'https://app.exemplo.com.br/', NODE_ENV: 'production' }, 'golpe.com', 'https'),
    'https://app.exemplo.com.br');
  assert.throws(() => origemDoApp({ NODE_ENV: 'production' }, 'golpe.com', 'https'), /APP_URL/);
});

test('origemDoApp: em desenvolvimento usa a requisição, com cuidado', () => {
  assert.equal(origemDoApp({ NODE_ENV: 'development' }, 'localhost:3123', null), 'http://localhost:3123');
  assert.equal(origemDoApp({}, 'evil.com/x?', 'https'), 'https://localhost:3000');
  assert.equal(origemDoApp({}, null, 'ftp'), 'http://localhost:3000');
});
