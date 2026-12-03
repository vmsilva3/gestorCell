import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { LinhaImportada, ResultadoImportacao } from '@/lib/importacao/aparelhos.ts';
import { linhasComAtencao, linhasDaConferencia } from './conferencia.ts';

const linha = (origem: number, modeloId: string, imei: string, serial = ''): LinhaImportada => ({
  origem, textoModelo: 'iPhone 13', chaveModelo: 'iphone 13',
  linha: { modeloId, imei, serial, condicao: 'seminovo', bateria: '', custo: '1.000,00', preco: '' },
});

const resultado = (r: Partial<ResultadoImportacao>): ResultadoImportacao => ({
  linhas: [], semModelo: [], semIdentificacao: [], pendentes: [], repetidas: [], cortadas: 0, ...r,
});

test('conferência: cada linha na ordem da planilha, com a situação dela', () => {
  const r = resultado({
    linhas: [linha(3, 'm1', '356781234509876'), linha(4, '', '351120938876502'), linha(6, 'm1', ''), linha(7, 'm1', '', 'F2LX1')],
    repetidas: [5],
    semIdentificacao: [8],
  });
  const c = linhasDaConferencia(r);
  assert.deepEqual(c.map((l) => [l.origem, l.situacao]), [
    [3, 'ok'], [4, 'revisar'], [5, 'repetido'], [6, 'pendente'], [7, 'ok'], [8, 'fora'],
  ]);
  assert.equal(c[2]!.importada, null);
  assert.equal(c[0]!.importada?.linha.imei, '356781234509876');
});

test('conferência: atenção conta modelo a escolher e IMEI repetido, não o IMEI pendente nem o total', () => {
  const c = linhasDaConferencia(resultado({
    linhas: [linha(2, '', '356781234509876'), linha(3, 'm1', '')],
    repetidas: [4],
    semIdentificacao: [5],
  }));
  assert.equal(linhasComAtencao(c), 2);
  assert.equal(linhasComAtencao(linhasDaConferencia(resultado({}))), 0);
});
