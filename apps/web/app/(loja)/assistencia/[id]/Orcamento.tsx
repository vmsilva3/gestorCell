'use client';

import { useActionState, useEffect, useRef, useState, useTransition } from 'react';
import { formatarReais, osEncerrada, ROTULO_SITUACAO_ORCAMENTO, type StatusOs } from '@gestorcell/core';
import { Formulario } from '@/components/Formulario.tsx';
import {
  buscarPecasAcao, decidirOrcamentoAcao, enviarOrcamentoAcao, incluirItemAcao, removerItemAcao, type EstadoOrcamento,
} from '@/lib/os/acoesOrcamento.ts';
import type { OrcamentoDaOs, PecaParaOrcamento, Servico } from '@/lib/os/orcamento.ts';

const reais = (c: number | null) => (c === null ? '' : (c / 100).toFixed(2).replace('.', ','));

export function Orcamento({ osId, status, podeMexer, orcamento, servicos }: {
  osId: string; status: StatusOs; podeMexer: boolean; orcamento: OrcamentoDaOs; servicos: Servico[];
}) {
  const editavel = podeMexer && status === 'orcamento';
  const aguardando = podeMexer && status === 'aguardando_aprovacao' && orcamento.situacao === 'enviado';
  const { itens } = orcamento;
  return (
    <>
      <p className="discreto">
        <span className="forte">{ROTULO_SITUACAO_ORCAMENTO[orcamento.situacao]}</span>
        {orcamento.situacao === 'enviado' ? ` desde ${orcamento.enviadoEm}` : ''}
        {orcamento.situacao === 'aprovado' ? ` em ${orcamento.aprovadoEm}` : ''}
        {orcamento.situacao === 'recusado' ? ` em ${orcamento.recusadoEm}. Revise e envie de novo, ou mude para Sem conserto.` : ''}
      </p>
      {itens.length === 0 ? <p className="estado-vazio">Nenhum serviço ou peça ainda.</p> : (
        <div className="tabela-rolavel">
          <table className="tabela tabela-orcamento tabela-itens-os">
            <thead>
              <tr><th scope="col">Serviço ou peça</th><th scope="col" className="direita">Qtd.</th><th scope="col" className="direita">Unitário</th><th scope="col" className="direita">Total</th>{editavel ? <th scope="col"><span className="visualmente-oculto">Ações</span></th> : null}</tr>
            </thead>
            <tbody>
              {itens.map((i) => (
                <tr key={i.id}>
                  <td className="item-os">
                    <span className="forte">{i.descricao}</span>
                    <br /><span className="discreto">{i.tipo === 'servico' ? 'Serviço' : 'Peça do estoque'}</span>
                    {/* no celular, no lugar das colunas Qtd. e Unitário */}
                    <span className="so-celular discreto numero"> · {i.quantidade} × {formatarReais(i.precoUnitario)}</span>
                    {i.saldo !== null ? <span className={i.saldo < i.quantidade ? 'saldo-baixo' : 'discreto'}> · {i.saldo < i.quantidade ? `só ${i.saldo} no estoque` : `${i.saldo} no estoque`}</span> : null}
                  </td>
                  <td className="direita numero so-computador">{i.quantidade}</td>
                  <td className="direita numero so-computador">{formatarReais(i.precoUnitario)}</td>
                  <td className="direita numero total-item-os">{formatarReais(i.precoUnitario * i.quantidade)}</td>
                  {editavel ? <td className="direita remover-item-os"><RemoverItem osId={osId} itemId={i.id} descricao={i.descricao} /></td> : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {itens.length > 0 ? <p className="total-orcamento"><span>Total</span><span className="numero">{formatarReais(orcamento.total)}</span></p> : null}
      {editavel ? <AdicionarItem osId={osId} servicos={servicos} /> : null}
      {(editavel && itens.length > 0) || aguardando ? (
        <Enviar osId={osId} reenviar={aguardando} rotulo={aguardando ? 'Mandar o link ao cliente' : orcamento.situacao === 'recusado' ? 'Enviar de novo para o cliente' : 'Enviar para o cliente aprovar'} />
      ) : null}
      {aguardando ? <Resposta osId={osId} /> : null}
      {podeMexer && !editavel && status !== 'aguardando_aprovacao' && !osEncerrada(status) && orcamento.situacao !== 'aprovado' ? (
        <p className="ajuda">Para mexer no orçamento, mude a situação para Orçamento.</p>
      ) : null}
    </>
  );
}

function RemoverItem({ osId, itemId, descricao }: { osId: string; itemId: string; descricao: string }) {
  const [estado, acao, enviando] = useActionState<EstadoOrcamento, FormData>(removerItemAcao, {});
  return (
    <Formulario action={acao} estado={estado}>
      <input type="hidden" name="osId" value={osId} />
      <input type="hidden" name="itemId" value={itemId} />
      <button type="submit" className="link-botao link-perigo" disabled={enviando} aria-label={`Remover ${descricao}`}>Remover</button>
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
    </Formulario>
  );
}

function AdicionarItem({ osId, servicos }: { osId: string; servicos: Servico[] }) {
  const [estado, acao, enviando] = useActionState<EstadoOrcamento, FormData>(incluirItemAcao, {});
  const [tipo, setTipo] = useState<'servico' | 'peca'>('servico');
  const [servicoId, setServicoId] = useState(servicos[0]?.id ?? 'avulso');
  const [preco, setPreco] = useState(reais(servicos[0]?.preco ?? null));
  const [busca, setBusca] = useState('');
  const [pecas, setPecas] = useState<PecaParaOrcamento[] | null>(null);
  const [peca, setPeca] = useState<PecaParaOrcamento | null>(null);
  const [quantidade, setQuantidade] = useState('1');
  const [, iniciar] = useTransition();
  const pedido = useRef(0);

  useEffect(() => {
    if (!estado.ok) return;
    setPeca(null); setBusca(''); setPecas(null); setQuantidade('1');
    const sv = servicos.find((x) => x.id === servicoId);
    setPreco(tipo === 'servico' && sv ? reais(sv.preco) : '');
  }, [estado]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (tipo !== 'peca' || peca || busca.trim().length < 2) { setPecas(null); return; }
    const n = ++pedido.current;
    const t = setTimeout(() => iniciar(async () => {
      const r = await buscarPecasAcao(busca);
      if (n === pedido.current) setPecas(r);
    }), 250);
    return () => clearTimeout(t);
  }, [busca, tipo, peca]);

  function mudarTipo(t: 'servico' | 'peca') {
    setTipo(t); setPeca(null); setBusca('');
    const sv = servicos.find((x) => x.id === servicoId);
    setPreco(t === 'servico' && sv ? reais(sv.preco) : '');
  }
  function escolherServico(id: string) {
    setServicoId(id);
    const sv = servicos.find((x) => x.id === id);
    setPreco(sv ? reais(sv.preco) : '');
  }

  return (
    <Formulario action={acao} estado={estado} className="adicionar-item-os" aria-label="Incluir no orçamento">
      <input type="hidden" name="osId" value={osId} />
      <input type="hidden" name="tipo" value={tipo} />
      <div className="filtros-situacao" role="radiogroup" aria-label="Tipo do item">
        <button type="button" role="radio" aria-checked={tipo === 'servico'} className="pilula" onClick={() => mudarTipo('servico')}>Serviço</button>
        <button type="button" role="radio" aria-checked={tipo === 'peca'} className="pilula" onClick={() => mudarTipo('peca')}>Peça do estoque</button>
      </div>
      {tipo === 'servico' ? (
        <div className="grade-campos">
          <div className="campo">
            <label htmlFor="item-servico">Serviço</label>
            <select id="item-servico" name="servicoId" value={servicoId} onChange={(e) => escolherServico(e.target.value)}>
              {servicos.map((sv) => <option key={sv.id} value={sv.id}>{sv.nome}</option>)}
              <option value="avulso">Outro (digitar)</option>
            </select>
            {servicos.length === 0 ? <p className="ajuda">Cadastre os serviços mais comuns em Assistência › Serviços e preços.</p> : null}
          </div>
          {servicoId === 'avulso' ? (
            <div className="campo">
              <label htmlFor="item-descricao">Descrição do serviço</label>
              <input id="item-descricao" name="descricao" maxLength={120} placeholder="Ex.: Limpeza de conector" />
            </div>
          ) : null}
        </div>
      ) : (
        <div className="campo">
          <label htmlFor="item-busca-peca">Peça ou acessório</label>
          {peca ? (
            <p className="linha-acao">
              <span className="forte">{peca.nome}</span>
              <span className={peca.saldo > 0 ? 'discreto' : 'saldo-baixo'}>{peca.saldo > 0 ? `${peca.saldo} no estoque` : 'sem estoque (vai precisar pedir)'}</span>
              <button type="button" className="link-botao" onClick={() => { setPeca(null); setPreco(''); }}>Trocar</button>
              <input type="hidden" name="produtoId" value={peca.id} />
            </p>
          ) : (
            <>
              <input id="item-busca-peca" value={busca} autoComplete="off" placeholder="Nome ou código" onChange={(e) => setBusca(e.target.value)} />
              {pecas && pecas.length === 0 ? <p className="ajuda">Nada encontrado. Cadastre a peça em Estoque › Produtos.</p> : null}
              {pecas && pecas.length > 0 ? (
                <ul className="resultados-pdv">
                  {pecas.map((p) => (
                    <li key={p.id}>
                      <button type="button" className="resultado-pdv" onClick={() => { setPeca(p); setPreco(reais(p.preco)); }}>
                        <span className="forte">{p.nome}</span>
                        <span className="discreto">{p.categoria === 'peca' ? 'Peça' : 'Acessório'} · {p.saldo} no estoque</span>
                        <span className="numero">{p.preco === null ? 'Sem preço' : formatarReais(p.preco)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          )}
        </div>
      )}
      <div className="grade-campos">
        <div className="campo">
          <label htmlFor="item-quantidade">Quantidade</label>
          <input id="item-quantidade" name="quantidade" inputMode="numeric" value={quantidade} onChange={(e) => setQuantidade(e.target.value)} />
        </div>
        <div className="campo">
          <label htmlFor="item-preco">Preço (R$)</label>
          <input id="item-preco" name="preco" inputMode="decimal" value={preco} onChange={(e) => setPreco(e.target.value)} placeholder="0,00" />
        </div>
      </div>
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
      <div className="linha-acao">
        <button type="submit" className="botao-neutro botao-pequeno" disabled={enviando || (tipo === 'peca' && !peca)}>{enviando ? 'Incluindo…' : 'Incluir no orçamento'}</button>
      </div>
    </Formulario>
  );
}

function LinksDoEnvio({ estado }: { estado: EstadoOrcamento }) {
  const [copiado, setCopiado] = useState('');
  if (!estado.link) return null;
  const link = estado.link;
  return (
    <div className="botoes-recibo">
      {estado.whatsapp ? <a href={estado.whatsapp} target="_blank" rel="noreferrer" className="botao-principal botao-pequeno">Mandar no WhatsApp</a> : null}
      <a href={link} target="_blank" rel="noreferrer" className="botao-neutro botao-pequeno">Abrir o link do cliente</a>
      <button type="button" className="link-botao" onClick={async () => {
        try { await navigator.clipboard.writeText(link); setCopiado('Link copiado.'); } catch { setCopiado(`Link: ${link}`); }
      }}>Copiar link</button>
      <p className="ajuda" role="status" aria-live="polite">{copiado}</p>
    </div>
  );
}

/** Envia (ou manda de novo o link); fica montado quando a OS passa a aguardar, para mostrar os links. */
function Enviar({ osId, reenviar, rotulo }: { osId: string; reenviar: boolean; rotulo: string }) {
  const [estado, acao, enviando] = useActionState<EstadoOrcamento, FormData>(enviarOrcamentoAcao, {});
  return (
    <Formulario action={acao} estado={estado} className="formulario-acao">
      <input type="hidden" name="osId" value={osId} />
      {reenviar ? <input type="hidden" name="reenviar" value="sim" /> : null}
      {estado.ok ? <p className="aviso-ok" role="status">{estado.ok}</p>
        : <p className="ajuda">O cliente vê os itens e o total pelo link de acompanhamento e aprova ou recusa por lá.</p>}
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
      {estado.link ? <LinksDoEnvio estado={estado} /> : (
        <div className="linha-acao"><button type="submit" className={reenviar ? 'botao-neutro botao-pequeno' : 'botao-principal botao-pequeno'} disabled={enviando}>{enviando ? 'Enviando…' : rotulo}</button></div>
      )}
    </Formulario>
  );
}

function Resposta({ osId }: { osId: string }) {
  const [estado, acao, enviando] = useActionState<EstadoOrcamento, FormData>(decidirOrcamentoAcao, {});
  return (
    <Formulario action={acao} estado={estado} className="formulario-acao">
      <input type="hidden" name="osId" value={osId} />
      <p className="ajuda">O cliente respondeu no balcão ou por telefone? Registre aqui.</p>
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
      <div className="linha-acao">
        <button type="submit" name="decisao" value="aprovado" className="botao-neutro botao-pequeno" disabled={enviando}>Cliente aprovou</button>
        <button type="submit" name="decisao" value="recusado" className="botao-neutro botao-pequeno" disabled={enviando}>Cliente recusou</button>
      </div>
    </Formulario>
  );
}
