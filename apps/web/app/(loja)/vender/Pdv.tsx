'use client';

import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import {
  calcularVenda, ErroDominio, formatarReais, lerPercentual, lerReais, ROTULO_FORMA, taxaDaForma, vendaFechada,
  type DescontoInformado, type FormaPagamento, type PagamentoInformado,
} from '@gestorcell/core';
import { buscarClientesAcao, buscarParaVendaAcao, criarClienteAcao, finalizarVendaAcao } from '@/lib/vendas/acoes.ts';
import type { ClienteNaVenda, ItemParaVenda } from '@/lib/vendas/dados.ts';
import { formatarPercentual } from '@/lib/formato.ts';

interface Maq { id: string; nome: string; debitoBps: number; creditoBps: number[]; padrao: boolean }

interface Props {
  maquininhas: Maq[];
  origens: string[];
  descontoMaximoBps: number;
  pode: { editarPreco: boolean; descontoAcima: boolean; verLucro: boolean };
}

interface Linha extends ItemParaVenda { chave: string; quantidade: number; precoTexto: string }
interface Pagamento { forma: FormaPagamento; valorTexto: string; maquininhaId: string; parcelas: number }

const reais = (c: number | null) => (c === null ? '' : formatarReais(c).replace('R$ ', ''));
function centavos(t: string): number | null {
  if (!t.trim()) return null;
  try { return lerReais(t); } catch (e) { if (e instanceof ErroDominio) return null; throw e; }
}

