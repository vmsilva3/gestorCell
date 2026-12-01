import { test } from 'node:test';
import assert from 'node:assert/strict';
import { linhasPendencias, vePendencias } from './pendencias.ts';
import type { Pendencias } from './dados.ts';

const nada: Pendencias = { contas: { linhas: [], total: 0 }, cobrancas: { linhas: [], total: 0 }, osProntas: { linhas: [], total: 0 }, parados: null, produtos: { linhas: [], total: 0 } };
const tudo = ['financeiro.ver', 'financeiro.editar', 'os.ver', 'estoque.ver', 'estoque.editar', 'dados.custo_lucro'];

test('sem pendência não há linha; o bloco depende da permissão', () => {
  assert.deepEqual(linhasPendencias(nada, tudo, 'Loja'), []);
  assert.equal(vePendencias(['inicio.ver', 'venda.criar']), false);
  assert.equal(vePendencias(['os.ver']), true);
});

test('cada tipo vira a linha do protótipo com o link para resolver', () => {
  const l = linhasPendencias({
    contas: { total: 5, linhas: [
      { id: 'a', pessoa: 'ABE', descricao: 'Entrada EN 000057 · 2 aparelho(s)', falta: 920000, dias: 0 },
      { id: 'b', pessoa: null, descricao: 'Aluguel', falta: 150050, dias: 1 },
    ] },
    cobrancas: { total: 2, linhas: [
      { clienteId: 'c', nome: 'Lucas Martins', whatsapp: '21900000105', falta: 48000, dias: 5, parcelas: [{ vencimento: '15/11/2026', valor: 48000, parcela: 2, parcelas: 5 }] },
      { clienteId: 'd', nome: 'Ana', whatsapp: null, falta: 2000, dias: 40, parcelas: [{ vencimento: '1', valor: 1000, parcela: null, parcelas: null }, { vencimento: '2', valor: 1000, parcela: null, parcelas: null }] },
    ] },
    osProntas: { total: 1, linhas: [{ id: 'o', numero: 1031, aparelho: 'iPhone 11', cliente: 'Diego Lima', desde: '18/11' }] },
    parados: { qtd: 4, custo: 857000, maisAntigo: 'iPhone 13', dias: 52 },
    produtos: { total: 4, linhas: [{ id: 'p', nome: 'Bateria iPhone 14', saldo: 1, minimo: 2, osNoMes: 3 }] },
  }, tudo, 'Loja');
  assert.deepEqual(l.map((x) => [x.titulo, x.detalhe, x.acao.texto]), [
    ['Pagar ABE · R$ 9.200', 'Vence hoje · Entrada EN 000057 · 2 aparelho(s)', 'Pagar'],
    ['Pagar Aluguel · R$ 1.500,50', 'Venceu há 1 dia', 'Pagar'],
    ['Mais 3 contas para pagar', 'Veja a lista completa', 'Ver todas'],
    ['Cobrar Lucas Martins · R$ 480', 'Parcela 2 de 5 do crediário, 5 dias atrasada', 'Cobrar no WhatsApp'],
    ['Cobrar Ana · R$ 20', '2 parcelas do crediário, a mais antiga 40 dias atrasada', 'Ver crediário'],
    ['OS #1031 pronta · iPhone 11 de Diego', 'Aguardando retirada desde 18/11', 'Avisar cliente'],
    ['4 aparelhos parados há mais de 30 dias', 'R$ 8.570 em custo; o mais antigo é um iPhone 13 (52 dias)', 'Revisar preços'],
    ['Bateria iPhone 14 abaixo do mínimo', '1 em estoque, mínimo 2 · 3 OS usaram este mês', 'Ver estoque'],
    ['Mais 3 itens abaixo do mínimo', 'Veja a lista completa', 'Ver todas'],
  ]);
  const zap = l[3]!.acao;
  assert.ok(zap.tipo === 'externo' && zap.href.startsWith('https://wa.me/5521900000105?text='));
});

test('quem não vê custo não vê o custo dos parados; quem só vê, não "Paga" nem "Revisa"', () => {
  const l = linhasPendencias({
    ...nada, contas: { total: 1, linhas: [{ id: 'a', pessoa: null, descricao: 'Luz', falta: 100, dias: 2 }] },
    parados: { qtd: 1, custo: null, maisAntigo: 'iPhone 13', dias: 31 },
  }, ['financeiro.ver', 'estoque.ver'], 'Loja');
  assert.deepEqual(l.map((x) => [x.detalhe, x.acao.texto]), [['Venceu há 2 dias', 'Ver conta'], ['É um iPhone 13 (31 dias)', 'Ver aparelhos']]);
});
