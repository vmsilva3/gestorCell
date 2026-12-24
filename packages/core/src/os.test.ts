import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lerChecklistOs, lerPadrao, termoEntradaOs } from './os.ts';
import { ErroDominio } from './erros.ts';

test('checklist de entrada: ok, problema ou não testado', () => {
  const c = lerChecklistOs({ liga: 'ok', tela: 'problema', toque: 'qualquer', extra: 'ok' });
  assert.equal(c.liga, 'ok');
  assert.equal(c.tela, 'problema');
  assert.equal(c.toque, 'nao_testado');
  assert.equal(c.molhado, 'nao_testado');
  assert.equal('extra' in c, false);
});

test('padrão de desbloqueio: 4 a 9 pontos sem repetir', () => {
  assert.equal(lerPadrao('1 4 7 8 9'), '1-4-7-8-9');
  assert.equal(lerPadrao('1478'), '1-4-7-8');
  assert.throws(() => lerPadrao('147'), (e: unknown) => e instanceof ErroDominio && e.codigo === 'PADRAO_INVALIDO');
  assert.throws(() => lerPadrao('1-4-1-7'), ErroDominio);
});

test('termo de entrada com o risco informado ou o texto padrão', () => {
  assert.match(termoEntradaOs({ loja: 'Loja X', risco: 'Tela pode trincar ao abrir', diasRetirada: 90 })[1]!, /Tela pode trincar ao abrir$/);
  assert.match(termoEntradaOs({ loja: 'Loja X', risco: null, diasRetirada: 90 })[1]!, /Todo reparo tem risco/);
  assert.match(termoEntradaOs({ loja: 'L', risco: null, diasRetirada: 90 })[3]!, /90 dias/);
});

test('transições da OS: iguais às da migração 0024; entregue não sai do quadro', async () => {
  const { readFileSync } = await import('node:fs');
  const { TRANSICOES_OS, STATUS_OS, podeMudarOs } = await import('./os.ts');
  const sql = readFileSync(new URL('../../db/migrations/0024_os_quadro.sql', import.meta.url), 'utf8');
  const bloco = /-- transicoes_os:inicio([\s\S]*?)-- transicoes_os:fim/.exec(sql);
  assert.ok(bloco);
  const doBanco = new Set([...(bloco[1] ?? '').matchAll(/\('(\w+)',\s*'(\w+)'\)/g)].map((m) => `${m[1]}>${m[2]}`));
  const doCodigo = new Set(STATUS_OS.flatMap((de) => TRANSICOES_OS[de].map((para) => `${de}>${para}`)));
  assert.deepEqual([...doBanco].sort(), [...doCodigo].sort());
  assert.equal(STATUS_OS.some((s) => podeMudarOs(s, 'entregue')), false);
  assert.deepEqual(TRANSICOES_OS.entregue, []);
  // cancelada só pela função do banco, e não sai de lá
  assert.equal(STATUS_OS.some((s) => podeMudarOs(s, 'cancelada')), false);
  assert.deepEqual(TRANSICOES_OS.cancelada, []);
});

test('cancelar OS: antes de entregar, sem sinal guardado, com motivo', async () => {
  const { bloqueioDoCancelamento, lerMotivoCancelamento, osEncerrada } = await import('./os.ts');
  assert.equal(bloqueioDoCancelamento('orcamento', false), null);
  assert.equal(bloqueioDoCancelamento('pronto', false), null);
  assert.equal(bloqueioDoCancelamento('sem_conserto', false), null);
  assert.match(bloqueioDoCancelamento('em_reparo', true)!, /Devolva o sinal/);
  assert.match(bloqueioDoCancelamento('entregue', false)!, /garantia/);
  assert.match(bloqueioDoCancelamento('cancelada', false)!, /já foi cancelada/);
  assert.equal(lerMotivoCancelamento('  Aberta   em duplicidade '), 'Aberta em duplicidade');
  assert.throws(() => lerMotivoCancelamento('   '), (e: unknown) => e instanceof Error && /Diga por que/.test(e.message));
  assert.throws(() => lerMotivoCancelamento('x'.repeat(301)));
  assert.deepEqual([osEncerrada('entregue'), osEncerrada('cancelada'), osEncerrada('pronto')], [true, true, false]);
});

