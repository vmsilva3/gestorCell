import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PERFIS_PADRAO } from '@gestorcell/core';
import {
  arquivosDaExportacao, podeExportarTudo, documentoFormatado, NOME_LEIA_ME, nomeArquivoExportacao, planilhaAparelhos, planilhaClientes, planilhaContas,
  planilhaCustosVenda, planilhaItensOs, planilhaVendas, planilhasDaLoja, resumoExportacao, type DadosExportacao,
} from './regras.ts';
import { gerarZip, lerZip } from './zip.ts';

const vazio: DadosExportacao = {
  clientes: [], aparelhos: [], produtos: [], servicos: [], vendas: [], itensVenda: [], custosVenda: [], pagamentos: [], devolucoes: [], os: [], itensOs: [],
  contas: [], caixas: [], movimentosCaixa: [], movimentosConta: [],
};

const cliente = {
  nome: 'Maria Souza', ehCliente: true, ehFornecedor: false, ehFornecedorConta: false, tipoPessoa: 'PF', documento: '52998224725', whatsapp: '11987654321',
  email: 'maria@exemplo.com.br', endereco: 'Rua A, 1', aniversario: '15/03', origem: 'Instagram', indicadoPor: null,
  limiteCrediario: 150000, observacao: null, exemplo: false, criadoEm: '01/12/2026',
};

test('clientes: CPF e WhatsApp com máscara, limite em reais, papel e pessoa por extenso', () => {
  const p = planilhaClientes([cliente, { ...cliente, nome: 'Distribuidora X', ehCliente: false, ehFornecedor: true, tipoPessoa: 'PJ', documento: '11222333000181', whatsapp: null, limiteCrediario: null, exemplo: true }]);
  assert.equal(p.cabecalho.length, p.linhas[0]!.length);
  assert.deepEqual(p.linhas[0]!.slice(0, 5), ['Maria Souza', 'Cliente', 'Física', '529.982.247-25', '(11) 98765-4321']);
  assert.deepEqual(p.linhas[0]![10], { centavos: 150000 });
  assert.equal(p.linhas[0]![13], null);
  assert.deepEqual(p.linhas[1]!.slice(1, 5), ['Fornecedor', 'Jurídica', '11.222.333/0001-81', null]);
  assert.equal(p.linhas[1]![13], 'Sim');
});

test('documento fora do formato sai como está', () => {
  assert.equal(documentoFormatado(null), null);
  assert.equal(documentoFormatado('123'), '123');
});

test('aparelhos: situação e condição por extenso, número da entrada, fotos contadas', () => {
  const p = planilhaAparelhos([{
    marca: 'Apple', modelo: 'iPhone 13', capacidadeGb: 128, cor: 'Estelar', imei1: '356938035643809', imei2: null, serial: null, condicao: 'seminovo',
    bateria: 88, status: 'disponivel', custo: 210000, custoExtra: 0, preco: 279900, garantiaFim: null, etiquetas: ['Vitrine', 'Bateria trocada'], marcadores: null,
    observacao: null, entradaNumero: 12, fotos: 3, exemplo: false, criadoEm: '02/12/2026',
  }]);
  const l = p.linhas[0]!;
  assert.equal(p.cabecalho.length, l.length);
  assert.deepEqual([l[7], l[9], l[10], l[12], l[14], l[17], l[18]], ['Seminovo', 'Disponível', { centavos: 210000 }, { centavos: 279900 }, 'Vitrine, Bateria trocada', 'EN 000012', 3]);
});

test('vendas: número com prefixo, situação por extenso e troca em reais', () => {
  const p = planilhaVendas([{
    numero: 7, data: '03/12/2026 10:15', status: 'cancelada', cliente: 'Maria Souza', documentoCliente: '52998224725', vendedor: 'Ana', subtotal: 300000,
    desconto: 1000, troca: 100000, total: 199000, taxas: 5000, custo: 210000, observacao: null, canceladaEm: '03/12/2026 11:00', motivoCancelamento: 'Desistiu',
  }]);
  assert.deepEqual(p.linhas[0]!.slice(0, 5), ['VD 000007', '03/12/2026 10:15', 'Cancelada', 'Maria Souza', '529.982.247-25']);
  assert.deepEqual(p.linhas[0]![8], { centavos: 100000 });
});

test('orçamento da OS: total da linha é preço vezes quantidade', () => {
  const p = planilhaItensOs([{ os: 3, tipo: 'peca', descricao: 'Tela', quantidade: 2, precoUnitario: 15050 }]);
  assert.deepEqual(p.linhas[0], ['OS 000003', 'Peça', 'Tela', 2, { centavos: 15050 }, { centavos: 30100 }]);
});

