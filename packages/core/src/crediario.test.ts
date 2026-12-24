import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encargosAtraso, limiteDisponivel, mensagemCobranca, parcelasCrediario, rotuloParcela, usoDoLimite } from './crediario.ts';
import { formatarReais } from './dinheiro.ts';
import { ErroDominio } from './erros.ts';

test('parcelas do crediário: iguais, sobra na primeira, todo mês', () => {
  const p = parcelasCrediario(10000, 3, '2027-01-31');
  assert.deepEqual(p.map((x) => x.valor), [3334, 3333, 3333]);
  assert.deepEqual(p.map((x) => x.vencimento), ['2027-01-31', '2027-02-28', '2027-03-31']);
  assert.deepEqual(parcelasCrediario(10001, 3, '2027-01-10').map((x) => x.valor), [3335, 3333, 3333]);
  assert.throws(() => parcelasCrediario(100, 25, '2027-01-10'), ErroDominio);
  assert.throws(() => parcelasCrediario(2, 3, '2027-01-10'), ErroDominio);
});

test('encargos: multa uma vez e juros por dia de atraso', () => {
  assert.deepEqual(encargosAtraso({ falta: 10000, vencimento: '2026-11-29', hoje: '2026-11-29', multaBps: 200, jurosMesBps: 100 }), { diasAtraso: 0, multa: 0, juros: 0, total: 0 });
  // 15 dias: multa 2% = 200; juros 1% ao mês = 100 × 15/30 = 50
  assert.deepEqual(encargosAtraso({ falta: 10000, vencimento: '2026-11-14', hoje: '2026-11-29', multaBps: 200, jurosMesBps: 100 }), { diasAtraso: 15, multa: 200, juros: 50, total: 250 });
  assert.equal(encargosAtraso({ falta: 10000, vencimento: '2026-12-10', hoje: '2026-11-29', multaBps: 200, jurosMesBps: 100 }).total, 0);
});

test('limite disponível e mensagem de cobrança', () => {
  assert.equal(limiteDisponivel(100000, 30000), 70000);
  assert.equal(limiteDisponivel(10000, 30000), 0);
  assert.equal(limiteDisponivel(null, 0), 0);
  const m = mensagemCobranca({ cliente: 'Maria Souza', loja: 'Loja X', parcelas: [{ vencimento: '10/12/2026', valor: 5000 }], formatar: formatarReais });
  assert.match(m, /^Olá, Maria! Aqui é da Loja X/);
  assert.match(m, /10\/12\/2026: R\$ 50,00/);
});

test('uso do limite pela venda: sobra, falta, dívida e sem limite', () => {
  assert.deepEqual(usoDoLimite({ limite: 100000, devendo: 0, uso: 90000 }), { disponivel: 100000, sobra: 10000, falta: 0, cobre: true });
  // no centavo exato ainda cobre; um centavo a mais, não
  assert.equal(usoDoLimite({ limite: 100000, devendo: 10000, uso: 90000 }).cobre, true);
  assert.deepEqual(usoDoLimite({ limite: 100000, devendo: 10001, uso: 90000 }), { disponivel: 89999, sobra: 0, falta: 1, cobre: false });
  // já deve mais que o limite: a falta conta a dívida inteira
  assert.deepEqual(usoDoLimite({ limite: 50000, devendo: 70000, uso: 10000 }), { disponivel: 0, sobra: 0, falta: 30000, cobre: false });
  // sem limite não vende no crediário; limite zero também não cobre
  assert.deepEqual(usoDoLimite({ limite: null, devendo: 0, uso: 90000 }), { disponivel: 0, sobra: 0, falta: 90000, cobre: false });
  assert.equal(usoDoLimite({ limite: 0, devendo: 0, uso: 1 }).cobre, false);
});

test('rótulo da parcela: numerada, importada só com o número e sem número', () => {
  assert.deepEqual(rotuloParcela({ descricao: 'Venda VD 000012 · Maria', parcela: 2, parcelas: 3 }), { titulo: 'Parcela 2/3', detalhe: 'Venda VD 000012' });
  assert.deepEqual(rotuloParcela({ descricao: 'iPhone 15 Pro (Lacrado) · parcela 8', parcela: null, parcelas: null }), { titulo: 'Parcela 8', detalhe: 'iPhone 15 Pro (Lacrado)' });
  assert.deepEqual(rotuloParcela({ descricao: 'Crediário do sistema anterior', parcela: null, parcelas: null }), { titulo: 'Parcela', detalhe: 'Crediário do sistema anterior' });
});