test('quadro em 4 colunas: aguardando peça fica em Em reparo; encerradas e sem conserto fora', async () => {
  const { colunaDaOs, COLUNAS_QUADRO, STATUS_OS } = await import('./os.ts');
  assert.deepEqual(COLUNAS_QUADRO.map((c) => c.titulo), ['Recebido', 'Orçamento', 'Em reparo', 'Pronto']);
  assert.equal(colunaDaOs('orcamento'), 'recebido');
  assert.equal(colunaDaOs('aguardando_aprovacao'), 'orcamento');
  assert.equal(colunaDaOs('aguardando_peca'), 'reparo');
  assert.equal(colunaDaOs('em_reparo'), 'reparo');
  assert.equal(colunaDaOs('pronto'), 'pronto');
  for (const s of ['entregue', 'sem_conserto', 'cancelada'] as const) assert.equal(colunaDaOs(s), null);
  // cada situação em no máximo uma coluna
  for (const s of STATUS_OS) assert.ok(COLUNAS_QUADRO.filter((c) => (c.status as readonly string[]).includes(s)).length <= 1);
});

test('prazo no cartão do quadro: aprovação parada, peça, entrega hoje e atrasada', async () => {
  const { prazoDaOs } = await import('./os.ts');
  const hoje = '2026-12-03';
  assert.deepEqual(prazoDaOs({ status: 'aguardando_aprovacao', previsao: null, desde: hoje }, hoje), { texto: 'Aguardando cliente desde hoje', tom: 'neutro' });
  assert.deepEqual(prazoDaOs({ status: 'aguardando_aprovacao', previsao: null, desde: '2026-12-02' }, hoje), { texto: 'Aguardando cliente há 1 dia', tom: 'atencao' });
  assert.deepEqual(prazoDaOs({ status: 'aguardando_aprovacao', previsao: null, desde: '2026-11-30' }, hoje), { texto: 'Aguardando cliente há 3 dias', tom: 'alerta' });
  assert.equal(prazoDaOs({ status: 'aguardando_peca', previsao: null, desde: '2026-11-28' }, hoje).texto, 'Aguardando peça há 5 dias');
  assert.deepEqual(prazoDaOs({ status: 'em_reparo', previsao: hoje, desde: hoje }, hoje), { texto: 'Entrega hoje', tom: 'ok' });
  assert.equal(prazoDaOs({ status: 'em_reparo', previsao: '2026-12-04', desde: hoje }, hoje).texto, 'Entrega amanhã');
  assert.equal(prazoDaOs({ status: 'orcamento', previsao: '2027-01-10', desde: hoje }, hoje).texto, 'Entrega 10/01');
  assert.deepEqual(prazoDaOs({ status: 'em_reparo', previsao: '2026-11-29', desde: hoje }, hoje), { texto: 'Atrasada desde 29/11', tom: 'alerta' });
  assert.equal(prazoDaOs({ status: 'orcamento', previsao: null, desde: hoje }, hoje).texto, 'Fazer o orçamento');
  assert.deepEqual(prazoDaOs({ status: 'pronto', previsao: null, desde: hoje }, hoje), { texto: 'Pronto · avisar cliente', tom: 'ok' });
  assert.equal(prazoDaOs({ status: 'pronto', previsao: null, desde: '2026-11-20' }, hoje).tom, 'alerta');
});

test('etapa seguinte no painel: só avança direto peça chegou e reparo pronto', async () => {
  const { etapaSeguinteOs, podeMudarOs } = await import('./os.ts');
  assert.deepEqual(etapaSeguinteOs('em_reparo'), { tipo: 'mover', para: 'pronto', rotulo: 'Reparo pronto' });
  assert.equal(etapaSeguinteOs('aguardando_peca')?.tipo, 'mover');
  assert.equal(etapaSeguinteOs('orcamento')?.tipo, 'ficha');
  assert.equal(etapaSeguinteOs('pronto')?.rotulo, 'Entregar');
  assert.equal(etapaSeguinteOs('entregue'), null);
  for (const s of ['aguardando_peca', 'em_reparo'] as const) {
    const e = etapaSeguinteOs(s);
    assert.ok(e?.tipo === 'mover' && podeMudarOs(s, e.para));
  }
});

