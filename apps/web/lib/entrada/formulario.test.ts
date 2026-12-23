import { test } from 'node:test';
import assert from 'node:assert/strict';
import { digitoLuhn } from '@gestorcell/core';
import {
  lerCotacao, lerMargem, montarEntrada, paraCompraCliente, paraRegistrarEntrada, separarImeis,
  type DadosFormulario, type LinhaFormulario,
} from './formulario.ts';

const imei = (b: string) => b + digitoLuhn(b);
const A = imei('35678123450987');
const B = imei('35112093887650');
const HOJE = '2026-11-26';
const FORN = '0b7f5c1e-9a1d-4c2b-8f3e-1a2b3c4d5e6f';

const CONTA = '22222222-2222-4222-8222-222222222222';
const linha = (o: Partial<LinhaFormulario> = {}): LinhaFormulario => ({
  modeloId: 'iphone-13-128-estelar', imei: A, serial: '', condicao: 'seminovo', bateria: '91', custo: '2.650,00', preco: '', ...o,
});
const dados = (o: Partial<DadosFormulario> = {}): DadosFormulario => ({
  tipo: 'compra', fornecedorId: FORN, fornecedorNovo: '', data: HOJE, moeda: 'BRL', cotacao: '', custosExtras: '35,00',
  margem: '22', statusInicial: 'disponivel', pagamento: 'agora', contaPagamento: CONTA, vencimento: '', observacao: '', itens: [linha()], ...o,
});

test('cotação e margem como o lojista digita', () => {
  assert.equal(lerCotacao('5,4321'), 54321);
  assert.equal(lerCotacao('5.43'), 54300);
  assert.equal(lerCotacao('5'), 50000);
  assert.equal(lerCotacao('0'), null);
  assert.equal(lerCotacao('5,43219'), null);
  assert.equal(lerCotacao('abc'), null);
  assert.equal(lerMargem('22'), 2200);
  assert.equal(lerMargem('22,5%'), 2250);
  assert.equal(lerMargem('95'), null);
  assert.equal(lerMargem('-1'), null);
});

test('IMEIs colados viram lista sem repetidos', () => {
  assert.deepEqual(separarImeis(`${A}, ${B}\n${A};  35 678123 450987 1`), [A, B, '356781234509871']);
  assert.deepEqual(separarImeis(`${A} ${B}`), [A, B]);
  assert.deepEqual(separarImeis('12345'), ['12345']);
  assert.deepEqual(separarImeis('  '), []);
});

test('entrada de compra paga agora: rateio, preço sugerido e conta paga', () => {
  const r = montarEntrada(dados({ itens: [linha(), linha({ imei: B, custo: '2.980,00', preco: '3.390,00' })] }), HOJE);
  assert.ok(r.ok);
  if (!r.ok) return;
  const e = r.entrada;
  assert.equal(e.calculada.total, 265000 + 298000 + 3500);
  assert.equal(e.calculada.itens[1]?.precoVenda, 339000);
  assert.ok((e.calculada.itens[0]?.precoVenda ?? 0) > 265000);
  assert.deepEqual(e.pagamento, { vencimento: HOJE, pagoEm: HOJE, contaId: CONTA });
  assert.deepEqual(e.fornecedor, { id: FORN });
  const corpo = paraRegistrarEntrada(e, 'loja-1', FORN);
  assert.equal(corpo.total, corpo.itens.reduce((s, i) => s + i.custo + i.custo_extra, 0));
  assert.equal(corpo.custos_extras, 3500);
  // nasce em aberto: quem quita é a baixa, que tira o valor da conta escolhida
  assert.deepEqual(corpo.pagamento, { vencimento: HOJE });
});

test('compra exige dizer se já pagou e, paga agora, de qual conta saiu', () => {
  const campos = (o: Partial<DadosFormulario>) => {
    const r = montarEntrada(dados(o), HOJE);
    return r.ok ? [] : r.problemas.map((p) => `${p.campo}:${p.codigo}`);
  };
  assert.deepEqual(campos({ pagamento: '' }), ['pagamento:SEM_PAGAMENTO']);
  assert.deepEqual(campos({ contaPagamento: '' }), ['contaPagamento:SEM_CONTA']);
  assert.deepEqual(campos({}), []);
});

test('a prazo exige vencimento; ajuste não tem fornecedor nem pagamento', () => {
  const semVenc = montarEntrada(dados({ pagamento: 'prazo' }), HOJE);
  assert.ok(!semVenc.ok && semVenc.problemas.some((p) => p.campo === 'vencimento'));
  const prazo = montarEntrada(dados({ pagamento: 'prazo', vencimento: '2026-12-05' }), HOJE);
  assert.ok(prazo.ok && prazo.entrada.pagamento?.pagoEm === null);
  const ajuste = montarEntrada(dados({ tipo: 'ajuste', fornecedorId: '' }), HOJE);
  assert.ok(ajuste.ok);
  if (ajuste.ok) {
    assert.equal(ajuste.entrada.fornecedor, null);
    assert.equal(ajuste.entrada.pagamento, null);
    assert.equal('pagamento' in paraRegistrarEntrada(ajuste.entrada, 'l', null), false);
  }
});

