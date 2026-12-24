'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { ErroDominio, formatarReais, hojeNoFuso, lerAjuste, lerBaixa, lerPercentual, lerReais, pode, type Repeticao } from '@gestorcell/core';
import { contexto, exigirPermissao } from '@/lib/auth/sessao.ts';
import { comEmpresa, ErroBancoInesperado } from '@/lib/db/index.ts';
import { baixarConta, cancelarConta, criarContas, editarConta, faltaDaConta } from './dados.ts';
import { ajustarSaldo, criarContaFinanceira, definirContasPadrao, mudarAtivaConta, transferir, type TipoConta } from './contas.ts';
import { enderecoContaLancada } from './filtros.ts';
import { buscarClientesCrediario, definirLimite, limiteNaVenda, receberParcela, salvarConfigCrediario, type LimiteNaVenda } from './crediario.ts';

export interface EstadoConta { ok?: string; erro?: string }

function mensagem(e: unknown): string {
  if (e instanceof ErroDominio) return e.message;
  if (e instanceof ErroBancoInesperado) { console.error(e.cause); return e.message; }
  throw e;
}
const txt = (f: FormData, k: string) => String(f.get(k) ?? '');

export async function criarContaAcao(_a: EstadoConta, f: FormData): Promise<EstadoConta> {
  const s = await exigirPermissao('financeiro.editar');
  const tipo = txt(f, 'tipo') === 'receber' ? 'receber' : 'pagar';
  try {
    const vezes = Number(txt(f, 'vezes') || '0');
    const rep = txt(f, 'repeticao');
    const repeticao: Repeticao = rep === 'parcelas' ? { tipo: 'parcelas', vezes } : rep === 'mensal' ? { tipo: 'mensal', vezes } : { tipo: 'unica' };
    const natureza = txt(f, 'natureza');
    if (!txt(f, 'valor').trim()) throw new ErroDominio('VALOR_INVALIDO', 'Informe o valor.');
    await comEmpresa(contexto(s), (tx) => criarContas(tx, {
      tipo, descricao: txt(f, 'descricao'),
      categoria: txt(f, 'categoria').replace(/\s+/g, ' ').trim().slice(0, 60) || null,
      natureza: natureza === 'fixa' || natureza === 'variavel' ? natureza : null,
      valor: lerReais(txt(f, 'valor')), vencimento: txt(f, 'vencimento'), repeticao,
      observacao: txt(f, 'observacao').trim().slice(0, 300) || null,
      pessoa: { id: txt(f, 'pessoaId'), nome: txt(f, 'pessoa') },
    }, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  } catch (e) {
    return { erro: mensagem(e) };
  }
  revalidatePath('/financeiro');
  redirect(enderecoContaLancada(tipo, txt(f, 'vencimento'), hojeNoFuso()));
}

/** Volta para a lista do Financeiro com o aviso no endereço (só endereços da própria tela). */
function voltarAoFinanceiro(f: FormData, aviso: string): never {
  const v = txt(f, 'voltar');
  const base = /^\/financeiro\?[\w=&%.+-]*$/.test(v) ? v : '/financeiro?';
  const u = new URLSearchParams(base.slice('/financeiro?'.length));
  u.delete('baixar'); u.delete('editar'); u.delete('editada'); u.delete('quitada'); u.delete('cancelada'); u.delete('criada');
  u.set(aviso, '1');
  redirect(`/financeiro?${u}`);
}

export async function baixarContaAcao(_a: EstadoConta, f: FormData): Promise<EstadoConta> {
  const s = await exigirPermissao('financeiro.editar');
  let quitado: boolean;
  try {
    const id = txt(f, 'id');
    const data = txt(f, 'data') || hojeNoFuso();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) throw new ErroDominio('BAIXA_DATA', 'Data da baixa inválida.');
    quitado = await comEmpresa(contexto(s), async (tx) => {
      const valor = lerBaixa(txt(f, 'valor'), await faltaDaConta(tx, id));
      return baixarConta(tx, id, valor, data, txt(f, 'observacao').trim(), txt(f, 'conta'));
    });
    revalidatePath('/financeiro');
  } catch (e) {
    return { erro: mensagem(e) };
  }
  if (!quitado) return { ok: 'Baixa parcial registrada.' };
  // quitada, a conta sai da lista e o formulário vai junto: o aviso vai no endereço
  voltarAoFinanceiro(f, 'quitada');
}

export async function cancelarContaAcao(_a: EstadoConta, f: FormData): Promise<EstadoConta> {
  const s = await exigirPermissao('financeiro.editar');
  try {
    await comEmpresa(contexto(s), (tx) => cancelarConta(tx, txt(f, 'id')));
  } catch (e) {
    return { erro: mensagem(e) };
  }
  revalidatePath('/financeiro');
  voltarAoFinanceiro(f, 'cancelada');
}

export async function editarContaAcao(_a: EstadoConta, f: FormData): Promise<EstadoConta> {
  const s = await exigirPermissao('financeiro.editar');
  let mudou: number;
  try {
    // campo travado nem aparece no formulário: o que não veio não muda
    const campo = (k: string) => (f.has(k) ? txt(f, k) : undefined);
    mudou = await comEmpresa(contexto(s), (tx) => editarConta(tx, txt(f, 'id'), {
      descricao: campo('descricao'), valor: campo('valor'), vencimento: campo('vencimento'), categoria: campo('categoria'),
      natureza: campo('natureza'), observacao: campo('observacao'),
      pessoa: f.has('pessoa') ? { id: txt(f, 'pessoaId'), nome: txt(f, 'pessoa') } : undefined,
    }, f.get('alcance') === 'proximas', { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  } catch (e) {
    return { erro: mensagem(e) };
  }
  if (!mudou) return { ok: 'Nada mudou.' };
  revalidatePath('/financeiro');
  voltarAoFinanceiro(f, 'editada');
}

export async function criarContaFinanceiraAcao(_a: EstadoConta, f: FormData): Promise<EstadoConta> {
  const s = await exigirPermissao('financeiro.editar');
  try {
    const tipo = (['caixa', 'banco', 'maquininha'] as const).find((t) => t === txt(f, 'tipo')) ?? 'banco';
    const saldoTexto = txt(f, 'saldo').trim();
    await comEmpresa(contexto(s), (tx) => criarContaFinanceira(tx, txt(f, 'nome'), tipo as TipoConta, saldoTexto ? lerReais(saldoTexto) : 0));
  } catch (e) {
    return { erro: mensagem(e) };
  }
  revalidatePath('/financeiro/contas');
  return { ok: 'Conta criada.' };
}

export async function transferirAcao(_a: EstadoConta, f: FormData): Promise<EstadoConta> {
  const s = await exigirPermissao('financeiro.editar');
  try {
    if (!txt(f, 'valor').trim()) throw new ErroDominio('TRANSFERENCIA_VALOR', 'Informe o valor.');
    const data = txt(f, 'data') || hojeNoFuso();
    await comEmpresa(contexto(s), (tx) => transferir(tx, txt(f, 'de'), txt(f, 'para'), lerReais(txt(f, 'valor')), data, txt(f, 'descricao').trim()));
  } catch (e) {
    return { erro: mensagem(e) };
  }
  revalidatePath('/financeiro/contas');
  return { ok: 'Transferência registrada.' };
}

export async function ajustarSaldoAcao(_a: EstadoConta, f: FormData): Promise<EstadoConta> {
  const s = await exigirPermissao('financeiro.editar');
  try {
    const valor = lerAjuste(txt(f, 'sentido'), txt(f, 'valor'));
    const data = txt(f, 'data') || hojeNoFuso();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) throw new ErroDominio('AJUSTE_DATA', 'Data do ajuste inválida.');
    await comEmpresa(contexto(s), (tx) => ajustarSaldo(tx, txt(f, 'conta'), valor, data, txt(f, 'motivo')));
  } catch (e) {
    return { erro: mensagem(e) };
  }
  revalidatePath('/financeiro/contas');
  return { ok: 'Saldo ajustado.' };
}

export async function contasPadraoAcao(_a: EstadoConta, f: FormData): Promise<EstadoConta> {
  const s = await exigirPermissao('financeiro.editar');
  try {
    await comEmpresa(contexto(s), (tx) => definirContasPadrao(tx, txt(f, 'dinheiro'), txt(f, 'pix')));
  } catch (e) {
    return { erro: mensagem(e) };
  }
  revalidatePath('/financeiro/contas');
  return { ok: 'Contas do caixa salvas.' };
}

export async function ativarContaAcao(_a: EstadoConta, f: FormData): Promise<EstadoConta> {
  const s = await exigirPermissao('financeiro.editar');
  try {
    await comEmpresa(contexto(s), (tx) => mudarAtivaConta(tx, txt(f, 'id'), txt(f, 'ativa') === 'sim'));
  } catch (e) {
    return { erro: mensagem(e) };
  }
  revalidatePath('/financeiro/contas');
  return { ok: 'Conta atualizada.' };
}

export async function buscarClientesCrediarioAcao(texto: string): Promise<{ id: string; nome: string; whatsapp: string | null; limite: number | null }[]> {
  const s = await exigirPermissao('financeiro.editar');
  return comEmpresa(contexto(s), (tx) => buscarClientesCrediario(tx, String(texto ?? '')));
}

export async function definirLimiteAcao(_a: EstadoConta, f: FormData): Promise<EstadoConta> {
  const s = await exigirPermissao('financeiro.editar');
  try {
    const t = txt(f, 'limite').trim();
    const limite = t ? lerReais(t) : null;
    if (limite !== null && limite < 0) throw new ErroDominio('LIMITE_INVALIDO', 'O limite não pode ser negativo.');
    await comEmpresa(contexto(s), (tx) => definirLimite(tx, txt(f, 'clienteId'), limite, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  } catch (e) {
    return { erro: mensagem(e) };
  }
  revalidatePath('/financeiro/crediario');
  return { ok: 'Limite salvo.' };
}

export type RespostaLimite = { ok: true; limite: LimiteNaVenda } | { ok: false; erro: string };

/** Vender: o limite do cliente assim que a pessoa escolhe Crediário. */
export async function limiteNaVendaAcao(clienteId: string): Promise<RespostaLimite> {
  const s = await exigirPermissao('venda.criar');
  try {
    return { ok: true, limite: await comEmpresa(contexto(s), (tx) => limiteNaVenda(tx, String(clienteId ?? ''), pode(s.permissoes, 'financeiro.editar'))) };
  } catch (e) {
    return { ok: false, erro: mensagem(e) };
  }
}

/** Vender: define o limite sem sair da venda. A mesma permissão e o mesmo registro do Financeiro. */
export async function definirLimiteNaVendaAcao(clienteId: string, texto: string): Promise<RespostaLimite> {
  const s = await exigirPermissao('financeiro.editar');
  try {
    const t = String(texto ?? '').trim();
    const valor = t ? lerReais(t) : 0;
    if (valor <= 0) throw new ErroDominio('LIMITE_INVALIDO', 'Informe um limite maior que zero.');
    const id = String(clienteId ?? '');
    const limite = await comEmpresa(contexto(s), async (tx) => {
      await definirLimite(tx, id, valor, { empresaId: s.empresaId, usuarioId: s.usuarioId });
      return limiteNaVenda(tx, id, true);
    });
    return { ok: true, limite };
  } catch (e) {
    return { ok: false, erro: mensagem(e) };
  }
}

export async function receberParcelaAcao(_a: EstadoConta, f: FormData): Promise<EstadoConta> {
  const s = await exigirPermissao('financeiro.editar');
  let quitada: { clienteId: string | null; encargos: number };
  try {
    const data = txt(f, 'data') || hojeNoFuso();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) throw new ErroDominio('BAIXA_DATA', 'Data inválida.');
    const r = await comEmpresa(contexto(s), (tx) => receberParcela(tx, txt(f, 'id'), {
      valorTexto: txt(f, 'valor'), data, cobrarEncargos: f.get('encargos') === 'sim',
      destino: txt(f, 'destino') === 'caixa:pix' ? { caixa: 'pix' } : txt(f, 'destino').startsWith('conta:') ? { contaId: txt(f, 'destino').slice(6) } : { caixa: 'dinheiro' },
    }, { empresaId: s.empresaId }));
    revalidatePath('/financeiro/crediario');
    revalidatePath('/financeiro');
    if (!r.quitado) return { ok: `Pagamento parcial registrado${r.encargos ? ` (com ${formatarReais(r.encargos)} de multa e juros)` : ''}.` };
    quitada = { clienteId: r.clienteId, encargos: r.encargos };
  } catch (e) {
    return { erro: mensagem(e) };
  }
  // quitada, a parcela sai do formulário: o aviso vai no endereço
  redirect(`/financeiro/crediario?${new URLSearchParams({ ...(quitada.clienteId ? { cliente: quitada.clienteId } : {}), quitada: String(quitada.encargos) })}#ficha`);
}

export async function configCrediarioAcao(_a: EstadoConta, f: FormData): Promise<EstadoConta> {
  const s = await exigirPermissao('config.loja');
  try {
    const multa = txt(f, 'multa').trim() ? lerPercentual(txt(f, 'multa'), 'multa') : 0;
    const juros = txt(f, 'juros').trim() ? lerPercentual(txt(f, 'juros'), 'juros') : 0;
    if (multa > 200) throw new ErroDominio('MULTA_ALTA', 'A multa de atraso vai até 2% (Código de Defesa do Consumidor).');
    if (juros > 1000) throw new ErroDominio('JUROS_ALTO', 'Juros até 10% ao mês.');
    await comEmpresa(contexto(s), (tx) => salvarConfigCrediario(tx, { multaBps: multa, jurosMesBps: juros }));
  } catch (e) {
    return { erro: mensagem(e) };
  }
  revalidatePath('/financeiro/crediario');
  return { ok: 'Multa e juros salvos.' };
}
