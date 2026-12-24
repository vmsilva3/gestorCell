import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lerBaixa, ocorrencias, situacaoLancamento, somarMeses, vencimentosDoFiltro, camposEditaveis, lerAjuste, podeCancelarLancamento } from './financeiro.ts';
import { ErroDominio } from './erros.ts';

test('somar meses: mesmo dia, ou o último dia do mês curto', () => {
  assert.equal(somarMeses('2026-01-31', 1), '2026-02-28');
  assert.equal(somarMeses('2028-01-31', 1), '2028-02-29');
  assert.equal(somarMeses('2026-01-31', 2), '2026-03-31');
  assert.equal(somarMeses('2026-11-15', 3), '2027-02-15');
});

test('parcelado divide o valor (centavos na primeira), mensal repete', () => {
  const p = ocorrencias(10000, '2026-12-10', { tipo: 'parcelas', vezes: 3 });
  assert.deepEqual(p.map((x) => x.valor), [3334, 3333, 3333]);
  assert.deepEqual(p.map((x) => x.vencimento), ['2026-12-10', '2027-01-10', '2027-02-10']);
  assert.equal(p.reduce((a, x) => a + x.valor, 0), 10000);
  const m = ocorrencias(150000, '2026-12-05', { tipo: 'mensal', vezes: 12 });
  assert.equal(m.length, 12);
  assert.ok(m.every((x) => x.valor === 150000));
  assert.equal(m[11]!.vencimento, '2027-11-05');
  assert.equal(ocorrencias(500, '2026-12-01', { tipo: 'unica' }).length, 1);
  assert.throws(() => ocorrencias(500, '2026-12-01', { tipo: 'parcelas', vezes: 1 }), ErroDominio);
  assert.throws(() => ocorrencias(2, '2026-12-01', { tipo: 'parcelas', vezes: 3 }), ErroDominio);
  assert.throws(() => ocorrencias(0, '2026-12-01', { tipo: 'unica' }), ErroDominio);
});

test('situação da conta pela data de hoje', () => {
  const hoje = '2026-11-29';
  assert.equal(situacaoLancamento({ vencimento: '2026-11-28', pagoEm: null, canceladoEm: null }, hoje), 'vencido');
  assert.equal(situacaoLancamento({ vencimento: '2026-11-29', pagoEm: null, canceladoEm: null }, hoje), 'vence_hoje');
  assert.equal(situacaoLancamento({ vencimento: '2026-12-01', pagoEm: null, canceladoEm: null }, hoje), 'a_vencer');
  assert.equal(situacaoLancamento({ vencimento: '2026-11-01', pagoEm: '2026-11-02', canceladoEm: null }, hoje), 'pago');
  assert.equal(situacaoLancamento({ vencimento: '2026-11-01', pagoEm: null, canceladoEm: 'x' }, hoje), 'cancelado');
});

test('baixa: vazio é o que falta; não passa do que falta', () => {
  assert.equal(lerBaixa('', 5000), 5000);
  assert.equal(lerBaixa('20', 5000), 2000);
  assert.throws(() => lerBaixa('60', 5000), (e: unknown) => e instanceof ErroDominio && e.codigo === 'BAIXA_MAIOR');
  assert.throws(() => lerBaixa('0', 5000), ErroDominio);
});

test('o que dá para editar em cada conta', () => {
  const base = { crediario: false, pagoEm: null, canceladoEm: null };
  const tudo = ['categoria', 'descricao', 'natureza', 'observacao', 'pessoa_id', 'valor', 'vencimento'];
  assert.deepEqual(camposEditaveis({ ...base, origem: 'manual' }).sort(), tudo);
  // crediário importado errado também se corrige
  assert.deepEqual(camposEditaveis({ ...base, origem: 'migracao', crediario: true }).sort(), tudo);
  assert.deepEqual(camposEditaveis({ ...base, origem: 'manual', pagoEm: '2026-12-01' }).sort(), ['categoria', 'descricao', 'natureza', 'observacao', 'pessoa_id']);
  for (const origem of ['entrada', 'venda', 'os'] as const) {
    assert.deepEqual(camposEditaveis({ ...base, origem }).sort(), ['categoria', 'observacao', 'vencimento']);
    assert.deepEqual(camposEditaveis({ ...base, origem, pagoEm: '2026-12-01' }), ['categoria', 'observacao']);
  }
  assert.deepEqual(camposEditaveis({ ...base, origem: 'venda', crediario: true }), []);
  assert.deepEqual(camposEditaveis({ ...base, origem: 'manual', canceladoEm: '2026-12-01' }), []);
});

test('cancela só conta digitada na loja e sem baixa', () => {
  const base = { valorPago: 0, canceladoEm: null };
  assert.equal(podeCancelarLancamento({ ...base, origem: 'manual' }), true);
  assert.equal(podeCancelarLancamento({ ...base, origem: 'migracao' }), true);
  assert.equal(podeCancelarLancamento({ ...base, origem: 'entrada' }), false);
  assert.equal(podeCancelarLancamento({ ...base, origem: 'manual', valorPago: 1 }), false);
  assert.equal(podeCancelarLancamento({ ...base, origem: 'manual', canceladoEm: '2026-12-01' }), false);
});

test('ajuste de saldo: entrada soma, saída subtrai, valor e sentido obrigatórios', () => {
  assert.equal(lerAjuste('entrada', '6.264,13'), 626413);
  assert.equal(lerAjuste('saida', '10'), -1000);
  assert.throws(() => lerAjuste('entrada', ''), /Informe o valor/);
  assert.throws(() => lerAjuste('entrada', '0'), /maior que zero/);
  assert.throws(() => lerAjuste('', '10'), /aumenta ou diminui/);
});

test('vencimento deve existir no calendário antes de gerar parcelas', () => {
  for (const data of ['2026-02-29', '2026-04-31', '2026-13-01', '0000-01-01']) {
    assert.throws(() => ocorrencias(100, data, { tipo: 'parcelas', vezes: 2 }), /vencimento/);
  }
  assert.equal(ocorrencias(100, '2028-02-29', { tipo: 'unica' })[0]?.vencimento, '2028-02-29');
});

test('filtro de contas: vencidas + 30 dias, vencidas, mês inteiro e sem limite', () => {
  assert.deepEqual(vencimentosDoFiltro('proximos', '2026-12-23'), { de: null, ate: '2027-01-22' });
  assert.deepEqual(vencimentosDoFiltro('vencidas', '2027-01-01'), { de: null, ate: '2026-12-31' });
  assert.deepEqual(vencimentosDoFiltro('mes', '2026-12-23'), { de: '2026-12-01', ate: '2026-12-31' });
  assert.deepEqual(vencimentosDoFiltro('mes', '2028-02-10'), { de: '2028-02-01', ate: '2028-02-29' });
  assert.deepEqual(vencimentosDoFiltro('todas', '2026-12-23'), { de: null, ate: null });
  assert.deepEqual(vencimentosDoFiltro('pagas', '2026-12-23'), { de: null, ate: null });
});
