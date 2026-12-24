// Crediário: parcelas em aberto, limites por cliente e recebimento com encargos.
import { encargosAtraso, ErroDominio, lerBaixa, limiteDisponivel, type Centavos } from '@gestorcell/core';
import type { Transacao } from '../db/acesso.ts';
import { escaparLike } from '../estoque/filtros.ts';
import { baixarConta, receberNoCaixa } from './dados.ts';
import type { ParcelaFicha } from './crediario-regras.ts';

const UUID = /^[0-9a-f-]{36}$/i;

export interface ConfigCrediario { multaBps: number; jurosMesBps: number }

export async function configCrediario(tx: Transacao): Promise<ConfigCrediario> {
  const [c] = await tx<ConfigCrediario[]>`select crediario_multa_bps as "multaBps", crediario_juros_mes_bps as "jurosMesBps" from empresa`;
  return c ?? { multaBps: 200, jurosMesBps: 100 };
}

export async function salvarConfigCrediario(tx: Transacao, c: ConfigCrediario): Promise<void> {
  await tx`update empresa set crediario_multa_bps = ${c.multaBps}, crediario_juros_mes_bps = ${c.jurosMesBps}`;
}

export interface ParcelaAberta { id: string; descricao: string; parcela: number | null; parcelas: number | null; vencimento: string; valor: Centavos; valorPago: Centavos }
export interface ClienteDevendo { id: string; nome: string; whatsapp: string | null; limite: Centavos | null; devendo: Centavos; parcelas: ParcelaAberta[] }

export async function crediarioEmAberto(tx: Transacao): Promise<ClienteDevendo[]> {
  const linhas = await tx<(ParcelaAberta & { clienteId: string; nome: string; whatsapp: string | null; limite: number | null })[]>`
    select l.id, l.descricao, l.parcela, l.parcelas, to_char(l.vencimento, 'YYYY-MM-DD') as vencimento, l.valor::int as valor, l.valor_pago::int as "valorPago",
           p.id as "clienteId", p.nome, p.whatsapp, p.limite_crediario::int as limite
      from lancamento l join pessoa p on p.empresa_id = l.empresa_id and p.id = l.pessoa_id
     where l.crediario and l.pago_em is null and l.cancelado_em is null
     order by p.nome, l.vencimento, l.parcela limit 500`;
  const porCliente = new Map<string, ClienteDevendo>();
  for (const { clienteId, nome, whatsapp, limite, ...parcela } of linhas) {
    const c = porCliente.get(clienteId) ?? { id: clienteId, nome, whatsapp, limite, devendo: 0, parcelas: [] };
    c.parcelas.push(parcela);
    c.devendo += parcela.valor - parcela.valorPago;
    porCliente.set(clienteId, c);
  }
  return [...porCliente.values()].sort((a, b) => (a.parcelas[0]!.vencimento < b.parcelas[0]!.vencimento ? -1 : 1));
}

/** Recebido no mês (protótipo: "Recebido no mês"): pagamentos de parcelas do crediário com data no mês de hoje. */
export async function recebidoNoMes(tx: Transacao, hoje: string): Promise<{ valor: Centavos; parcelas: number }> {
  const [r] = await tx<{ valor: number; parcelas: number }[]>`
    select coalesce(sum(b.valor), 0)::bigint::int as valor, count(distinct b.lancamento_id)::int as parcelas
      from lancamento_baixa b join lancamento l on l.empresa_id = b.empresa_id and l.id = b.lancamento_id
     where l.crediario and date_trunc('month', b.data) = date_trunc('month', ${hoje}::date)`;
  return r ?? { valor: 0, parcelas: 0 };
}

export interface FichaCrediario { id: string; nome: string; whatsapp: string | null; limite: Centavos | null; parcelas: ParcelaFicha[] }

/** Cliente escolhido na tela: todas as parcelas de crediário não canceladas (as pagas também), com a venda e os itens. */
export async function fichaCrediario(tx: Transacao, clienteId: string): Promise<FichaCrediario | null> {
  if (!UUID.test(clienteId)) return null;
  const [c] = await tx<{ id: string; nome: string; whatsapp: string | null; limite: number | null }[]>`
    select id, nome, whatsapp, limite_crediario::int as limite from pessoa where id = ${clienteId}`;
  if (!c) return null;
  const parcelas = await tx<ParcelaFicha[]>`
    select l.id, l.descricao, l.parcela, l.parcelas, to_char(l.vencimento, 'YYYY-MM-DD') as vencimento, l.valor::int as valor,
           l.valor_pago::int as "valorPago", to_char(l.pago_em, 'YYYY-MM-DD') as "pagoEm", l.grupo_id as "grupoId", l.origem,
           v.id as "vendaId", v.numero::int as "vendaNumero",
           (select string_agg(i.descricao, ', ' order by i.id) from venda_item i where i.empresa_id = v.empresa_id and i.venda_id = v.id) as itens
      from lancamento l
      left join venda v on l.origem = 'venda' and v.empresa_id = l.empresa_id and v.id = l.origem_id
     where l.crediario and l.pessoa_id = ${clienteId} and l.cancelado_em is null
     order by l.vencimento, l.parcela limit 300`;
  return { ...c, parcelas: [...parcelas] };
}

export interface ClienteComLimite { id: string; nome: string; limite: Centavos; devendo: Centavos; disponivel: Centavos }

export async function clientesComLimite(tx: Transacao): Promise<ClienteComLimite[]> {
  const linhas = await tx<{ id: string; nome: string; limite: number; devendo: number }[]>`
    select p.id, p.nome, p.limite_crediario::int as limite,
           coalesce((select sum(l.valor - l.valor_pago) from lancamento l where l.empresa_id = p.empresa_id and l.pessoa_id = p.id
                      and l.crediario and l.pago_em is null and l.cancelado_em is null), 0)::bigint::int as devendo
      from pessoa p where p.limite_crediario is not null order by lower(p.nome) limit 300`;
  return linhas.map((c) => ({ ...c, disponivel: limiteDisponivel(c.limite, c.devendo) }));
}

