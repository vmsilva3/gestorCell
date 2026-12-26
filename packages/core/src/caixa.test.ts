import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conferirFechamento, conferirSangria, esperadoDoCaixa, textoResumoFechamento, totaisDoDinheiro, zeradoPorForma, caixaEsquecido, foraDoSaldo, textoForaDoSaldo } from './caixa.ts';
import { ErroDominio } from './erros.ts';

const MOV = [
  { tipo: 'abertura', forma: 'dinheiro', valor: 20000 },
  { tipo: 'suprimento', forma: 'dinheiro', valor: 5000 },
  { tipo: 'venda', forma: 'dinheiro', valor: 15000 },
  { tipo: 'venda', forma: 'pix', valor: 250000 },
  { tipo: 'venda', forma: 'credito', valor: 399000 },
  { tipo: 'sangria', forma: 'dinheiro', valor: 10000 },
  { tipo: 'estorno', forma: 'pix', valor: 50000 },
] as const;

test('esperado por forma: abertura, suprimento e venda somam; sangria e estorno tiram', () => {
  assert.deepEqual(esperadoDoCaixa(MOV), { dinheiro: 30000, pix: 200000, debito: 0, credito: 399000 });
  assert.deepEqual(esperadoDoCaixa([]), zeradoPorForma());
  assert.throws(() => esperadoDoCaixa([{ tipo: 'venda', forma: 'pix', valor: 0 }]), ErroDominio);
});

test('conferência: sem diferença não pede motivo; faltou ou sobrou pede', () => {
  const esperado = esperadoDoCaixa(MOV);
  const certo = conferirFechamento(esperado, { dinheiro: 30000 });
  assert.equal(certo.total, 0);
  assert.equal(certo.precisaMotivo, false);
  assert.equal(certo.contado.pix, 200000);
  const faltou = conferirFechamento(esperado, { dinheiro: 29500, pix: 200100 });
  assert.deepEqual(faltou.diferenca, { dinheiro: -500, pix: 100, debito: 0, credito: 0 });
  assert.equal(faltou.total, -400);
  assert.equal(faltou.precisaMotivo, true);
  assert.throws(() => conferirFechamento(esperado, { dinheiro: -1 }), ErroDominio);
});

test('sangria não passa do dinheiro do caixa', () => {
  assert.doesNotThrow(() => conferirSangria(30000, 30000));
  assert.throws(() => conferirSangria(30001, 30000), (e: unknown) => e instanceof ErroDominio && e.codigo === 'SANGRIA_MAIOR_QUE_CAIXA');
  assert.throws(() => conferirSangria(0, 30000), ErroDominio);
});

test('compra de aparelho usado sai do caixa (dinheiro ou Pix); a compra desfeita devolve', () => {
  assert.deepEqual(esperadoDoCaixa([...MOV, { tipo: 'compra', forma: 'dinheiro', valor: 10000 }, { tipo: 'compra', forma: 'pix', valor: 100000 }]),
    { dinheiro: 20000, pix: 100000, debito: 0, credito: 399000 });
  assert.deepEqual(esperadoDoCaixa([...MOV, { tipo: 'compra', forma: 'pix', valor: 100000 }, { tipo: 'compra_desfeita', forma: 'pix', valor: 100000 }]),
    esperadoDoCaixa(MOV));
});

test('fora do saldo: Pix e dinheiro das vendas, sem troco, suprimento, sangria nem cartão', () => {
  assert.deepEqual(foraDoSaldo(MOV), { pix: 200000, dinheiro: 15000, total: 215000 });
  assert.equal(textoForaDoSaldo(foraDoSaldo(MOV)), 'R$ 2.150,00 no caixa aberto (Pix R$ 2.000,00 e dinheiro R$ 150,00)');
  assert.equal(textoForaDoSaldo(foraDoSaldo([{ tipo: 'venda', forma: 'pix', valor: 970000 }, { tipo: 'venda', forma: 'pix', valor: 200000 }])), 'R$ 11.700,00 em Pix no caixa aberto');
  assert.equal(textoForaDoSaldo(foraDoSaldo([{ tipo: 'recebimento', forma: 'dinheiro', valor: 5000 }])), 'R$ 50,00 em dinheiro no caixa aberto');
  // só troco, só cartão, venda estornada ou mais saída que entrada: não há o que avisar
  for (const m of [
    [], [{ tipo: 'abertura', forma: 'dinheiro', valor: 10000 }], [{ tipo: 'venda', forma: 'credito', valor: 10000 }],
    [{ tipo: 'venda', forma: 'pix', valor: 10000 }, { tipo: 'estorno', forma: 'pix', valor: 10000 }],
    [{ tipo: 'compra', forma: 'dinheiro', valor: 10000 }],
  ] as const) assert.equal(textoForaDoSaldo(foraDoSaldo(m)), null);
});

