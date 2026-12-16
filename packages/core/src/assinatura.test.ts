import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ErroDominio } from './erros.ts';
import { TODAS_PERMISSOES } from './permissoes.ts';
import {
  acaoLiberada, acessoDaLoja, conferirAcao, DIAS_ATE_SO_LEITURA, DIAS_TESTE, PRECO_FUNDADOR, situacaoPelaStripe, SITUACOES_ASSINATURA,
} from './assinatura.ts';

const hoje = '2026-12-16';
const erro = (codigo: string) => (e: unknown) => e instanceof ErroDominio && e.codigo === codigo;
const COMPLETO = { acesso: 'completo', aviso: null };

test('valores decididos pelo dono: 7 dias de teste, 15 dias até travar, R$ 59,90 de fundador', () => {
  assert.equal(DIAS_TESTE, 7);
  assert.equal(DIAS_ATE_SO_LEITURA, 15);
  assert.equal(PRECO_FUNDADOR, 5990);
});

test('acessoDaLoja: cortesia e em dia usam tudo, sem aviso', () => {
  assert.deepEqual(acessoDaLoja({ situacao: 'cortesia' }, hoje), COMPLETO);
  assert.deepEqual(acessoDaLoja({ situacao: 'ativa' }, hoje), COMPLETO);
});

test('acessoDaLoja: no teste (sem cartão), usa tudo e é avisada nos últimos 2 dias', () => {
  assert.deepEqual(acessoDaLoja({ situacao: 'em_teste', testeAte: '2026-12-21' }, hoje), COMPLETO);
  assert.deepEqual(acessoDaLoja({ situacao: 'em_teste', testeAte: '2026-12-18' }, hoje),
    { acesso: 'completo', aviso: { tipo: 'fim_do_teste', dias: 2, ate: '2026-12-18', assinou: false } });
  assert.deepEqual(acessoDaLoja({ situacao: 'em_teste', testeAte: hoje, assinou: true }, hoje),
    { acesso: 'completo', aviso: { tipo: 'fim_do_teste', dias: 0, ate: hoje, assinou: true } });
  assert.deepEqual(acessoDaLoja({ situacao: 'em_teste' }, hoje), COMPLETO);
});

test('acessoDaLoja: acabou o teste sem cartão, só ver e exportar; com cartão, espera a Stripe', () => {
  assert.deepEqual(acessoDaLoja({ situacao: 'em_teste', testeAte: '2026-12-15' }, hoje), { acesso: 'so_leitura', aviso: { tipo: 'so_leitura', motivo: 'teste_acabou' } });
  assert.deepEqual(acessoDaLoja({ situacao: 'em_teste', testeAte: '2026-12-15', assinou: true }, hoje), COMPLETO);
  assert.deepEqual(acessoDaLoja({ situacao: 'sem_assinatura' }, hoje), { acesso: 'so_leitura', aviso: { tipo: 'so_leitura', motivo: 'teste_acabou' } });
});

test('acessoDaLoja: atrasada usa tudo por 15 dias, depois só ver e exportar', () => {
  assert.deepEqual(acessoDaLoja({ situacao: 'atrasada', atrasadaDesde: hoje }, hoje), { acesso: 'completo', aviso: { tipo: 'pagamento_atrasado', diasParaTravar: 15 } });
  assert.deepEqual(acessoDaLoja({ situacao: 'atrasada', atrasadaDesde: '2026-12-02' }, hoje), { acesso: 'completo', aviso: { tipo: 'pagamento_atrasado', diasParaTravar: 1 } });
  assert.deepEqual(acessoDaLoja({ situacao: 'atrasada', atrasadaDesde: '2026-12-01' }, hoje), { acesso: 'so_leitura', aviso: { tipo: 'so_leitura', motivo: 'atraso' } });
  // sem a data da falha, conta de hoje
  assert.deepEqual(acessoDaLoja({ situacao: 'atrasada', atrasadaDesde: null }, hoje).aviso, { tipo: 'pagamento_atrasado', diasParaTravar: 15 });
});

test('acessoDaLoja: cancelada fica só com ver e exportar; toda situação tem resposta', () => {
  assert.deepEqual(acessoDaLoja({ situacao: 'cancelada' }, hoje), { acesso: 'so_leitura', aviso: { tipo: 'so_leitura', motivo: 'cancelada' } });
  for (const situacao of SITUACOES_ASSINATURA) assert.ok(acessoDaLoja({ situacao }, hoje).acesso);
});

test('acaoLiberada: só ver e exportar deixa exportar e cuidar da assinatura', () => {
  for (const p of TODAS_PERMISSOES) assert.equal(acaoLiberada('completo', p), true);
  assert.deepEqual(TODAS_PERMISSOES.filter((p) => acaoLiberada('so_leitura', p)).sort(), ['config.assinatura', 'dados.exportar']);
});

test('conferirAcao: recusa com código estável e diz o que fazer', () => {
  conferirAcao(acessoDaLoja({ situacao: 'ativa' }, hoje), 'venda.criar');
  const acabou = acessoDaLoja({ situacao: 'sem_assinatura' }, hoje);
  conferirAcao(acabou, 'dados.exportar');
  conferirAcao(acabou, 'config.assinatura');
  assert.throws(() => conferirAcao(acabou, 'venda.criar'), erro('ASSINATURA_PENDENTE'));
  assert.throws(() => conferirAcao(acabou, 'venda.criar'), /cadastra o cartão/);
  assert.throws(() => conferirAcao(acessoDaLoja({ situacao: 'cancelada' }, hoje), 'os.criar'), erro('ASSINATURA_SO_LEITURA'));
  assert.throws(() => conferirAcao(acessoDaLoja({ situacao: 'atrasada', atrasadaDesde: '2026-10-01' }, hoje), 'os.criar'), /Configurações > Assinatura/);
});

test('situacaoPelaStripe: cada situação da Stripe vira a da loja; pagamento não concluído e desconhecida ficam como estão', () => {
  assert.equal(situacaoPelaStripe('trialing'), 'em_teste');
  assert.equal(situacaoPelaStripe('active'), 'ativa');
  assert.equal(situacaoPelaStripe('past_due'), 'atrasada');
  assert.equal(situacaoPelaStripe('unpaid'), 'atrasada');
  assert.equal(situacaoPelaStripe('paused'), 'atrasada');
  assert.equal(situacaoPelaStripe('canceled'), 'cancelada');
  assert.equal(situacaoPelaStripe('incomplete'), null);
  assert.equal(situacaoPelaStripe('incomplete_expired'), null);
  assert.equal(situacaoPelaStripe('algo_novo'), null);
});
