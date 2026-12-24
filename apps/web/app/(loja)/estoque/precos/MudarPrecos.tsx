'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition, type FormEvent } from 'react';
import { ErroDominio, formatarReais, type MudancaPreco } from '@gestorcell/core';
import { EtiquetaImei } from '@/components/EtiquetaImei.tsx';
import { mudarPrecosAcao } from '@/lib/estoque/acoes.ts';
import { avisoDaPrevia, lerMudancaDigitada, montarPrevia, type AparelhoParaMudar, type Previa, type TipoMudanca, type UnidadeMudanca } from '@/lib/estoque/precos.ts';
import { ROTULO_CONDICAO } from '@/lib/formato.ts';

const TIPOS: Record<TipoMudanca, string> = { baixar: 'Baixar', aumentar: 'Aumentar', fixo: 'Preço fixo' };
const contarAparelhos = (n: number) => `${n.toLocaleString('pt-BR')} ${n === 1 ? 'aparelho' : 'aparelhos'}`;
const contarPrecos = (n: number) => `${n.toLocaleString('pt-BR')} ${n === 1 ? 'preço' : 'preços'}`;

/** Três passos numa tela só: escolher, dizer a mudança e conferir. Nada é gravado antes do último botão. */
export function MudarPrecos({ aparelhos, filtrado, voltar }: { aparelhos: AparelhoParaMudar[]; filtrado: boolean; voltar: string }) {
  const router = useRouter();
  const [passo, setPasso] = useState<'escolher' | 'mudar' | 'conferir'>('escolher');
  const [marcados, setMarcados] = useState<ReadonlySet<string>>(new Set());
  const [tipo, setTipo] = useState<TipoMudanca>('baixar');
  const [unidade, setUnidade] = useState<UnidadeMudanca>('reais');
  const [texto, setTexto] = useState('');
  const [previa, setPrevia] = useState<(Previa & { mudanca: MudancaPreco }) | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [desatualizado, setDesatualizado] = useState(false);
  const [ocupado, iniciar] = useTransition();
  const todos = useRef<HTMLInputElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const primeira = useRef(true);

  // depois de atualizar, quem saiu do estoque deixa de contar
  const escolhidos = aparelhos.filter((a) => marcados.has(a.id));
  const n = escolhidos.length;

  useEffect(() => {
    if (todos.current) todos.current.indeterminate = n > 0 && n < aparelhos.length;
  }, [n, aparelhos.length, passo]);

  // cada passo começa do alto, e o leitor de tela lê o título novo
  useEffect(() => {
    if (primeira.current) { primeira.current = false; return; }
    titulo.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [passo]);

  function ir(para: typeof passo) {
    setErro(null);
    setDesatualizado(false);
    setPasso(para);
  }

  function marcar(id: string, sim: boolean) {
    const novos = new Set(marcados);
    if (sim) novos.add(id); else novos.delete(id);
    setMarcados(novos);
    setErro(null);
  }

  function conferir(e: FormEvent) {
    e.preventDefault();
    try {
      const mudanca = lerMudancaDigitada(tipo, unidade, texto);
      setPrevia({ ...montarPrevia(escolhidos, mudanca), mudanca });
      ir('conferir');
    } catch (x) {
      if (!(x instanceof ErroDominio)) throw x;
      setErro(x.message);
    }
  }

  function salvar() {
    if (!previa) return;
    setErro(null);
    iniciar(async () => {
      try {
        const r = await mudarPrecosAcao({ itens: previa.linhas.map((l) => ({ id: l.id, precoDe: l.preco })), mudanca: previa.mudanca });
        if (!r.ok) { setErro(r.erro); setDesatualizado(r.desatualizado); return; }
        router.push(`${voltar}${voltar.includes('?') ? '&' : '?'}precos=${r.salvos}`);
      } catch {
        setErro('Não consegui confirmar se os preços foram salvos. Confira a internet e veja a lista do Estoque antes de tentar de novo.');
      }
    });
  }

  function atualizar() {
    router.refresh();
    ir('escolher');
  }

  if (passo === 'escolher') {
    return (
      <section className="painel" aria-labelledby="titulo-passo">
        <h2 id="titulo-passo" ref={titulo} tabIndex={-1}>Escolha os aparelhos</h2>
        <ul className="lista-precos">
          <li>
            <label className="linha-preco">
              <input ref={todos} type="checkbox" checked={n === aparelhos.length}
                onChange={(e) => { setMarcados(new Set(e.target.checked ? aparelhos.map((a) => a.id) : [])); setErro(null); }} />
              <span className="forte">{aparelhos.length === 1 ? 'Escolher' : 'Todos os'} {contarAparelhos(aparelhos.length)}{filtrado ? ' desta busca' : ''}</span>
            </label>
          </li>
          {aparelhos.map((a) => (
            <li key={a.id}>
              <label className="linha-preco">
                <input type="checkbox" checked={marcados.has(a.id)} onChange={(e) => marcar(a.id, e.target.checked)} />
                <Aparelho a={a} />
                <span className="numero forte preco-linha">{a.preco === null ? 'Sem preço' : formatarReais(a.preco)}</span>
              </label>
            </li>
          ))}
        </ul>
        {erro ? <p className="erro" role="alert">{erro}</p> : null}
        <div className="barra-precos">
          <strong aria-live="polite">{n === 0 ? 'Nenhum escolhido' : `${n.toLocaleString('pt-BR')} ${n === 1 ? 'escolhido' : 'escolhidos'}`}</strong>
          <Link href={voltar} className="botao-neutro botao-pequeno">Cancelar</Link>
          <button type="button" className="botao-principal botao-pequeno" onClick={() => (n ? ir('mudar') : setErro('Escolha pelo menos um aparelho.'))}>Continuar</button>
        </div>
      </section>
    );
  }

  if (passo === 'mudar') {
    return (
      <section className="painel" aria-labelledby="titulo-passo">
        <h2 id="titulo-passo" ref={titulo} tabIndex={-1}>Mudar preço de {contarAparelhos(n)}</h2>
        <form className="formulario-precos" onSubmit={conferir} noValidate>
          <fieldset className="campo">
            <legend>O que fazer</legend>
            <div className="pilulas">
              {(Object.keys(TIPOS) as TipoMudanca[]).map((t) => (
                <label key={t} className="pilula pilula-radio">
                  <input type="radio" name="tipo" className="visualmente-oculto" checked={tipo === t} onChange={() => { setTipo(t); setErro(null); }} />{TIPOS[t]}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="quanto-mudar">
            <div className="campo">
              <label htmlFor="valor-mudanca">{tipo === 'fixo' ? 'Preço novo (R$)' : 'Quanto'}</label>
              <input id="valor-mudanca" inputMode="decimal" autoComplete="off" maxLength={14} value={texto} aria-invalid={erro ? true : undefined}
                aria-describedby={erro ? 'erro-mudanca' : undefined} placeholder={tipo !== 'fixo' && unidade === 'percentual' ? 'Ex.: 5' : 'Ex.: 100,00'}
                onChange={(e) => { setTexto(e.target.value); setErro(null); }} />
            </div>
            {tipo === 'fixo' ? null : (
              <div className="pilulas" role="radiogroup" aria-label="Em reais ou porcentagem">
                {(['reais', 'percentual'] as const).map((u) => (
                  <label key={u} className="pilula pilula-radio">
                    <input type="radio" name="unidade" className="visualmente-oculto" aria-label={u === 'reais' ? 'Em reais' : 'Em porcentagem'} checked={unidade === u}
                      onChange={() => { setUnidade(u); setErro(null); }} />{u === 'reais' ? 'R$' : '%'}
                  </label>
                ))}
              </div>
            )}
          </div>
          {tipo !== 'fixo' && unidade === 'percentual' ? <p className="discreto ajuda-precos">O preço novo é arredondado para o real inteiro.</p> : null}
          {tipo === 'fixo' ? <p className="discreto ajuda-precos">Todos os escolhidos ficam com este mesmo preço.</p> : null}
          {erro ? <p id="erro-mudanca" className="erro" role="alert">{erro}</p> : null}
          <div className="barra-precos">
            <button type="button" className="botao-neutro botao-pequeno" onClick={() => ir('escolher')}>Voltar</button>
            <button type="submit" className="botao-principal botao-pequeno">Conferir</button>
          </div>
        </form>
      </section>
    );
  }

  if (!previa) return null;
  const aviso = avisoDaPrevia(previa);
  return (
    <section className="painel" aria-labelledby="titulo-passo">
      <h2 id="titulo-passo" ref={titulo} tabIndex={-1}>Confira antes de salvar</h2>
      {previa.abaixoDoCusto ? (
        <p className="aviso-atencao">{contarAparelhos(previa.abaixoDoCusto)} {previa.abaixoDoCusto === 1 ? 'fica' : 'ficam'} abaixo do custo. Você pode salvar mesmo assim.</p>
      ) : null}
      {aviso ? <p className="discreto ajuda-precos">{aviso}</p> : null}
      <ul className="lista-precos">
        {previa.linhas.map((l) => (
          <li key={l.id} className="linha-preco">
            <Aparelho a={l} abaixo={l.abaixoDoCusto} />
            <span className="numero preco-linha">
              {l.preco === null ? <span className="discreto">Sem preço</span> : <s className="discreto"><span className="visualmente-oculto">De </span>{formatarReais(l.preco)}</s>}
              <span className="visualmente-oculto"> para </span><strong>{formatarReais(l.novo)}</strong>
            </span>
          </li>
        ))}
      </ul>
      {erro ? <p className="erro" role="alert">{erro}</p> : null}
      <div className="barra-precos">
        <button type="button" className="botao-neutro botao-pequeno" disabled={ocupado} onClick={() => ir('mudar')}>Voltar</button>
        {desatualizado
          ? <button type="button" className="botao-principal botao-pequeno" onClick={atualizar}>Atualizar a lista</button>
          : <button type="button" className="botao-principal botao-pequeno" disabled={ocupado} onClick={salvar}>{ocupado ? 'Salvando…' : `Salvar ${contarPrecos(previa.linhas.length)}`}</button>}
      </div>
    </section>
  );
}

function Aparelho({ a, abaixo = false }: { a: AparelhoParaMudar; abaixo?: boolean }) {
  return (
    <span className="aparelho-preco">
      <span className="forte">{a.nome}</span>
      <span className="detalhe-preco">
        <EtiquetaImei imei={a.imei1} serial={a.serial} curta />
        <span className="discreto">{ROTULO_CONDICAO[a.condicao] ?? a.condicao}</span>
        {abaixo ? <span className="situacao abaixo-do-custo">Abaixo do custo</span> : null}
      </span>
    </span>
  );
}
