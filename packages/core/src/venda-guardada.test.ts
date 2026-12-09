import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ErroDominio } from './erros.ts';
import { conferirVendaGuardada, motivoParaNaoGuardar, situacaoDaVendaGuardada } from './venda-guardada.ts';

const agora = new Date('2026-12-09T15:00:00Z');
const antes = (horas: number) => new Date(agora.getTime() - horas * 3_600_000);
const erro = (codigo: string) => (e: unknown) => e instanceof ErroDominio && e.codigo === codigo;

test('situacaoDaVendaGuardada: em dia até 24 horas, atrasada até 3 dias, depois vencida', () => {
  assert.equal(situacaoDaVendaGuardada(antes(0), agora), 'em_dia');
  assert.equal(situacaoDaVendaGuardada(antes(23.9), agora), 'em_dia');
  assert.equal(situacaoDaVendaGuardada(antes(24), agora), 'atrasada');
  assert.equal(situacaoDaVendaGuardada(antes(72), agora), 'atrasada');
  assert.equal(situacaoDaVendaGuardada(antes(72.01), agora), 'vencida');
});

test('conferirVendaGuardada: aceita até 3 dias e o relógio até 5 minutos adiantado', () => {
  conferirVendaGuardada(antes(71), agora);
  conferirVendaGuardada(new Date(agora.getTime() + 4 * 60_000), agora);
  assert.throws(() => conferirVendaGuardada(antes(73), agora), erro('VENDA_GUARDADA_VENCIDA'));
  assert.throws(() => conferirVendaGuardada(new Date(agora.getTime() + 6 * 60_000), agora), erro('VENDA_GUARDADA_DATA'));
  assert.throws(() => conferirVendaGuardada(new Date('não é data'), agora), erro('VENDA_GUARDADA_DATA'));
});

test('motivoParaNaoGuardar: troca e IMEI pendente só com internet', () => {
  assert.equal(motivoParaNaoGuardar({ trocas: 0, imeiPendente: false }), null);
  assert.match(motivoParaNaoGuardar({ trocas: 1, imeiPendente: false }) ?? '', /troca/);
  assert.match(motivoParaNaoGuardar({ trocas: 0, imeiPendente: true }) ?? '', /IMEI pendente/);
});