test('fornecedor novo pelo nome', () => {
  const r = montarEntrada(dados({ fornecedorId: '', fornecedorNovo: '  ABE   Cell ' }), HOJE);
  assert.ok(r.ok && 'novo' in (r.entrada.fornecedor ?? {}) && (r.entrada.fornecedor as { novo: string }).novo === 'ABE Cell');
  const sem = montarEntrada(dados({ fornecedorId: 'nao-uuid', fornecedorNovo: '' }), HOJE);
  assert.ok(!sem.ok && sem.problemas.some((p) => p.campo === 'fornecedor'));
});

test('dólar converte pela cotação; sem cotação é problema', () => {
  const r = montarEntrada(dados({ moeda: 'USD', cotacao: '5,4321', custosExtras: '', itens: [linha({ custo: '500,00' })] }), HOJE);
  assert.ok(r.ok && r.entrada.calculada.itens[0]?.custo === 271605);
  const sem = montarEntrada(dados({ moeda: 'USD', cotacao: '' }), HOJE);
  assert.ok(!sem.ok && sem.problemas.some((p) => p.campo === 'cotacao'));
});

test('junta os problemas de todas as linhas, cada um no campo certo', () => {
  const r = montarEntrada(dados({
    data: '2026-12-31',
    itens: [linha({ imei: '123' }), linha({ custo: '' }), linha({ imei: A, modeloId: '' }), linha({ custo: 'abc', bateria: '120' })],
  }), HOJE);
  assert.ok(!r.ok);
  if (r.ok) return;
  const chaves = r.problemas.map((p) => `${p.linha}:${p.campo}`);
  assert.ok(chaves.includes('0:data'));
  assert.ok(chaves.includes('1:imei1'));
  assert.ok(chaves.includes('2:custo'));
  assert.ok(chaves.includes('3:modeloId'));
  assert.ok(chaves.includes('4:custo'));
  assert.ok(chaves.includes('4:bateria'));
  assert.equal(chaves.filter((c) => c === '2:custo').length, 1);
});

test('sem aparelhos não salva', () => {
  const r = montarEntrada(dados({ itens: [] }), HOJE);
  assert.ok(!r.ok && r.problemas.some((p) => p.codigo === 'ENTRADA_VAZIA'));
});

test('compra de cliente: pede quem vende, CPF válido, forma e a conta desvinculada em cada aparelho', () => {
  const CLI = '1c7f5c1e-9a1d-4c2b-8f3e-1a2b3c4d5e6f';
  const base = dados({ tipo: 'cliente', fornecedorId: '', custosExtras: '35,00', moeda: 'USD', cotacao: '5', data: '2026-01-01', clienteId: CLI, clienteCpf: '529.982.247-25', formaCompra: 'dinheiro',
    itens: [linha({ checklist: { conta: true, tela: false } }), linha({ imei: B, custo: '1.000,00', checklist: { conta: false } })] });
  const r = montarEntrada(base, HOJE);
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.deepEqual(r.problemas.map((p) => `${p.linha}:${p.campo}:${p.codigo}`), ['2:checklist:COMPRA_BLOQUEADA']);

  const ok = montarEntrada({ ...base, itens: [base.itens[0]!, { ...base.itens[1]!, checklist: { conta: true } }] }, HOJE);
  assert.ok(ok.ok);
  if (!ok.ok) return;
  // sem dólar nem frete; a data é a de hoje (o dinheiro sai do caixa agora)
  assert.equal(ok.entrada.calculada.total, 365000);
  assert.equal(ok.entrada.data, HOJE);
  const corpo = paraCompraCliente(ok.entrada, 'loja');
  assert.equal(corpo.cpf, '52998224725');
  assert.equal(corpo.forma, 'dinheiro');
  assert.equal(corpo.itens[0]?.checklist?.tela, false);
  assert.equal(corpo.itens[1]?.checklist?.conta, true);

  const sem = montarEntrada({ ...base, clienteId: '', clienteCpf: '123', formaCompra: 'credito' }, HOJE);
  assert.equal(sem.ok, false);
  if (sem.ok) return;
  assert.deepEqual(sem.problemas.filter((p) => p.linha === 0).map((p) => p.codigo), ['SEM_CLIENTE', 'CPF_INVALIDO', 'COMPRA_FORMA']);
});
