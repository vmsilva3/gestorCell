'use client';

import { useCallback, useEffect, useRef, useState, type ComponentProps } from 'react';
import { formatarReais, ROTULO_FORMA, situacaoDaVendaGuardada } from '@gestorcell/core';
import { Confirmar } from '@/components/Confirmar.tsx';
import { mostrarAviso } from '@/components/AvisoFeito.tsx';
import { useOnline } from '@/components/SemInternet.tsx';
import { enviarVendaGuardadaAcao, retratoParaVendaAcao } from '@/lib/vendas/acoes.ts';
import type { RetratoParaVenda } from '@/lib/vendas/dados.ts';
import { chaveDoArmazenamento, descontarGuardadas, ehFaltaDeConexao, lerGuardadas, tirarDoRetrato, type VendaGuardada } from '@/lib/vendas/sem-internet.ts';
import { Pdv } from './Pdv.tsx';

type PropsPdv = Omit<ComponentProps<typeof Pdv>, 'semInternet' | 'chaveEnvio'>;

interface Props extends PropsPdv {
  empresaId: string;
  usuarioId: string;
  caixaId: string;
  /** Chave do Pdv da página (venda nova, espera, orçamento ou atalho). */
  chavePdv: string;
}

const ROTULO: Record<string, string> = { ...ROTULO_FORMA, crediario: 'Crediário' };
const hora = (iso: string) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
const codigo = (chave: string) => chave.slice(0, 8).toUpperCase();
const descricao = (g: VendaGuardada) => {
  const [p, ...resto] = g.resumo.itens;
  if (!p) return 'Venda';
  return resto.length === 0 ? p.descricao : `${p.descricao} e mais ${resto.length} ${resto.length === 1 ? 'item' : 'itens'}`;
};

/**
 * Vender com a venda sem internet (tela 23): guarda a venda neste aparelho
 * quando a conexão cai, envia sozinho quando ela volta (a mesma chave não
 * grava duas vezes) e mostra o que ficou pendente para alguém resolver.
 */
