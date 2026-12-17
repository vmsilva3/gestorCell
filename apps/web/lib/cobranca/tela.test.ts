import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diaMes, faixaAssinatura, recadoDaVolta, telaAssinatura, type AssinaturaParaTela } from './tela.ts';

const HOJE = '2026-12-16';
const base: AssinaturaParaTela = { situacao: 'em_teste', testeAte: '2026-12-22', atrasadaDesde: null, stripeAssinatura: null };
const tela = (a: Partial<AssinaturaParaTela>, hoje = HOJE) => telaAssinatura({ ...base, ...a }, hoje);

test('diaMes mostra dia e mês', () => {
  assert.equal(diaMes('2026-01-05'), '05/01');
});

test('no teste sem cartão: dias que faltam e botão de assinar', () => {
  const t = tela({});
  assert.equal(t.titulo, 'Faltam 6 dias de teste');
  assert.equal(t.botao, 'assinar');
  assert.match(t.texto ?? '', /vai até 22\/12/);
  assert.match(t.texto ?? '', /só acontece quando o teste acabar/);
  assert.equal(t.aviso, null);
  assert.equal(t.preco, true);
});

test('teste acabando: amanhã e hoje avisam que a cobrança é na hora', () => {
  const amanha = tela({ testeAte: '2026-12-17' });
  assert.equal(amanha.titulo, 'Seu teste acaba amanhã');
  assert.equal(amanha.aviso?.tom, 'atencao');
  assert.match(amanha.texto ?? '', /na hora em que você assina/);
  assert.equal(tela({ testeAte: HOJE }).titulo, 'Seu teste acaba hoje');
  // com 2 dias ainda dá para deixar a cobrança para o fim do teste
  assert.equal(tela({ testeAte: '2026-12-18' }).titulo, 'Faltam 2 dias de teste');
});

test('teste que passou sem cartão, ou sem_assinatura: só ver e exportar, com assinar', () => {
  for (const t of [tela({ testeAte: '2026-12-15' }), tela({ situacao: 'sem_assinatura' })]) {
    assert.equal(t.titulo, 'O teste grátis acabou');
    assert.equal(t.selo.texto, 'Só ver e exportar');
    assert.equal(t.botao, 'assinar');
    assert.equal(t.aviso?.tom, 'erro');
  }
});

test('no teste com cartão: tudo certo e gerenciar pagamento (até depois do fim, esperando o aviso)', () => {
  const t = tela({ stripeAssinatura: 'sub_1' });
  assert.equal(t.titulo, 'Tudo certo para continuar');
  assert.equal(t.botao, 'gerenciar');
  assert.match(t.texto ?? '', /R\$\s?59,90/);
  assert.equal(tela({ stripeAssinatura: 'sub_1', testeAte: '2026-12-10' }).botao, 'gerenciar');
});

test('ativa: em dia, com gerenciar', () => {
  const t = tela({ situacao: 'ativa', testeAte: null, stripeAssinatura: 'sub_1' });
  assert.equal(t.selo.texto, 'Em dia');
  assert.equal(t.botao, 'gerenciar');
});

test('atrasada: data limite é a véspera do dia em que trava, e depois só ver e exportar', () => {
  const t = tela({ situacao: 'atrasada', atrasadaDesde: HOJE, stripeAssinatura: 'sub_1' });
  assert.equal(t.titulo, 'O pagamento não passou');
  assert.equal(t.botao, 'atualizar_cartao');
  // falhou em 16/12: trava em 31/12 (15 dias), então o último dia é 30/12
  assert.match(t.aviso?.texto ?? '', /até 30\/12/);
  const travada = tela({ situacao: 'atrasada', atrasadaDesde: '2026-12-01', stripeAssinatura: 'sub_1' });
  assert.equal(travada.selo.texto, 'Só ver e exportar');
  assert.equal(travada.botao, 'atualizar_cartao');
});

test('cancelada: assinar de novo; cortesia: sem botão e sem preço', () => {
  assert.equal(tela({ situacao: 'cancelada', stripeAssinatura: 'sub_1' }).botao, 'assinar_de_novo');
  const c = tela({ situacao: 'cortesia', testeAte: null });
  assert.equal(c.botao, null);
  assert.equal(c.preco, false);
});

test('recado da volta da página de pagamento', () => {
  assert.equal(recadoDaVolta('ok')?.tom, 'ok');
  assert.match(recadoDaVolta('cancelada')?.texto ?? '', /Nada foi cobrado/);
  assert.equal(recadoDaVolta('xyz'), null);
  assert.equal(recadoDaVolta(undefined), null);
});

test('faixa no topo: fim do teste, só para quem não assinou', () => {
  assert.equal(faixaAssinatura(null, true), null);
  assert.equal(faixaAssinatura({ tipo: 'fim_do_teste', dias: 1, ate: '2026-12-17', assinou: true }, true), null);
  const f = faixaAssinatura({ tipo: 'fim_do_teste', dias: 2, ate: '2026-12-18', assinou: false }, true);
  assert.match(f?.texto ?? '', /acaba em 2 dias \(18\/12\)/);
  assert.equal(f?.tom, 'atencao');
  assert.equal(f?.link?.rotulo, 'Assinar');
  assert.match(faixaAssinatura({ tipo: 'fim_do_teste', dias: 0, ate: '2026-12-16', assinou: false }, true)?.texto ?? '', /acaba hoje/);
});

test('faixa no topo: quem não cuida da conta é orientado a avisar, sem link', () => {
  const f = faixaAssinatura({ tipo: 'so_leitura', motivo: 'teste_acabou' }, false);
  assert.equal(f?.link, null);
  assert.match(f?.texto ?? '', /Avise quem cuida da conta da loja\.$/);
});

test('faixa no topo: atraso e só leitura por motivo', () => {
  assert.match(faixaAssinatura({ tipo: 'pagamento_atrasado', diasParaTravar: 5 }, true)?.texto ?? '', /em até 5 dias/);
  assert.match(faixaAssinatura({ tipo: 'pagamento_atrasado', diasParaTravar: 1 }, true)?.texto ?? '', /até hoje/);
  assert.equal(faixaAssinatura({ tipo: 'so_leitura', motivo: 'atraso' }, true)?.link?.rotulo, 'Atualizar cartão');
  assert.equal(faixaAssinatura({ tipo: 'so_leitura', motivo: 'cancelada' }, true)?.link?.rotulo, 'Assinar de novo');
});