export async function buscarClientesCrediario(tx: Transacao, texto: string): Promise<{ id: string; nome: string; whatsapp: string | null; limite: number | null }[]> {
  const t = texto.trim().slice(0, 80);
  if (t.length < 2) return [];
  const digitos = t.replace(/\D/g, '');
  const linhas = await tx<{ id: string; nome: string; whatsapp: string | null; limite: number | null }[]>`
    select id, nome, whatsapp, limite_crediario::int as limite from pessoa
     where eh_cliente and (nome ilike ${`%${escaparLike(t)}%`} or (length(${digitos}) >= 4 and whatsapp like ${`%${digitos}%`}))
     order by lower(nome) limit 10`;
  return [...linhas];
}

export async function definirLimite(tx: Transacao, clienteId: string, limite: Centavos | null, q: { empresaId: string; usuarioId: string }): Promise<void> {
  if (!UUID.test(clienteId)) throw new ErroDominio('CLIENTE_NAO_ENCONTRADO', 'Escolha o cliente na busca.');
  const r = await tx`update pessoa set limite_crediario = ${limite} where id = ${clienteId} and eh_cliente`;
  if (r.count === 0) throw new ErroDominio('CLIENTE_NAO_ENCONTRADO', 'Escolha o cliente na busca.');
  await tx`insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
           values (${q.empresaId}, ${q.usuarioId}, 'limite_crediario', 'pessoa', ${clienteId}, ${tx.json({ limite })})`;
}

/** Limite do cliente na venda. `valores` (limite e dívida) só vai para quem pode definir o limite. */
export interface LimiteNaVenda { disponivel: Centavos | null; valores: { limite: Centavos | null; devendo: Centavos } | null }

export async function limiteNaVenda(tx: Transacao, clienteId: string, podeDefinir: boolean): Promise<LimiteNaVenda> {
  if (!UUID.test(clienteId)) throw new ErroDominio('CLIENTE_NAO_ENCONTRADO', 'Escolha o cliente na busca.');
  const [c] = await tx<{ limite: number | null; devendo: number }[]>`
    select p.limite_crediario::int as limite,
           coalesce((select sum(l.valor - l.valor_pago) from lancamento l where l.empresa_id = p.empresa_id and l.pessoa_id = p.id
                      and l.crediario and l.pago_em is null and l.cancelado_em is null), 0)::bigint::int as devendo
      from pessoa p where p.id = ${clienteId} and p.eh_cliente`;
  if (!c) throw new ErroDominio('CLIENTE_NAO_ENCONTRADO', 'Escolha o cliente na busca.');
  return {
    disponivel: c.limite === null ? null : limiteDisponivel(c.limite, c.devendo),
    valores: podeDefinir ? { limite: c.limite, devendo: c.devendo } : null,
  };
}

/**
 * Recebe uma parcela (total ou parcial) na conta escolhida. Se estiver
 * atrasada e a loja cobrar, a multa e os juros entram como uma receita à
 * parte, já recebida na mesma conta.
 */
export async function receberParcela(
  tx: Transacao, id: string, d: { valorTexto: string; data: string; destino: { caixa: 'dinheiro' | 'pix' } | { contaId: string }; cobrarEncargos: boolean }, q: { empresaId: string },
): Promise<{ quitado: boolean; encargos: Centavos; clienteId: string | null }> {
  if (!UUID.test(id)) throw new ErroDominio('LANCAMENTO_NAO_ENCONTRADO', 'Parcela não encontrada.');
  const [l] = await tx<{ falta: number; vencimento: string; descricao: string; pessoaId: string | null; crediario: boolean }[]>`
    select (valor - valor_pago)::int as falta, to_char(vencimento, 'YYYY-MM-DD') as vencimento, descricao, pessoa_id as "pessoaId", crediario
      from lancamento where id = ${id} and pago_em is null and cancelado_em is null`;
  if (!l || !l.crediario) throw new ErroDominio('LANCAMENTO_NAO_ENCONTRADO', 'Parcela não encontrada ou já paga.');
  const valor = lerBaixa(d.valorTexto, l.falta);
  let encargos = 0;
  if (d.cobrarEncargos) {
    const cfg = await configCrediario(tx);
    encargos = encargosAtraso({ falta: valor, vencimento: l.vencimento, hoje: d.data, multaBps: cfg.multaBps, jurosMesBps: cfg.jurosMesBps }).total;
  }
  if (encargos > 0) {
    const [j] = await tx<{ id: string }[]>`
      insert into lancamento (empresa_id, tipo, descricao, pessoa_id, valor, vencimento, origem, categoria, natureza)
      values (${q.empresaId}, 'receber', ${`Multa e juros · ${l.descricao}`.slice(0, 200)}, ${l.pessoaId}, ${encargos}, ${d.data}, 'manual', 'Multa e juros', 'variavel')
      returning id`;
    if ('caixa' in d.destino) await receberNoCaixa(tx, j!.id, encargos, d.destino.caixa, 'Atraso do crediário');
    else await baixarConta(tx, j!.id, encargos, d.data, 'Atraso do crediário', d.destino.contaId);
  }
  const quitado = 'caixa' in d.destino ? await receberNoCaixa(tx, id, valor, d.destino.caixa, '') : await baixarConta(tx, id, valor, d.data, '', d.destino.contaId);
  return { quitado, encargos, clienteId: l.pessoaId };
}