test('totais do dinheiro: entradas − saídas = esperado em dinheiro; cartões e Pix não entram', () => {
  const t = totaisDoDinheiro(MOV);
  assert.deepEqual(t, { entradas: 40000, saidas: 10000, rotuloSaidas: '1 sangria' });
  assert.equal(t.entradas - t.saidas, esperadoDoCaixa(MOV).dinheiro);
  const varias = totaisDoDinheiro([
    { tipo: 'abertura', forma: 'dinheiro', valor: 50000 },
    { tipo: 'compra', forma: 'dinheiro', valor: 30000 },
    { tipo: 'sangria', forma: 'dinheiro', valor: 1000 },
    { tipo: 'sangria', forma: 'dinheiro', valor: 2000 },
    { tipo: 'estorno', forma: 'pix', valor: 500 },
  ]);
  assert.deepEqual(varias, { entradas: 50000, saidas: 33000, rotuloSaidas: '2 sangrias · 1 compra de usado' });
  assert.deepEqual(totaisDoDinheiro([]), { entradas: 0, saidas: 0, rotuloSaidas: '' });
});

test('resumo do fechamento para o WhatsApp: formas com movimento, diferença e motivo', () => {
  const esperado = esperadoDoCaixa(MOV);
  const conf = conferirFechamento(esperado, { dinheiro: 28000 });
  const texto = textoResumoFechamento({
    loja: 'Loja Exemplo', abertoEm: '21/11/2026 09:02', fechadoEm: '21/11/2026 18:10', fechadoPor: 'Marina',
    vendas: { quantidade: 3, total: 664000 }, conferencia: conf, totais: totaisDoDinheiro(MOV), motivo: 'Troco dado a mais',
  });
  assert.match(texto, /^\*Fechamento do caixa · Loja Exemplo\*/);
  assert.match(texto, /fechado em 21\/11\/2026 18:10 por Marina/);
  assert.match(texto, /Vendas: R\$ 6\.640,00 \(3 vendas\)/);
  assert.match(texto, /Saídas em dinheiro: R\$ 100,00 \(1 sangria\)/);
  assert.match(texto, /Dinheiro: esperado R\$ 300,00, contado R\$ 280,00 · faltou R\$ 20,00/);
  assert.match(texto, /Pix: esperado R\$ 2\.000,00, conferido R\$ 2\.000,00 · confere/);
  assert.doesNotMatch(texto, /Débito/);
  assert.match(texto, /Diferença: −R\$ 20,00 · motivo: Troco dado a mais$/);
  const certo = textoResumoFechamento({
    loja: 'L', abertoEm: 'a', fechadoEm: 'b', fechadoPor: null, vendas: { quantidade: 1, total: 100 },
    conferencia: conferirFechamento(zeradoPorForma(), {}), totais: totaisDoDinheiro([]), motivo: null,
  });
  assert.match(certo, /\(1 venda\)/);
  assert.match(certo, /Dinheiro: esperado R\$ 0,00, contado R\$ 0,00 · confere/);
  assert.match(certo, /Fechou sem diferença\.$/);
});

test('caixaEsquecido: só passa a avisar depois de 24 horas aberto', () => {
  const agora = new Date('2026-12-23T15:00:00Z');
  const ha = (horas: number) => new Date(agora.getTime() - horas * 3_600_000);
  assert.equal(caixaEsquecido(ha(0), agora), false);
  assert.equal(caixaEsquecido(ha(24), agora), false);
  assert.equal(caixaEsquecido(ha(24.01), agora), true);
  assert.equal(caixaEsquecido(ha(22 * 24), agora), true);
});
