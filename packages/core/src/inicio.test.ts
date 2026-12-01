import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alturasDoGrafico, dataPorExtenso, formatarReaisCurto, horaNoFuso, mensagemOsPronta, mesAteAgora, resumoDoMes, saudacao } from './inicio.ts';

test('saudação e data por extenso', () => {
  assert.deepEqual([0, 4, 5, 11, 12, 17, 18, 23].map(saudacao), ['Boa noite', 'Boa noite', 'Bom dia', 'Bom dia', 'Boa tarde', 'Boa tarde', 'Boa noite', 'Boa noite']);
  assert.equal(dataPorExtenso('2026-11-20'), 'Sexta, 20 de novembro');
  assert.equal(dataPorExtenso('2026-03-01'), 'Domingo, 1 de março');
  assert.equal(horaNoFuso(new Date('2026-11-20T03:30:00Z')), 0);
  assert.equal(horaNoFuso(new Date('2026-11-20T15:00:00Z')), 12);
});

test('mês até agora compara com os mesmos dias do mês anterior', () => {
  assert.deepEqual(mesAteAgora('2026-11-20'), { atual: { de: '2026-11-01', ate: '2026-11-20' }, anterior: { de: '2026-10-01', ate: '2026-10-20' } });
  assert.deepEqual(mesAteAgora('2026-03-31').anterior, { de: '2026-02-01', ate: '2026-02-28' });
  assert.deepEqual(mesAteAgora('2027-01-05').anterior, { de: '2026-12-01', ate: '2026-12-05' });
});

test('resumo do mês: total, margem, variação e um valor por dia', () => {
  const linhas = [
    { data: '2026-10-02', qtd: 1, total: 100000, lucro: 20000 },
    { data: '2026-10-30', qtd: 1, total: 900000, lucro: 1 }, // depois do dia 3: fora da comparação
    { data: '2026-11-01', qtd: 1, total: 50000, lucro: 5000 },
    { data: '2026-11-03', qtd: 2, total: 62000, lucro: 6200 },
  ];
  assert.deepEqual(resumoDoMes(linhas, '2026-11-03'), { total: 112000, margemBps: 1000, variacao: 12, dias: [50000, 0, 62000] });
  assert.deepEqual(resumoDoMes([], '2026-11-02'), { total: 0, margemBps: null, variacao: null, dias: [0, 0] });
  assert.equal(resumoDoMes([linhas[0]!], '2026-11-03').variacao, -100);
  // prejuízo dá margem negativa
  assert.equal(resumoDoMes([{ data: '2026-11-01', qtd: 1, total: 10000, lucro: -1000 }], '2026-11-01').margemBps, -1000);
});

test('gráfico, valor curto e mensagem de pronto', () => {
  assert.deepEqual(alturasDoGrafico([0, 50, 100, -5], 92), [2, 46, 92, 2]);
  assert.deepEqual(alturasDoGrafico([0, 0], 92), [2, 2]);
  assert.equal(formatarReaisCurto(920000), 'R$ 9.200');
  assert.equal(formatarReaisCurto(920050), 'R$ 9.200,50');
  assert.equal(formatarReaisCurto(0), 'R$ 0');
  assert.equal(formatarReaisCurto(-5000), '-R$ 50');
  assert.match(mensagemOsPronta({ cliente: 'Diego Lima', loja: 'Loja X', aparelho: 'iPhone 11', numero: 31, link: 'https://x' }), /^Olá, Diego! Seu iPhone 11 está pronto na Loja X \(OS 000031\)/);
});
