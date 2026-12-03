import { test } from 'node:test';
import assert from 'node:assert/strict';
import { motivoParaNaoEditarPerfil, permissoesAcimaDe, validarPerfil } from './regras.ts';

test('perfil: nome limpo, permissões conhecidas na ordem da lista, pelo menos uma', () => {
  const r = validarPerfil({ nome: '  Caixa   da tarde ', permissoes: ['venda.criar', 'inicio.ver', 'venda.criar'] });
  assert.deepEqual(r, { dados: { nome: 'Caixa da tarde', permissoes: ['inicio.ver', 'venda.criar'] }, erros: {} });
  assert.ok(validarPerfil({ nome: '', permissoes: ['inicio.ver'] }).erros.nome);
  assert.ok(validarPerfil({ nome: 'a'.repeat(61), permissoes: ['inicio.ver'] }).erros.nome);
  assert.ok(validarPerfil({ nome: 'X', permissoes: [] }).erros.permissoes);
  assert.match(validarPerfil({ nome: 'X', permissoes: ['tudo.liberado'] }).erros.permissoes ?? '', /desconhecida/);
});

test('editar perfil: nem o próprio, nem um com permissão que eu não tenho', () => {
  const eu = { perfilId: 'p-gerente', permissoes: ['inicio.ver', 'venda.criar', 'config.usuarios'] };
  assert.match(motivoParaNaoEditarPerfil(eu, { id: 'p-gerente', permissoes: ['inicio.ver'] }) ?? '', /seu perfil/);
  assert.match(motivoParaNaoEditarPerfil(eu, { id: 'p-dono', permissoes: ['inicio.ver', 'config.assinatura'] }) ?? '', /não tem/);
  assert.equal(motivoParaNaoEditarPerfil(eu, { id: 'p-vend', permissoes: ['inicio.ver', 'venda.criar'] }), null);
  assert.deepEqual(permissoesAcimaDe(eu.permissoes, ['inicio.ver', 'dados.exportar']), ['dados.exportar']);
});