test('custos da venda: tipo, valor em reais e a conta a pagar ligada', () => {
  const p = planilhaCustosVenda([{ venda: 7, tipo: 'brinde', descricao: 'Capinha', valor: 2000, conta: 'Capinha', data: '24/12/2026 10:00' }, { venda: 7, tipo: 'frete', descricao: 'Entrega', valor: 10000, conta: null, data: '24/12/2026 10:00' }]);
  assert.deepEqual(p.linhas.map((l) => l.slice(0, 5)), [['VD 000007', 'Brinde', 'Capinha', { centavos: 2000 }, 'Capinha'], ['VD 000007', 'Frete', 'Entrega', { centavos: 10000 }, null]]);
});

test('contas: situação diz se está paga, em parte, em aberto ou cancelada', () => {
  const base = { tipo: 'receber', descricao: 'Crediário', categoria: 'Crediário', natureza: 'variavel', pessoa: 'Maria', valor: 10000, valorPago: 0, vencimento: '10/12/2026', pagoEm: null, parcela: 1, parcelas: 3, crediario: true, canceladaEm: null, observacao: null, exemplo: false };
  const p = planilhaContas([base, { ...base, valorPago: 5000 }, { ...base, pagoEm: '09/12/2026', valorPago: 10000 }, { ...base, tipo: 'pagar', pagoEm: '09/12/2026' }, { ...base, canceladaEm: '08/12/2026' }]);
  assert.deepEqual(p.linhas.map((l) => l[11]), ['Em aberto', 'Paga em parte', 'Recebida', 'Paga', 'Cancelada']);
  assert.deepEqual(p.linhas[0]!.slice(0, 1).concat(p.linhas[0]!.slice(3, 4), p.linhas[0]!.slice(9, 11)), ['A receber', 'Variável', '1/3', 'Sim']);
});

test('toda planilha tem nome de arquivo único e linhas do tamanho do cabeçalho', () => {
  const ps = planilhasDaLoja(vazio);
  assert.equal(ps.length, 15);
  assert.equal(new Set(ps.map((p) => p.arquivo)).size, ps.length);
  for (const p of ps) assert.ok(p.arquivo.endsWith('.csv') && p.cabecalho.length > 0 && p.linhas.length === 0);
});

test('o .zip leva o LEIA-ME e um CSV por assunto, com acentos e dinheiro em reais', () => {
  const arquivos = arquivosDaExportacao('Loja do Zé', '09/12/2026 14:30', { ...vazio, clientes: [cliente] });
  const zip = lerZip(gerarZip(arquivos, new Date(2026, 11, 9, 14, 30)));
  assert.equal(zip.size, 16);
  const leia = zip.get(NOME_LEIA_ME)!;
  assert.match(leia, /Dados da loja Loja do Zé, exportados do Givtec em 09\/12\/2026 14:30/);
  assert.match(leia, /clientes-e-fornecedores\.csv: Clientes e fornecedores \(1 linha\)/);
  assert.match(leia, /vendas\.csv: Vendas \(0 linhas\)/);
  assert.match(leia, /senha de desbloqueio/);
  const csv = zip.get('clientes-e-fornecedores.csv')!;
  assert.ok(csv.startsWith('﻿Nome;Cadastro;Pessoa;CPF ou CNPJ'));
  assert.match(csv, /Maria Souza;Cliente;Física;529\.982\.247-25;\(11\) 98765-4321;.*;1500,00;/);
});

test('zip vazio e com arquivo binário continuam legíveis', () => {
  assert.equal(lerZip(gerarZip([])).size, 0);
  const z = lerZip(gerarZip([{ nome: 'ação.txt', conteudo: new Uint8Array([111, 107]) }]));
  assert.equal(z.get('ação.txt'), 'ok');
});

test('nome do arquivo: loja sem acento nem espaço, com a data', () => {
  assert.equal(nomeArquivoExportacao('Loja do Zé — Centro', '2026-12-09'), 'givtec-loja-do-ze-centro-2026-12-09.zip');
  assert.equal(nomeArquivoExportacao('***', '2026-12-09'), 'givtec-loja-2026-12-09.zip');
});

test('resumo da auditoria só conta linhas', () => {
  const r = resumoExportacao({ ...vazio, clientes: [cliente] });
  assert.equal(r.clientes, 1);
  assert.equal(r.vendas, 0);
  assert.equal(Object.keys(r).length, 15);
});

test('exportar tudo: precisa também de faturamento e de custo e lucro', () => {
  assert.ok(podeExportarTudo(PERFIS_PADRAO.dono.permissoes));
  assert.ok(!podeExportarTudo(PERFIS_PADRAO.gerente.permissoes));
  assert.ok(!podeExportarTudo(['dados.exportar']));
  assert.ok(!podeExportarTudo(['dados.exportar', 'dados.faturamento']));
  assert.ok(podeExportarTudo(['dados.exportar', 'dados.faturamento', 'dados.custo_lucro']));
});