export function Pdv({ maquininhas, origens, descontoMaximoBps, pode }: Props) {
  const padrao = maquininhas.find((m) => m.padrao)?.id ?? maquininhas[0]?.id ?? '';
  const [busca, setBusca] = useState('');
  const [resultados, setResultados] = useState<ItemParaVenda[] | null>(null);
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [descTipo, setDescTipo] = useState<'valor' | 'percentual'>('valor');
  const [descTexto, setDescTexto] = useState('');
  const [cliente, setCliente] = useState<ClienteNaVenda | null>(null);
  const [buscaCliente, setBuscaCliente] = useState('');
  const [clientes, setClientes] = useState<ClienteNaVenda[] | null>(null);
  const [novoCliente, setNovoCliente] = useState<{ nome: string; whatsapp: string; origem: string } | null>(null);
  const [pagamentos, setPagamentos] = useState<Pagamento[]>([]);
  const [observacao, setObservacao] = useState('');
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [enviando, iniciar] = useTransition();
  const campoBusca = useRef<HTMLInputElement>(null);

  // busca com pequena espera enquanto digita
  useEffect(() => {
    const t = busca.trim();
    if (t.length < 2) { setResultados(null); return; }
    let vale = true;
    const h = setTimeout(() => { void buscarParaVendaAcao(t).then((r) => { if (vale) setResultados(r); }); }, 250);
    return () => { vale = false; clearTimeout(h); };
  }, [busca]);

  useEffect(() => {
    const t = buscaCliente.trim();
    if (t.length < 2) { setClientes(null); return; }
    let vale = true;
    const h = setTimeout(() => { void buscarClientesAcao(t).then((r) => { if (vale) setClientes(r); }); }, 250);
    return () => { vale = false; clearTimeout(h); };
  }, [buscaCliente]);

  function adicionar(i: ItemParaVenda) {
    setErro('');
    const chave = `${i.tipo}:${i.id}`;
    const existe = linhas.find((l) => l.chave === chave);
    if (existe) {
      if (i.tipo === 'aparelho') { setAviso(`${i.descricao} já está na venda.`); return; }
      setLinhas((ls) => ls.map((l) => (l.chave === chave ? { ...l, quantidade: Math.min(l.quantidade + 1, l.saldo ?? 99999) } : l)));
    } else {
      if (i.tipo === 'produto' && (i.saldo ?? 0) < 1) { setAviso(`${i.descricao} está sem estoque.`); return; }
      setLinhas((ls) => [...ls, { ...i, chave, quantidade: 1, precoTexto: reais(i.preco) }]);
    }
    setAviso(`${i.descricao} adicionado.`);
    setBusca('');
    setResultados(null);
    campoBusca.current?.focus();
  }

  // Enter na busca: leitor de código de barras ou IMEI digitado adiciona direto quando só um item bate
  async function buscarEnter() {
    const t = busca.trim();
    if (t.length < 2) return;
    const r = await buscarParaVendaAcao(t);
    if (r.length === 1) adicionar(r[0]!);
    else setResultados(r);
  }

  const desconto: DescontoInformado | null = useMemo(() => {
    if (!descTexto.trim()) return null;
    try {
      if (descTipo === 'percentual') return { tipo: 'percentual', bps: lerPercentual(descTexto, 'desconto') };
      const v = lerReais(descTexto);
      return v > 0 ? { tipo: 'valor', valor: v } : null;
    } catch (e) { if (e instanceof ErroDominio) return null; throw e; }
  }, [descTipo, descTexto]);

  const calc = useMemo(() => {
    const itens = linhas.map((l) => ({ chave: l.chave, quantidade: l.quantidade, precoUnitario: centavos(l.precoTexto) ?? -1, custoUnitario: l.custo ?? 0 }));
    if (itens.length === 0 || itens.some((i) => i.precoUnitario < 0)) return { problema: itens.length ? 'Confira o preço dos itens.' : '' };
    const pags: PagamentoInformado[] = [];
    for (const p of pagamentos) {
      const v = centavos(p.valorTexto);
      if (v === null || v <= 0) continue;
      const pg: PagamentoInformado = { forma: p.forma, valor: v };
      if (p.forma === 'debito' || p.forma === 'credito') {
        const m = maquininhas.find((x) => x.id === p.maquininhaId);
        if (!m) return { problema: 'Escolha a maquininha do cartão.' };
        try {
          pg.taxaBps = taxaDaForma({ debitoBps: m.debitoBps, creditoBps: m.creditoBps }, p.forma, p.forma === 'credito' ? p.parcelas : 1);
        } catch (e) { if (e instanceof ErroDominio) return { problema: e.message }; throw e; }
        if (p.forma === 'credito') pg.parcelas = p.parcelas;
      }
      pags.push(pg);
    }
    try {
      return { venda: calcularVenda({ itens, desconto, pagamentos: pags }) };
    } catch (e) {
      if (e instanceof ErroDominio) return { problema: e.message };
      throw e;
    }
  }, [linhas, desconto, pagamentos, maquininhas]);

  const venda = 'venda' in calc ? calc.venda : null;
  const acimaDoLimite = venda ? venda.descontoBps > descontoMaximoBps && !pode.descontoAcima : false;
  const pronta = venda !== null && vendaFechada(venda) && !acimaDoLimite;

  function adicionarPagamento() {
    const restante = venda ? venda.total - pagamentos.reduce((a, p) => a + (centavos(p.valorTexto) ?? 0), 0) : 0;
    setPagamentos((ps) => [...ps, { forma: 'pix', valorTexto: restante > 0 ? reais(restante) : '', maquininhaId: padrao, parcelas: 1 }]);
  }
  const mudaPagamento = (i: number, p: Partial<Pagamento>) => setPagamentos((ps) => ps.map((x, n) => (n === i ? { ...x, ...p } : x)));

  async function cadastrarCliente() {
    if (!novoCliente) return;
    setErro('');
    const r = await criarClienteAcao(novoCliente);
    if (r.erro) { setErro(r.erro); return; }
    if (r.cliente) { setCliente(r.cliente); setNovoCliente(null); setBuscaCliente(''); }
  }

  function finalizar() {
    if (!venda || !pronta) return;
    setErro('');
    const carrinho = {
      linhas: linhas.map((l) => ({ tipo: l.tipo, id: l.id, quantidade: l.quantidade, preco: centavos(l.precoTexto) })),
      desconto,
      pagamentos: pagamentos.filter((p) => (centavos(p.valorTexto) ?? 0) > 0).map((p) => ({
        forma: p.forma, valor: centavos(p.valorTexto),
        ...(p.forma === 'debito' || p.forma === 'credito' ? { maquininhaId: p.maquininhaId } : {}),
        ...(p.forma === 'credito' ? { parcelas: p.parcelas } : {}),
      })),
      clienteId: cliente?.id ?? null,
      observacao,
    };
    iniciar(async () => {
      const r = await finalizarVendaAcao(carrinho);
      if (r?.erro) setErro(r.erro);
    });
  }

  const maqDe = (id: string) => maquininhas.find((m) => m.id === id);

  return (
    <div className="pdv">
      <div className="pdv-principal">
        <section className="painel" aria-labelledby="t-itens">
          <h2 id="t-itens">Itens</h2>
          <div className="campo">
            <label htmlFor="busca-pdv">Buscar aparelho ou produto</label>
            <input id="busca-pdv" ref={campoBusca} value={busca} autoFocus autoComplete="off" enterKeyHint="search"
              placeholder="Bipe ou digite IMEI, código ou nome" className="campo-grande"
              onChange={(e) => setBusca(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void buscarEnter(); } }} />
          </div>
          <p className="ajuda" role="status" aria-live="polite">{aviso}</p>
          {resultados !== null ? (
            resultados.length === 0 ? <p className="estado-vazio">Nada à venda com esse texto.</p> : (
              <ul className="resultados-pdv">
                {resultados.map((r) => (
                  <li key={`${r.tipo}:${r.id}`}>
                    <button type="button" className="resultado-pdv" onClick={() => adicionar(r)} aria-label={`Adicionar ${r.descricao}`}>
                      <span className="forte">{r.descricao}</span>
                      <span className="discreto">{r.detalhe}{r.tipo === 'produto' ? ` · ${r.saldo} em estoque` : ''}{r.status === 'reservado' ? ' · reservado' : ''}</span>
                      <span className="numero">{r.preco === null ? 'sem preço' : formatarReais(r.preco)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )
          ) : null}

          {linhas.length === 0 ? <p className="estado-vazio">Nenhum item ainda. Bipe o IMEI ou o código de barras.</p> : (
            <ul className="carrinho">
              {linhas.map((l) => (
                <li key={l.chave} className="linha-carrinho">
                  <div className="linha-carrinho-nome">
                    <span className="forte">{l.descricao}</span>
                    <span className="discreto">{l.detalhe}</span>
                  </div>
                  {l.tipo === 'produto' ? (
                    <div className="campo campo-qtd-pdv">
                      <label htmlFor={`qtd-${l.chave}`}>Qtd.</label>
                      <input id={`qtd-${l.chave}`} inputMode="numeric" value={l.quantidade} aria-label={`Quantidade de ${l.descricao}`}
                        onChange={(e) => {
                          const n = Number(e.target.value.replace(/\D/g, '')) || 1;
                          setLinhas((ls) => ls.map((x) => (x.chave === l.chave ? { ...x, quantidade: Math.min(n, x.saldo ?? 99999) } : x)));
                        }} />
                    </div>
                  ) : null}
                  <div className="campo campo-preco-pdv">
                    <label htmlFor={`preco-${l.chave}`}>Preço (R$)</label>
                    <input id={`preco-${l.chave}`} inputMode="decimal" className="numero" value={l.precoTexto} readOnly={!pode.editarPreco}
                      aria-label={`Preço de ${l.descricao} (R$)`}
                      onChange={(e) => setLinhas((ls) => ls.map((x) => (x.chave === l.chave ? { ...x, precoTexto: e.target.value } : x)))} />
                  </div>
                  <button type="button" className="link-botao" aria-label={`Remover ${l.descricao}`}
                    onClick={() => setLinhas((ls) => ls.filter((x) => x.chave !== l.chave))}>Remover</button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="painel" aria-labelledby="t-cliente">
          <h2 id="t-cliente">Cliente</h2>
          {cliente ? (
            <p className="linha-acao">
              <span className="forte">{cliente.nome}</span>
              <button type="button" className="link-botao" onClick={() => setCliente(null)}>Trocar</button>
            </p>
          ) : novoCliente ? (
            <div className="grade-campos">
              <div className="campo">
                <label htmlFor="cliente-nome">Nome do cliente</label>
                <input id="cliente-nome" value={novoCliente.nome} maxLength={160} onChange={(e) => setNovoCliente({ ...novoCliente, nome: e.target.value })} />
              </div>
              <div className="campo">
                <label htmlFor="cliente-whatsapp">WhatsApp</label>
                <input id="cliente-whatsapp" inputMode="tel" placeholder="(11) 98765-4321" value={novoCliente.whatsapp} onChange={(e) => setNovoCliente({ ...novoCliente, whatsapp: e.target.value })} />
              </div>
              <div className="campo">
                <label htmlFor="cliente-origem">Como conheceu a loja</label>
                <select id="cliente-origem" value={novoCliente.origem} onChange={(e) => setNovoCliente({ ...novoCliente, origem: e.target.value })}>
                  <option value="">Não perguntei</option>
                  {origens.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </div>
              <div className="linha-acao">
                <button type="button" className="botao-neutro botao-pequeno" onClick={() => { void cadastrarCliente(); }}>Salvar cliente</button>
                <button type="button" className="link-botao" onClick={() => setNovoCliente(null)}>Cancelar</button>
              </div>
            </div>
          ) : (
            <>
              <div className="campo">
                <label htmlFor="busca-cliente">Buscar cliente (opcional)</label>
                <input id="busca-cliente" value={buscaCliente} autoComplete="off" placeholder="Nome ou WhatsApp" onChange={(e) => setBuscaCliente(e.target.value)} />
                <p className="ajuda">Sem cliente, a venda sai para "Consumidor".</p>
              </div>
              {clientes && clientes.length > 0 ? (
                <ul className="resultados-pdv">
                  {clientes.map((c) => (
                    <li key={c.id}><button type="button" className="resultado-pdv" onClick={() => { setCliente(c); setClientes(null); }}>
                      <span className="forte">{c.nome}</span><span className="discreto">{c.whatsapp ?? ''}</span>
                    </button></li>
                  ))}
                </ul>
              ) : null}
              <button type="button" className="botao-neutro botao-pequeno"
                onClick={() => setNovoCliente({ nome: /\d/.test(buscaCliente) ? '' : buscaCliente, whatsapp: /\d/.test(buscaCliente) ? buscaCliente : '', origem: '' })}>
                Cadastrar cliente novo
              </button>
            </>
          )}
        </section>
      </div>

      <aside className="painel pdv-resumo" aria-labelledby="t-pagamento">
        <h2 id="t-pagamento">Pagamento</h2>
        <fieldset className="campo">
          <legend>Desconto</legend>
          <div className="linha-desconto">
            <div role="radiogroup" aria-label="Tipo de desconto" className="filtros-situacao">
              <button type="button" role="radio" aria-checked={descTipo === 'valor'} className="pilula" onClick={() => setDescTipo('valor')}>R$</button>
              <button type="button" role="radio" aria-checked={descTipo === 'percentual'} className="pilula" onClick={() => setDescTipo('percentual')}>%</button>
            </div>
            <label htmlFor="desconto" className="visualmente-oculto">Desconto</label>
            <input id="desconto" inputMode="decimal" className="numero" value={descTexto} onChange={(e) => setDescTexto(e.target.value)} placeholder="0" />
          </div>
          <p className={acimaDoLimite ? 'erro' : 'ajuda'}>
            {acimaDoLimite ? `Passa do limite de ${formatarPercentual(descontoMaximoBps)}. Peça a quem pode liberar.` : `Limite do seu perfil: ${pode.descontoAcima ? 'sem limite' : formatarPercentual(descontoMaximoBps)}.`}
          </p>
        </fieldset>

        <ol className="pagamentos-pdv">
          {pagamentos.map((p, i) => {
            const m = maqDe(p.maquininhaId);
            return (
              <li key={i} className="pagamento-pdv">
                <div className="campo">
                  <label htmlFor={`forma-${i}`}>Forma do pagamento {i + 1}</label>
                  <select id={`forma-${i}`} value={p.forma} onChange={(e) => mudaPagamento(i, { forma: e.target.value as FormaPagamento, parcelas: 1 })}>
                    {(['pix', 'dinheiro', 'debito', 'credito'] as const)
                      .filter((f) => maquininhas.length > 0 || (f !== 'debito' && f !== 'credito'))
                      .map((f) => <option key={f} value={f}>{ROTULO_FORMA[f]}</option>)}
                  </select>
                </div>
                <div className="campo">
                  <label htmlFor={`valor-pg-${i}`}>{p.forma === 'dinheiro' ? `Recebido em dinheiro ${i + 1} (R$)` : `Valor do pagamento ${i + 1} (R$)`}</label>
                  <input id={`valor-pg-${i}`} inputMode="decimal" className="numero" value={p.valorTexto} onChange={(e) => mudaPagamento(i, { valorTexto: e.target.value })} />
                </div>
                {p.forma === 'debito' || p.forma === 'credito' ? (
                  <>
                    {maquininhas.length > 1 ? (
                      <div className="campo">
                        <label htmlFor={`maq-${i}`}>Maquininha do pagamento {i + 1}</label>
                        <select id={`maq-${i}`} value={p.maquininhaId} onChange={(e) => mudaPagamento(i, { maquininhaId: e.target.value, parcelas: 1 })}>
                          {maquininhas.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
                        </select>
                      </div>
                    ) : null}
                    {p.forma === 'credito' && m ? (
                      <div className="campo">
                        <label htmlFor={`parcelas-${i}`}>Parcelas do pagamento {i + 1}</label>
                        <select id={`parcelas-${i}`} value={p.parcelas} onChange={(e) => mudaPagamento(i, { parcelas: Number(e.target.value) })}>
                          {m.creditoBps.map((_, n) => {
                            const v = centavos(p.valorTexto);
                            return <option key={n} value={n + 1}>{n === 0 ? 'À vista' : `${n + 1}x`}{v && n > 0 ? ` de ${formatarReais(Math.floor(v / (n + 1)))}` : ''}</option>;
                          })}
                        </select>
                      </div>
                    ) : null}
                  </>
                ) : null}
                <button type="button" className="link-botao" aria-label={`Remover pagamento ${i + 1}`} onClick={() => setPagamentos((ps) => ps.filter((_, n) => n !== i))}>Remover</button>
              </li>
            );
          })}
        </ol>
        <button type="button" className="botao-neutro botao-pequeno" onClick={adicionarPagamento} disabled={linhas.length === 0}>
          {pagamentos.length === 0 ? 'Adicionar pagamento' : 'Adicionar outra forma'}
        </button>

        <dl className="linhas-resumo numero">
          <div><dt>Subtotal</dt><dd>{venda ? formatarReais(venda.subtotal) : '—'}</dd></div>
          {venda && venda.desconto > 0 ? <div><dt>Desconto</dt><dd>−{formatarReais(venda.desconto)}</dd></div> : null}
          <div className="total"><dt>Total</dt><dd>{venda ? formatarReais(venda.total) : '—'}</dd></div>
          {venda && venda.restante > 0 ? <div><dt>Falta pagar</dt><dd className="texto-alerta">{formatarReais(venda.restante)}</dd></div> : null}
          {venda && venda.troco > 0 ? <div><dt>Troco</dt><dd className="forte">{formatarReais(venda.troco)}</dd></div> : null}
          {pode.verLucro && venda ? (
            <>
              <div><dt>Taxas</dt><dd>{formatarReais(venda.taxas)}</dd></div>
              <div><dt>Lucro</dt><dd className={venda.lucro < 0 ? 'texto-alerta forte' : 'forte'}>{formatarReais(venda.lucro)} · {formatarPercentual(venda.margemBps)}</dd></div>
            </>
          ) : null}
        </dl>
        {'problema' in calc && calc.problema ? <p className="ajuda">{calc.problema}</p> : null}

        <div className="campo">
          <label htmlFor="obs-venda">Observação (opcional)</label>
          <input id="obs-venda" maxLength={500} value={observacao} onChange={(e) => setObservacao(e.target.value)} />
        </div>
        {erro ? <p className="erro" role="alert">{erro}</p> : null}
        <button type="button" className="botao-principal" disabled={!pronta || enviando} onClick={finalizar}>
          {enviando ? 'Finalizando…' : venda ? `Finalizar venda · ${formatarReais(venda.total)}` : 'Finalizar venda'}
        </button>
      </aside>
    </div>
  );
}