export function VenderComEnvio({ empresaId, usuarioId, caixaId, chavePdv, inicial, orcamentoId, ...props }: Props) {
  const online = useOnline();
  const armazenamento = chaveDoArmazenamento(empresaId, usuarioId);
  const [guardadas, setGuardadas] = useState<VendaGuardada[]>([]);
  const [carregou, setCarregou] = useState(false);
  const [retrato, setRetrato] = useState<RetratoParaVenda | null>(null);
  const [rodada, setRodada] = useState(0);
  const [retomando, setRetomando] = useState<VendaGuardada | null>(null);
  const [comprovante, setComprovante] = useState<VendaGuardada | null>(null);
  const [enviandoChave, setEnviandoChave] = useState<string | null>(null);
  const enviandoRef = useRef(false);

  const lerAtual = useCallback((): VendaGuardada[] => {
    try { return lerGuardadas(window.localStorage.getItem(armazenamento)); } catch { return []; }
  }, [armazenamento]);

  /** O localStorage manda (outra aba pode ter mudado); devolve false se não deu para gravar. */
  const atualizar = useCallback((muda: (l: VendaGuardada[]) => VendaGuardada[]): boolean => {
    try {
      const nova = muda(lerGuardadas(window.localStorage.getItem(armazenamento), true));
      if (nova.length === 0) window.localStorage.removeItem(armazenamento);
      else window.localStorage.setItem(armazenamento, JSON.stringify(nova));
      setGuardadas(nova);
    } catch { return false; }
    return true;
  }, [armazenamento]);

  useEffect(() => { setGuardadas(lerAtual()); setCarregou(true); }, [lerAtual]);

  const carregarRetrato = useCallback(async () => {
    try {
      const novo = await retratoParaVendaAcao();
      const fila = lerGuardadas(window.localStorage.getItem(armazenamento), true);
      setRetrato({ ...novo, itens: descontarGuardadas(novo.itens, fila) });
    } catch { /* sem internet ou fila ilegível: fica o que já tinha */ }
  }, [armazenamento]);

  const enviar = useCallback(async () => {
    if (enviandoRef.current || !navigator.onLine) return;
    enviandoRef.current = true;
    let enviadas = 0;
    try {
      for (const g of lerAtual().filter((x) => x.situacao === 'aguardando')) {
        setEnviandoChave(g.chave);
        let r: Awaited<ReturnType<typeof enviarVendaGuardadaAcao>>;
        try { r = await enviarVendaGuardadaAcao(g.chave, g.carrinho, g.vendidaEm, g.caixaId); } catch (e) {
          if (!ehFaltaDeConexao(e)) console.error(e);
          break;
        }
        if (r.ok) {
          if (!atualizar((l) => l.filter((x) => x.chave !== g.chave))) {
            mostrarAviso({ mensagem: 'Venda registrada, mas a fila deste aparelho não pôde ser atualizada. Não lance a venda de novo.' });
            return;
          }
          enviadas += 1;
        } else {
          const erro = r.erro;
          const pendente = r.pendente;
          atualizar((l) => l.map((x) => (x.chave === g.chave ? { ...x, situacao: pendente ? 'pendente' : 'aguardando', erro } : x)));
        }
      }
    } finally {
      enviandoRef.current = false;
      setEnviandoChave(null);
    }
    if (enviadas > 0) mostrarAviso({ mensagem: enviadas === 1 ? 'Venda guardada enviada.' : `${enviadas} vendas guardadas enviadas.` });
  }, [atualizar, lerAtual]);

  // conexão de volta (ou tela aberta com internet): envia o que está guardado e baixa o retrato de novo
  useEffect(() => {
    if (!carregou || !online) return;
    void enviar().then(carregarRetrato);
    const h = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void enviar();
    }, 60_000);
    const r = window.setInterval(() => { if (document.visibilityState === 'visible') void carregarRetrato(); }, 10 * 60_000);
    return () => { window.clearInterval(h); window.clearInterval(r); };
  }, [carregou, online, enviar, carregarRetrato]);

  function guardar(g: VendaGuardada): boolean {
    if (!atualizar((l) => [...l.filter((x) => x.chave !== g.chave), g])) return false;
    setRetrato((r) => (r ? { ...r, itens: tirarDoRetrato(r.itens, g.estado.linhas) } : r));
    setComprovante(g);
    setRodada((n) => n + 1);
    return true;
  }

  function enviada(chave: string) {
    atualizar((l) => l.filter((x) => x.chave !== chave));
  }

  function descartar(chave: string) {
    if (!atualizar((l) => l.filter((x) => x.chave !== chave))) {
      mostrarAviso({ mensagem: 'Não foi possível descartar a venda neste aparelho.' });
      return;
    }
    void carregarRetrato();
    if (retomando?.chave === chave) setRetomando(null);
    mostrarAviso({ mensagem: 'Venda guardada descartada.' });
  }

  const n = guardadas.length;
  const aviso = online ? null : (
    <p className="aviso-sem-internet" role="alert">
      <b>Sem internet.</b> Você pode continuar vendendo: {n === 0 ? 'a venda fica guardada neste aparelho e é enviada' : n === 1 ? '1 venda está guardada neste aparelho e será enviada' : `${n} vendas estão guardadas neste aparelho e serão enviadas`} quando a conexão voltar. Não feche nem recarregue esta página até a internet voltar.
      {retrato ? '' : ' A lista do estoque não chegou a carregar: só dá para vender o que já está no carrinho.'}
    </p>
  );

  const semInternet = { online, retrato, caixaId, guardar, enviada, aviso };

  return (
    <>
      {n > 0 ? (
        <section className="painel vendas-guardadas" aria-labelledby="t-guardadas">
          <h2 id="t-guardadas">{n === 1 ? '1 venda aguardando envio' : `${n} vendas aguardando envio`}</h2>
          <ul className="lista-escolha">
            {guardadas.map((g) => {
              const atrasada = situacaoDaVendaGuardada(new Date(g.vendidaEm)) !== 'em_dia';
              return (
                <li key={g.chave} className="linha-historico linha-guardada">
                  <span className="forte">{descricao(g)}</span>
                  <span className="numero">{formatarReais(g.resumo.total)}</span>
                  <span className="discreto">{hora(g.vendidaEm)} · {g.resumo.cliente ?? 'Consumidor'} · código {codigo(g.chave)}</span>
                  <span className={g.situacao === 'pendente' ? 'erro' : atrasada ? 'texto-alerta' : 'discreto'} role={g.situacao === 'pendente' ? 'alert' : undefined}>
                    {enviandoChave === g.chave ? 'Enviando…'
                      : g.situacao === 'pendente' ? `Não entrou: ${g.erro ?? 'confira a venda.'}`
                        : atrasada ? 'Guardada há mais de 24 horas: conecte à internet para enviar.'
                          : g.erro ? `Tentando de novo: ${g.erro}`
                            : online ? 'Aguardando envio' : 'Aguardando a internet voltar'}
                  </span>
                  <span className="linha-acao">
                    <button type="button" className="link-botao" onClick={() => setComprovante(g)} aria-label={`Comprovante da venda ${codigo(g.chave)}`}>Comprovante</button>
                    {g.situacao === 'pendente' ? (
                      <>
                        <button type="button" className="botao-neutro botao-pequeno" disabled={!online}
                          onClick={() => { setRetomando(g); setComprovante(null); window.scrollTo({ top: 0 }); }}>Abrir no Vender</button>
                        <form onSubmit={(e) => { e.preventDefault(); descartar(g.chave); }}>
                          <Confirmar rotulo="Descartar" titulo="Descartar esta venda guardada?" confirmar="Descartar venda" classeBotao="link-botao link-perigo">
                            A venda de {formatarReais(g.resumo.total)} ({descricao(g)}) sai deste aparelho e não entra no sistema.
                            Se o cliente já pagou, devolva o dinheiro ou lance a venda de novo. Não dá para desfazer.
                          </Confirmar>
                        </form>
                      </>
                    ) : null}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {comprovante ? <Comprovante g={comprovante} loja={props.loja} fechar={() => setComprovante(null)} /> : null}

      {retomando ? (
        <p className="aviso" role="status">
          Resolvendo a venda guardada de {hora(retomando.vendidaEm)} (código {codigo(retomando.chave)}): confira os itens, troque o que não estiver mais à venda e finalize. Ela entra no caixa aberto agora.{' '}
          <button type="button" className="link-botao" onClick={() => setRetomando(null)}>Voltar para venda nova</button>
        </p>
      ) : null}

      {retomando ? (
        <Pdv key={`envio:${retomando.chave}`} {...props} inicial={{ id: '', estado: retomando.estado, itens: retomando.itens, indisponiveis: 0 }}
          orcamentoId={null} chaveEnvio={retomando.chave} semInternet={semInternet} />
      ) : (
        <Pdv key={`${chavePdv}:${rodada}`} {...props} inicial={rodada === 0 ? inicial ?? null : null} orcamentoId={rodada === 0 ? orcamentoId ?? null : null} semInternet={semInternet} />
      )}
    </>
  );
}

/** Comprovante provisório da venda guardada: sem número; o recibo sai quando a venda for enviada. */
function Comprovante({ g, loja, fechar }: { g: VendaGuardada; loja: string; fechar: () => void }) {
  return (
    <section className="painel comprovante-provisorio" aria-labelledby="t-comprovante">
      <h2 id="t-comprovante">Comprovante provisório</h2>
      <p className="forte">{loja}</p>
      <p className="discreto">Venda feita sem internet em {hora(g.vendidaEm)} · código {codigo(g.chave)}{g.resumo.cliente ? ` · ${g.resumo.cliente}` : ''}</p>
      <ul className="comprovante-itens">
        {g.resumo.itens.map((i, n) => (
          <li key={n}><span>{i.quantidade}× {i.descricao}<span className="discreto"> {i.detalhe}</span></span><span className="numero">{formatarReais(i.total)}</span></li>
        ))}
      </ul>
      <dl className="linhas-resumo numero">
        <div><dt>Total</dt><dd className="forte">{formatarReais(g.resumo.total)}</dd></div>
        {g.resumo.pagamentos.map((p, n) => (
          <div key={n}><dt>{ROTULO[p.forma] ?? p.forma}{p.parcelas && p.parcelas > 1 ? ` em ${p.parcelas}x` : ''}</dt><dd>{formatarReais(p.valor)}</dd></div>
        ))}
        {g.resumo.troco > 0 ? <div><dt>Troco</dt><dd>{formatarReais(g.resumo.troco)}</dd></div> : null}
      </dl>
      <p className="ajuda">Sem número: o recibo da venda sai quando a internet voltar. Guarde este comprovante.</p>
      <div className="linha-acao">
        <button type="button" className="botao-principal botao-pequeno" onClick={() => window.print()}>Imprimir</button>
        <button type="button" className="botao-neutro botao-pequeno" onClick={fechar}>Fechar</button>
      </div>
    </section>
  );
}
