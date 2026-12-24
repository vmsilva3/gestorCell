// Leitura de tudo o que a loja tem, para o "Exportar dados da loja" (B4).
// Roda dentro de `comEmpresa`: a RLS só deixa ver a empresa da sessão.
// Datas já saem em texto no horário de Brasília; a montagem das planilhas
// fica em `regras.ts`. A senha do aparelho da OS (senha_cifrada) não é lida.
import type { Transacao } from '../db/acesso.ts';
import type {
  AparelhoExp, CaixaExp, ClienteExp, ContaExp, CustoVendaExp, DadosExportacao, DevolucaoExp, ItemOsExp, ItemVendaExp, MovimentoCaixaExp,
  MovimentoContaExp, OsExp, PagamentoExp, ProdutoExp, ServicoExp, VendaExp,
} from './regras.ts';

export async function lerDadosExportacao(tx: Transacao): Promise<DadosExportacao> {
  const clientes = await tx<ClienteExp[]>`
    select p.nome, p.eh_cliente as "ehCliente", p.eh_fornecedor as "ehFornecedor", p.eh_fornecedor_conta as "ehFornecedorConta", p.tipo_pessoa as "tipoPessoa", p.documento, p.whatsapp,
           p.email, p.endereco, to_char(p.aniversario, 'DD/MM') as aniversario, p.origem, i.nome as "indicadoPor",
           p.limite_crediario as "limiteCrediario", p.observacao, p.exemplo,
           to_char(p.criado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY') as "criadoEm"
      from pessoa p
      left join pessoa i on i.empresa_id = p.empresa_id and i.id = p.indicado_por
     order by p.nome, p.criado_em`;

  const aparelhos = await tx<AparelhoExp[]>`
    select ma.nome as marca, m.nome as modelo, m.capacidade_gb as "capacidadeGb", m.cor, a.imei1, a.imei2, a.serial, a.condicao, a.bateria::int as bateria,
           a.status, a.custo, a.custo_extra as "custoExtra", a.preco, to_char(a.garantia_fim, 'DD/MM/YYYY') as "garantiaFim", a.etiquetas, a.marcadores,
           a.observacao, en.numero as "entradaNumero",
           (select count(*)::int from aparelho_foto f where f.empresa_id = a.empresa_id and f.item_id = a.id) as fotos,
           a.exemplo, to_char(a.criado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY') as "criadoEm"
      from item_serializado a
      left join modelo m on m.id = a.modelo_id
      left join marca ma on ma.id = m.marca_id
      left join entrada en on en.empresa_id = a.empresa_id and en.id = a.entrada_id
     order by a.criado_em, a.id`;

  const produtos = await tx<ProdutoExp[]>`
    select p.nome, p.categoria, p.grupo, p.codigo_barras as "codigoBarras", p.preco, p.custo_medio as "custoMedio",
           coalesce((select sum(s.quantidade)::int from produto_saldo s where s.empresa_id = p.empresa_id and s.produto_id = p.id), 0) as quantidade,
           p.estoque_minimo as "estoqueMinimo", p.ativo, p.exemplo
      from produto p
     order by p.nome`;

  const servicos = await tx<ServicoExp[]>`select nome, preco, ativo from servico order by nome`;

  const vendas = await tx<VendaExp[]>`
    select v.numero, to_char(v.criado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as data, v.status,
           c.nome as cliente, c.documento as "documentoCliente", u.nome as vendedor, v.subtotal, v.desconto,
           coalesce((select sum(t.valor)::bigint from venda_troca t where t.empresa_id = v.empresa_id and t.venda_id = v.id), 0) as troca,
           v.total, v.taxas, v.custo, v.observacao,
           to_char(v.cancelada_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as "canceladaEm", v.motivo_cancelamento as "motivoCancelamento"
      from venda v
      left join pessoa c on c.empresa_id = v.empresa_id and c.id = v.cliente_id
      left join usuario u on u.empresa_id = v.empresa_id and u.id = v.vendedor_id
     order by v.numero`;

  const itensVenda = await tx<ItemVendaExp[]>`
    select v.numero as venda, vi.descricao, coalesce(a.imei1, a.serial) as imei, vi.quantidade, vi.preco_unitario as "precoUnitario",
           vi.desconto, vi.total, vi.custo_unitario as "custoUnitario", to_char(vi.garantia_fim, 'DD/MM/YYYY') as "garantiaFim"
      from venda_item vi
      join venda v on v.empresa_id = vi.empresa_id and v.id = vi.venda_id
      left join item_serializado a on a.empresa_id = vi.empresa_id and a.id = vi.item_id
     order by v.numero, vi.id`;

  const custosVenda = await tx<CustoVendaExp[]>`
    select v.numero as venda, c.tipo, c.descricao, c.valor, l.descricao as conta, to_char(c.criado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as data
      from venda_custo c
      join venda v on v.empresa_id = c.empresa_id and v.id = c.venda_id
      left join lancamento l on l.empresa_id = c.empresa_id and l.id = c.lancamento_id
     where c.removido_em is null
     order by v.numero, c.criado_em, c.id`;

  const pagamentos = await tx<PagamentoExp[]>`
    select v.numero as venda, vp.forma, vp.valor, vp.parcelas::int as parcelas, mq.nome as maquininha, vp.taxa, vp.liquido,
           to_char(vp.previsao, 'DD/MM/YYYY') as previsao
      from venda_pagamento vp
      join venda v on v.empresa_id = vp.empresa_id and v.id = vp.venda_id
      left join maquininha mq on mq.empresa_id = vp.empresa_id and mq.id = vp.maquininha_id
     order by v.numero, vp.id`;

  const devolucoes = await tx<DevolucaoExp[]>`
    select v.numero as venda, to_char(d.criado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as data, d.motivo, d.forma, d.valor
      from devolucao d
      join venda v on v.empresa_id = d.empresa_id and v.id = d.venda_id
     order by d.criado_em`;

  const os = await tx<OsExp[]>`
    select o.numero, to_char(o.criado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as abertura, o.tipo, o.status,
           c.nome as cliente, c.documento as "documentoCliente", o.aparelho, o.imei, o.serial, o.defeitos, o.relato, o.acessorios,
           t.nome as tecnico, to_char(o.previsao, 'DD/MM/YYYY') as previsao, o.orcamento_total as "orcamentoTotal",
           to_char(o.orcamento_aprovado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as "orcamentoAprovadoEm",
           o.sinal_valor as sinal, o.laudo, to_char(o.garantia_reparo_fim, 'DD/MM/YYYY') as "garantiaFim",
           to_char(o.entregue_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as "entregueEm", v.numero as venda,
           (select count(*)::int from os_foto f where f.empresa_id = o.empresa_id and f.os_id = o.id) as fotos
      from os o
      left join pessoa c on c.empresa_id = o.empresa_id and c.id = o.cliente_id
      left join usuario t on t.empresa_id = o.empresa_id and t.id = o.tecnico_id
      left join venda v on v.empresa_id = o.empresa_id and v.id = o.venda_id
     order by o.numero`;

  const itensOs = await tx<ItemOsExp[]>`
    select o.numero as os, i.tipo, i.descricao, i.quantidade, i.preco_unitario as "precoUnitario"
      from os_orcamento_item i
      join os o on o.empresa_id = i.empresa_id and o.id = i.os_id
     order by o.numero, i.criado_em`;

  const contas = await tx<ContaExp[]>`
    select l.tipo, l.descricao, l.categoria, l.natureza, p.nome as pessoa, l.valor, l.valor_pago as "valorPago",
           to_char(l.vencimento, 'DD/MM/YYYY') as vencimento, to_char(l.pago_em, 'DD/MM/YYYY') as "pagoEm",
           l.parcela::int as parcela, l.parcelas::int as parcelas, l.crediario,
           to_char(l.cancelado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY') as "canceladaEm", l.observacao, l.exemplo
      from lancamento l
      left join pessoa p on p.empresa_id = l.empresa_id and p.id = l.pessoa_id
     order by l.vencimento, l.criado_em`;

  const caixas = await tx<CaixaExp[]>`
    select lj.nome as loja, c.status, to_char(c.aberto_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as "abertoEm", ua.nome as "abertoPor",
           to_char(c.fechado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as "fechadoEm", uf.nome as "fechadoPor",
           c.diferenca, c.motivo_diferenca as "motivoDiferenca"
      from caixa c
      join loja lj on lj.empresa_id = c.empresa_id and lj.id = c.loja_id
      left join usuario ua on ua.empresa_id = c.empresa_id and ua.id = c.aberto_por
      left join usuario uf on uf.empresa_id = c.empresa_id and uf.id = c.fechado_por
     order by c.aberto_em`;

  const movimentosCaixa = await tx<MovimentoCaixaExp[]>`
    select to_char(m.criado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as data, m.tipo, m.forma, m.valor, m.descricao, u.nome as usuario
      from caixa_movimento m
      left join usuario u on u.empresa_id = m.empresa_id and u.id = m.usuario_id
     order by m.criado_em, m.id`;

  const movimentosConta = await tx<MovimentoContaExp[]>`
    select to_char(m.data, 'DD/MM/YYYY') as data, cf.nome as conta, m.origem, m.valor, m.descricao
      from conta_movimento m
      join conta_financeira cf on cf.empresa_id = m.empresa_id and cf.id = m.conta_id
     order by m.data, m.id`;

  return { clientes, aparelhos, produtos, servicos, vendas, itensVenda, custosVenda, pagamentos, devolucoes, os, itensOs, contas, caixas, movimentosCaixa, movimentosConta };
}

/** Auditoria (somente inclusão): quem exportou e quantas linhas saíram de cada assunto, nunca os dados. */
export async function registrarExportacao(tx: Transacao, q: { empresaId: string; usuarioId: string }, resumo: Record<string, number>): Promise<void> {
  await tx`insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
           values (${q.empresaId}, ${q.usuarioId}, 'exportar_dados', 'empresa', ${q.empresaId}, ${tx.json(resumo)})`;
}
