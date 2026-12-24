'use client';

import { useEffect, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { CadastrarModelo } from './CadastrarModelo.tsx';
import {
  agruparModelos, capacidadesDe, coresDe, escolhaCompleta, escolher, faltaNaEscolha, lerEscolha, rotuloCapacidade, rotuloModelo, sugerirModelos,
  textoDaEscolha, type Escolha, type ModeloCatalogo, type ModoEscolha,
} from '@/lib/modelos/escolha.ts';

interface Props {
  id: string;
  /** Nome do campo para leitor de tela, quando não há <label> visível. */
  rotulo?: string;
  texto: string;
  mudar: (texto: string) => void;
  modelos: readonly ModeloCatalogo[];
  modo: ModoEscolha;
  /** Cadastrar o que falta no catálogo. null: a pessoa não tem a permissão. A OS não usa: aceita o texto digitado. */
  cadastro?: { marcas: string[]; aoCadastrar: (m: ModeloCatalogo) => void } | null;
  invalido?: boolean;
  placeholder?: string;
  /** Elemento largo onde as opções abrem no computador (linha embaixo do aparelho, na Entrada). */
  painelLargo?: string;
}

const SEM_PERMISSAO = 'Este modelo não está no catálogo. Peça a quem faz a entrada no estoque (dono ou gerente) para cadastrar.';

/** Modelo em três toques: digita e toca no modelo, na capacidade e na cor. O mesmo na Entrada, na Troca e na OS. */
export function SeletorModelo({ id, rotulo, texto, mudar, modelos, modo, cadastro, invalido, placeholder, painelLargo }: Props) {
  const familias = useMemo(() => agruparModelos(modelos), [modelos]);
  const [aberto, setAberto] = useState(false);
  // null: ainda está escolhendo o modelo na lista
  const [escolha, setEscolha] = useState<Escolha | null>(null);
  const [falta, setFalta] = useState<{ nome: string; capacidade: string; cor: string } | null>(null);
  const [semPermissao, setSemPermissao] = useState(false);
  // o texto mudou por fora (rascunho, linha removida, IMEI conhecido): fecha o que estava aberto
  const [visto, setVisto] = useState(texto);
  if (visto !== texto) { setVisto(texto); fechar(); }
  const campo = useRef<HTMLInputElement>(null);
  const raiz = useRef<HTMLDivElement>(null);
  const painel = useRef<HTMLDivElement>(null);
  const focar = useRef<'opcao' | 'trocar' | null>(null);

  useEffect(() => {
    if (!focar.current) return;
    const alvo = focar.current === 'opcao' ? painel.current?.querySelector('button') : raiz.current?.querySelector<HTMLElement>('.trocar-modelo');
    focar.current = null;
    alvo?.focus({ preventScroll: true });
  });

  function fechar() { setAberto(false); setEscolha(null); setFalta(null); setSemPermissao(false); }
  function gravar(t: string) { setVisto(t); mudar(t); }

  function digitar(t: string) {
    setFalta(null); setSemPermissao(false);
    const e = lerEscolha(familias, t);
    // só o nome do modelo ainda pode virar outro ("iPhone 13" → "iPhone 13 Pro"): segue na lista
    if (e && (e.capacidade || e.cor)) {
      const pronta = escolhaCompleta(e);
      gravar(pronta ? textoDaEscolha(e) : t);
      setEscolha(pronta ? null : e);
      setAberto(!pronta);
      return;
    }
    gravar(t);
    setEscolha(null);
    setAberto(!(e && escolhaCompleta(e) && sugerirModelos(familias, t, modo).itens.length === 1));
  }

  function tocar(e: Escolha) {
    gravar(textoDaEscolha(e));
    setSemPermissao(false);
    if (escolhaCompleta(e)) { focar.current = 'trocar'; fechar(); return; }
    focar.current = escolha ? null : 'opcao';
    setEscolha(e);
    setAberto(true);
  }

  function abrir() {
    const e = lerEscolha(familias, texto);
    const temOpcao = e && (capacidadesDe(e.familia).length > 1 || coresDe(e.familia, e.capacidade).length > 1);
    setEscolha(temOpcao ? escolher(e, {}, modo) : null);
    setAberto(true);
  }

  function abrirCadastro(nome: string, capacidade = '', cor = '') {
    if (cadastro) setFalta({ nome, capacidade, cor }); else setSemPermissao(true);
  }

  /** Foi para outro campo: recolhe. Em botão não, porque a tela andaria debaixo do toque. */
  function saiu(ev: FocusEvent) {
    const para = ev.relatedTarget;
    if (falta || !(para instanceof HTMLElement) || raiz.current?.contains(para) || painel.current?.contains(para)) return;
    if (para.matches('input:not([type=checkbox], [type=radio]), select, textarea')) fechar();
  }

  const sugestoes = aberto && !escolha ? sugerirModelos(familias, texto, modo) : { itens: [], mais: false };
  const digitou = texto.trim().length > 1;
  const lida = !aberto && digitou ? lerEscolha(familias, texto) : null;
  const noCatalogo = useMemo(() => new Set(modelos.map((m) => rotuloModelo(m).toLowerCase())), [modelos]);
  const pronto = modo === 'os' || noCatalogo.has(texto.trim().toLowerCase());

  function teclaNoCampo(ev: KeyboardEvent) {
    if (!aberto) return;
    if (ev.key === 'Enter') {
      ev.preventDefault(); // a lista está aberta: Enter escolhe, não salva a tela
      const primeira = sugestoes.itens[0];
      if (primeira) tocar(primeira.escolha); else if (modo === 'os') fechar();
    } else if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      painel.current?.querySelector('button')?.focus();
    }
  }
  function setas(ev: KeyboardEvent<HTMLUListElement>) {
    if (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp') return;
    ev.preventDefault();
    const botoes = [...ev.currentTarget.querySelectorAll('button')];
    const n = botoes.indexOf(document.activeElement as HTMLButtonElement) + (ev.key === 'ArrowDown' ? 1 : -1);
    if (n < 0) campo.current?.focus(); else botoes[n]?.focus();
  }

  const capacidades = escolha ? capacidadesDe(escolha.familia) : [];
  const cores = escolha ? coresDe(escolha.familia, escolha.capacidade) : [];
  function grupo<T extends string | number>(titulo: string, opcoes: (T | null)[], atual: T | null | undefined, nome: (x: T) => string, sem: string, aoTocar: (x: T | null) => void, outra: () => void) {
    if (opcoes.length === 1 && opcoes[0] === null) return null;
    const lista: (T | null)[] = modo === 'os' ? [...opcoes.filter((x) => x !== null), null] : opcoes;
    return (
      <div className="grupo-opcoes">
        <span className="rotulo-campo" id={`${id}-${titulo}`}>{titulo}</span>
        <div className="opcoes-modelo" role="group" aria-labelledby={`${id}-${titulo}`}>
          {lista.map((x) => (
            <button key={x ?? ''} type="button" className={`pilula${x === null ? ' pilula-inativa' : ''}`} aria-pressed={atual === x} onClick={() => aoTocar(x)}>
              {x === null ? (modo === 'os' ? 'Não sei' : sem) : nome(x)}
            </button>
          ))}
          {modo === 'estoque' ? <button type="button" className="pilula pilula-inativa" onClick={outra}>Outra</button> : null}
        </div>
      </div>
    );
  }

  let conteudo = null;
  if (falta && cadastro) {
    conteudo = (
      <CadastrarModelo texto={[falta.nome, falta.capacidade].filter(Boolean).join(' ')} corInicial={falta.cor} marcas={cadastro.marcas} aoCancelar={() => setFalta(null)}
        aoCadastrar={(m) => { gravar(rotuloModelo(m)); cadastro.aoCadastrar(m); focar.current = 'trocar'; fechar(); }} />
    );
  } else if (escolha) {
    const cap = escolha.capacidade ? rotuloCapacidade(escolha.capacidade) : '';
    conteudo = (
      <>
        {grupo('Capacidade', capacidades, escolha.capacidade, rotuloCapacidade, 'Sem capacidade', (x) => tocar(escolher(escolha, { capacidade: x }, modo)),
          () => abrirCadastro(escolha.familia.nome, '', escolha.cor ?? ''))}
        {grupo('Cor', cores, escolha.cor, (x: string) => x, 'Sem cor', (x) => tocar(escolher(escolha, { cor: x }, modo)),
          () => abrirCadastro(escolha.familia.nome, cap))}
      </>
    );
  } else if (sugestoes.itens.length > 0 || digitou) {
    conteudo = (
      <>
        <ul className="lista-modelos" onKeyDown={setas}>
          {sugestoes.itens.map((s) => <li key={s.rotulo}><button type="button" onClick={() => tocar(s.escolha)}>{s.rotulo}</button></li>)}
          {modo === 'os' ? (
            <li><button type="button" className="acao-lista-modelos" onClick={() => { focar.current = 'trocar'; fechar(); }}>Usar “{texto.trim()}” como digitei</button></li>
          ) : sugestoes.itens.length === 0 ? (
            <li><button type="button" className="acao-lista-modelos" onClick={() => abrirCadastro(texto.trim())}>Cadastrar “{texto.trim()}” como modelo novo</button></li>
          ) : null}
        </ul>
        {sugestoes.mais ? <p className="ajuda">Tem mais opções: continue digitando.</p> : null}
      </>
    );
  }
  const caixa = aberto && conteudo ? (
    <div ref={painel} className="painel-modelo" onBlur={saiu}>
      {conteudo}
      {semPermissao ? <p className="aviso-atencao" role="status">{SEM_PERMISSAO}</p> : null}
    </div>
  ) : null;
  // só abre depois de um toque, então aqui já é navegador
  const largo = caixa && painelLargo && window.matchMedia('(min-width: 900px)').matches ? document.getElementById(painelLargo) : null;

  return (
    <div ref={raiz} className="seletor-modelo">
      <div className="campo-modelo">
        <input ref={campo} id={id} aria-label={rotulo} autoComplete="off" value={texto} placeholder={placeholder} aria-invalid={invalido ? true : undefined}
          onChange={(e) => digitar(e.target.value)} onKeyDown={teclaNoCampo} onBlur={saiu}
          onClick={() => { if (!aberto && digitou) { abrir(); campo.current?.select(); } }} />
        {!aberto && digitou ? (
          <button type="button" className="link-botao link-acao trocar-modelo" aria-label={`${pronto ? 'Trocar' : 'Escolher'} o modelo${rotulo ? `: ${texto}` : ''}`} onClick={abrir}>
            {pronto ? 'Trocar' : 'Escolher'}
          </button>
        ) : null}
      </div>
      {!aberto && digitou && !pronto && !invalido ? <p className="ajuda">{lida ? faltaNaEscolha(lida) : 'Este modelo não está no catálogo.'}</p> : null}
      {caixa && largo ? createPortal(caixa, largo) : caixa}
    </div>
  );
}
