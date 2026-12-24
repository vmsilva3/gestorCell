import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  chaveDoRascunhoEntrada, lerRascunhoEntrada, limparVencidos, resumoDoRascunho, temConteudo, VALIDADE_DIAS,
  type LinhaRascunho, type RascunhoEntrada,
} from './rascunho.ts';

const agora = new Date(2026, 11, 23, 14, 32).getTime();
const DIA = 24 * 60 * 60 * 1000;

const linha = (x: Partial<LinhaRascunho> = {}): LinhaRascunho =>
  ({ modeloId: '', modelo: '', imei: '', serial: '', condicao: 'seminovo', bateria: '', custo: '', preco: '', ...x });
const rascunho = (x: Partial<RascunhoEntrada> = {}): RascunhoEntrada => ({
  tipo: 'compra', statusInicial: 'disponivel', fornecedor: '', data: '', moeda: 'BRL', cotacao: '', custosExtras: '', margem: '',
  pagamento: '', contaPagamento: 'c1', vencimento: '', observacao: '', imeiPendente: '', formaCompra: 'dinheiro', vendedor: null,
  etiquetas: false, colados: '', linhas: [linha()], ...x,
});
const guardado = (x: Partial<RascunhoEntrada> = {}, salvoEm = agora) => JSON.stringify({ ...rascunho(x), salvoEm });

test('cada loja e usuário têm o próprio rascunho', () => {
  assert.notEqual(chaveDoRascunhoEntrada('l1', 'ana'), chaveDoRascunhoEntrada('l1', 'bia'));
  assert.notEqual(chaveDoRascunhoEntrada('l1', 'ana'), chaveDoRascunhoEntrada('l2', 'ana'));
});

test('volta igual ao que foi guardado, nos dois tipos', () => {
  const compra = rascunho({ fornecedor: 'Fornecedor Teste', pagamento: 'prazo', vencimento: '2027-01-10', colados: '123', etiquetas: true, linhas: [linha({ modeloId: 'm1', modelo: 'iPhone 13', custo: '2.000,00' }), linha({ modelo: 'Fora do catálogo' })] });
  const cliente = rascunho({ tipo: 'cliente', statusInicial: 'em_revisao', formaCompra: 'pix', vendedor: { id: 'p1', nome: 'Pessoa Teste' }, linhas: [linha({ imei: '1', checklist: { liga: true, tela: false } })] });
  for (const r of [compra, cliente]) assert.deepEqual(lerRascunhoEntrada(JSON.stringify({ ...r, salvoEm: agora }), agora), { ...r, salvoEm: agora });
});

test('aparelho do "Adicionar igual" volta com a etiqueta', () => {
  const r = rascunho({ linhas: [linha({ modeloId: 'm1', modelo: 'iPhone 13', imei: '1' }), linha({ modeloId: 'm1', modelo: 'iPhone 13', repetido: true })] });
  assert.deepEqual(lerRascunhoEntrada(JSON.stringify({ ...r, salvoEm: agora }), agora)?.linhas, r.linhas);
});

test('CPF, documento e WhatsApp não passam, nem se estiverem no texto guardado', () => {
  const bruto = JSON.stringify({ ...rascunho({ tipo: 'cliente' }), salvoEm: agora, clienteCpf: '529.982.247-25', vendedor: { id: 'p1', nome: 'Pessoa', documento: '52998224725', whatsapp: '11900000000' } });
  assert.doesNotMatch(JSON.stringify(lerRascunhoEntrada(bruto, agora)), /529|11900000000/);
});

test('estragado, de outro formato ou vazio: começa do zero sem quebrar', () => {
  for (const b of [null, '', '{', 'null', '[]', '7', '{}', '{"linhas":[]}', JSON.stringify({ ...rascunho({ fornecedor: 'x' }), salvoEm: 'ontem' }),
    JSON.stringify({ ...rascunho({ fornecedor: 'x' }), tipo: 'outro', salvoEm: agora }), guardado()]) {
    assert.equal(lerRascunhoEntrada(b, agora), null, String(b));
  }
});

test('campo com tipo errado vira vazio ou o padrão', () => {
  const r = lerRascunhoEntrada(JSON.stringify({ tipo: 'compra', salvoEm: agora, fornecedor: 'F', data: 5, moeda: 'EUR', linhas: [null, { imei: 9, condicao: 'novo', checklist: { a: 'sim' } }] }), agora)!;
  assert.equal(r.data, '');
  assert.equal(r.moeda, 'BRL');
  assert.deepEqual(r.linhas, [linha(), linha()]);
});

test(`vence em ${VALIDADE_DIAS} dias; relógio muito adiantado também não vale`, () => {
  const com = (salvoEm: number) => lerRascunhoEntrada(guardado({ fornecedor: 'F' }, salvoEm), agora);
  assert.ok(com(agora - (VALIDADE_DIAS * DIA - 1)));
  assert.equal(com(agora - VALIDADE_DIAS * DIA), null);
  assert.equal(com(agora + 2 * DIA), null);
});

test('temConteudo: tipo, condição e conta padrão sozinhos não contam', () => {
  assert.equal(temConteudo(rascunho({ tipo: 'cliente', linhas: [linha({ condicao: 'lacrado' }), linha({ checklist: { liga: false } })] })), false);
  assert.equal(temConteudo(rascunho({ colados: '3569' })), true);
  assert.equal(temConteudo(rascunho({ linhas: [linha(), linha({ imei: '3' })] })), true);
  assert.equal(temConteudo(rascunho({ linhas: [linha({ checklist: { liga: true } })] })), true);
});

test('limparVencidos: tira só o rascunho de entrada vencido ou estragado, de qualquer pessoa', () => {
  const boa = chaveDoRascunhoEntrada('l', 'a');
  const dados = new Map([
    [boa, guardado({ fornecedor: 'F' })], [chaveDoRascunhoEntrada('l', 'b'), guardado({ fornecedor: 'F' }, agora - 8 * DIA)],
    [chaveDoRascunhoEntrada('l', 'c'), '{'], ['gestorcell.tema', 'escuro'],
  ]);
  limparVencidos({
    get length() { return dados.size; },
    key: (i: number) => [...dados.keys()][i] ?? null,
    getItem: (k: string) => dados.get(k) ?? null,
    removeItem: (k: string) => { dados.delete(k); },
  }, agora);
  assert.deepEqual([...dados.keys()], [boa, 'gestorcell.tema']);
});

test('resumoDoRascunho: quantos aparelhos e quando', () => {
  const r = (n: number, salvoEm = agora) => ({ ...rascunho({ linhas: [...Array.from({ length: n }, () => linha({ imei: '1' })), linha()] }), salvoEm });
  assert.equal(resumoDoRascunho(r(2), agora), '2 aparelhos digitados hoje às 14:32.');
  assert.equal(resumoDoRascunho(r(1, agora - DIA), agora), '1 aparelho digitado ontem às 14:32.');
  assert.equal(resumoDoRascunho(r(1, agora - 3 * DIA), agora), '1 aparelho digitado em 20/12 às 14:32.');
  assert.equal(resumoDoRascunho(r(0), agora), 'Entrada começada, ainda sem aparelho, hoje às 14:32.');
});