test('outra etapa: sem repetir a próxima nem pular o envio do orçamento', async () => {
  const { mudancasOsNaTela, outrasEtapasOs } = await import('./os.ts');
  assert.deepEqual(outrasEtapasOs('orcamento'), ['em_reparo', 'sem_conserto']);
  assert.deepEqual(outrasEtapasOs('aguardando_aprovacao'), ['orcamento', 'aguardando_peca', 'em_reparo', 'sem_conserto']);
  assert.deepEqual(outrasEtapasOs('aguardando_peca'), ['sem_conserto']);
  assert.deepEqual(outrasEtapasOs('em_reparo'), ['aguardando_peca', 'sem_conserto']);
  assert.deepEqual(outrasEtapasOs('pronto'), ['em_reparo']);
  assert.deepEqual(outrasEtapasOs('entregue'), []);
  assert.deepEqual(mudancasOsNaTela('em_reparo'), ['aguardando_peca', 'pronto', 'sem_conserto']);
});

test('mudança sem volta pergunta antes e não oferece Desfazer; um toque sempre se desfaz', async () => {
  const { etapaSeguinteOs, mudancasOsNaTela, perguntaAntesDeMudarOs, podeDesfazerOs, STATUS_OS } = await import('./os.ts');
  for (const de of STATUS_OS) {
    for (const para of mudancasOsNaTela(de)) {
      // toda mudança da tela pergunta antes ou pode ser desfeita, nunca nenhuma das duas
      assert.notEqual(perguntaAntesDeMudarOs(de, para, 'OS 000001') !== null, podeDesfazerOs(de, para), `${de} → ${para}`);
    }
    const e = etapaSeguinteOs(de);
    if (e?.tipo === 'mover') assert.ok(podeDesfazerOs(de, e.para));
  }
  assert.match(perguntaAntesDeMudarOs('aguardando_aprovacao', 'em_reparo', 'OS 000001')!.texto, /gravado como aprovado/);
  // o banco apaga o envio ao voltar para Orçamento: desfazer não traria o link de volta
  assert.equal(podeDesfazerOs('aguardando_aprovacao', 'orcamento'), false);
  assert.equal(perguntaAntesDeMudarOs('entregue', 'pronto', 'OS 000001'), null);
});

test('checklist em pílulas: toque gira entre os 3 estados; resumo só do testado', async () => {
  const { proximoEstadoChecklist, resumoChecklistOs } = await import('./os.ts');
  assert.equal(proximoEstadoChecklist('nao_testado'), 'ok');
  assert.equal(proximoEstadoChecklist('ok'), 'problema');
  assert.equal(proximoEstadoChecklist('problema'), 'nao_testado');
  const c = lerChecklistOs({ liga: 'ok', carcaca: 'problema', botoes: 'ok' });
  assert.equal(resumoChecklistOs(c), 'Liga: ok · Botões: ok · Carcaça sem amassado: problema');
  assert.equal(resumoChecklistOs(lerChecklistOs({})), 'Nada testado na entrada.');
});

test('risco do reparo: pílulas e texto livre viram o texto do comprovante', async () => {
  const { montarRiscoOs } = await import('./os.ts');
  assert.equal(montarRiscoOs([], ''), null);
  assert.equal(montarRiscoOs(['Pode perder True Tone'], ''), 'Pode perder True Tone.');
  assert.equal(montarRiscoOs(['Oxidação: pode piorar', 'Pode perder Face ID'], 'Placa já foi mexida'), 'Pode perder Face ID. Oxidação: pode piorar. Placa já foi mexida.');
  // "Sem risco" não combina com os outros; pílula desconhecida some
  assert.equal(montarRiscoOs(['Sem risco', 'Aparelho já aberto antes', 'Inventada'], ''), 'Aparelho já aberto antes.');
  assert.equal(montarRiscoOs(['Sem risco'], ''), 'Sem risco.');
  assert.ok(montarRiscoOs([], 'x'.repeat(800))!.length <= 500);
});
