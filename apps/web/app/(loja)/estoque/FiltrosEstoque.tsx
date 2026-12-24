'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition, type FormEvent } from 'react';
import { formatarReais } from '@gestorcell/core';
import {
  avisoDeFora, CONDICOES, enderecoEstoque, etiquetasDosFiltros, lerFiltros, ORDENS, ordensDaSituacao, parametrosDe, SEM_FILTROS, SITUACOES,
  type Condicao, type ContagemEstoque, type FiltrosEstoque as Filtros, type Situacao,
} from '@/lib/estoque/filtros.ts';

const ESPERA_MS = 300;
const noCampo = (v: number | null) => (v === null ? '' : formatarReais(v).replace('R$ ', ''));

/** Situação, busca, filtros e ordem. Tudo vai para o endereço, então recarregar e voltar mantêm a lista. */
export function FiltrosEstoque({ filtros, contagem }: { filtros: Filtros; contagem: ContagemEstoque }) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const situacoes = useRef<HTMLElement>(null);
  const parar = useRef<() => void>(() => {});
  const [aberto, setAberto] = useState(false);
  const [erro, setErro] = useState(filtros.erro);
  /** null: contando ou sem resposta; o botão fica sem número. */
  const [previa, setPrevia] = useState<ContagemEstoque | null>(contagem);
  const [buscando, iniciar] = useTransition();
  const etiquetas = etiquetasDosFiltros(filtros);
  const daLista = JSON.stringify([filtros, contagem]);

  // mudou a lista (etiqueta, situação, voltar e avançar): os campos acompanham
  useEffect(() => {
    const [f, c] = JSON.parse(daLista) as [Filtros, ContagemEstoque];
    parar.current();
    const valores: Record<string, string> = {
      busca: f.textoBusca, ordem: f.ordem, preco_de: noCampo(f.precoDe), preco_ate: noCampo(f.precoAte), bateria: f.bateriaMin === null ? '' : String(f.bateriaMin),
    };
    for (const campo of form.current?.elements ?? []) {
      if (campo instanceof HTMLInputElement && campo.name === 'condicao') campo.checked = f.condicoes.includes(campo.value as Condicao);
      // com erro, o que a pessoa digitou fica no campo para ela corrigir
      else if ((campo instanceof HTMLInputElement || campo instanceof HTMLSelectElement) && !f.erro && Object.hasOwn(valores, campo.name)) campo.value = valores[campo.name]!;
    }
    setErro(f.erro);
    if (f.erro) setAberto(true);
    setPrevia(c);
  }, [daLista]);

  useEffect(() => () => parar.current(), []);

  // no celular as situações deslizam: a escolhida aparece
  useEffect(() => {
    const nav = situacoes.current;
    const atual = nav?.querySelector<HTMLElement>('[aria-current]');
    if (nav && atual) nav.scrollLeft = atual.offsetLeft - (nav.clientWidth - atual.offsetWidth) / 2;
  }, [filtros.situacao]);

  const ler = (f: HTMLFormElement) => lerFiltros(parametrosDe(new FormData(f)));

  function contar(f: HTMLFormElement) {
    parar.current();
    setPrevia(null);
    setErro(null);
    const novos = ler(f);
    if (novos.erro) return; // digitando ainda: a frase aparece ao aplicar
    const cancelar = new AbortController();
    const espera = setTimeout(() => {
      fetch('/api/estoque/contagem', {
        method: 'POST', headers: { 'content-type': 'application/json' }, signal: cancelar.signal,
        body: JSON.stringify({ filtros: enderecoEstoque(novos).split('?')[1] ?? '' }),
      }).then(async (r) => {
        if (!r.ok || r.redirected) return;
        const c = (await r.json()) as ContagemEstoque;
        if (!cancelar.signal.aborted) setPrevia(c);
      }).catch(() => {}); // sem a prévia, o botão continua aplicando
    }, ESPERA_MS);
    parar.current = () => { clearTimeout(espera); cancelar.abort(); };
  }

  function aplicar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const novos = ler(e.currentTarget);
    setErro(novos.erro);
    if (novos.erro) { setAberto(true); return; }
    setAberto(false);
    iniciar(() => router.push(enderecoEstoque(novos), { scroll: false }));
  }

  const aviso = previa ? avisoDeFora(previa) : null;
  return (
    <>
      <nav ref={situacoes} aria-label="Filtrar por situação" className="filtros-situacao filtros-rolaveis situacoes-estoque">
        {(Object.keys(SITUACOES) as Situacao[]).map((sit) => (
          <Link key={sit} href={enderecoEstoque({ ...filtros, situacao: sit, pagina: 1 })} className="pilula" aria-current={sit === filtros.situacao ? 'page' : undefined}>
            {SITUACOES[sit].rotulo}
          </Link>
        ))}
      </nav>
      <form ref={form} role="search" aria-label="Buscar e filtrar aparelhos" action="/estoque" className="filtros-estoque" onSubmit={aplicar} aria-busy={buscando}>
        {filtros.situacao !== 'estoque' ? <input type="hidden" name="situacao" value={filtros.situacao} /> : null}
        <div className="busca-estoque">
          <label htmlFor="busca" className="visualmente-oculto">Buscar no estoque</label>
          <input id="busca" name="busca" type="search" defaultValue={filtros.textoBusca} inputMode="search" autoComplete="off" maxLength={80}
            placeholder="IMEI, modelo, cor ou fornecedor" />
          <button type="submit" className="botao-neutro botao-pequeno">Buscar</button>
        </div>
        <div className="acoes-filtros">
          <button type="button" className="botao-neutro botao-pequeno botao-filtros" aria-expanded={aberto} aria-controls="painel-filtros" onClick={() => setAberto(!aberto)}>
            Filtros{etiquetas.length ? ` · ${etiquetas.length}` : ''}
          </button>
          <label htmlFor="ordem" className="visualmente-oculto">Ordem</label>
          <select id="ordem" name="ordem" defaultValue={filtros.ordem} onChange={(e) => e.currentTarget.form?.requestSubmit()}>
            {ordensDaSituacao(filtros.situacao).map((o) => <option key={o} value={o}>{ORDENS[o]}</option>)}
          </select>
        </div>
        <div id="painel-filtros" className="painel-filtros" hidden={!aberto} onChange={(e) => contar(e.currentTarget.closest('form')!)}>
          <fieldset className="campo">
            <legend>Condição</legend>
            <div className="pilulas">
              {(Object.keys(CONDICOES) as Condicao[]).map((c) => (
                <label key={c} className="pilula pilula-marcar">
                  <input type="checkbox" name="condicao" value={c} defaultChecked={filtros.condicoes.includes(c)} />{CONDICOES[c]}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="campo">
            <legend>Preço (R$)</legend>
            <div className="faixa-preco">
              <input name="preco_de" aria-label="Preço de" inputMode="decimal" autoComplete="off" maxLength={14} placeholder="De" defaultValue={noCampo(filtros.precoDe)} />
              <input name="preco_ate" aria-label="Preço até" inputMode="decimal" autoComplete="off" maxLength={14} placeholder="Até" defaultValue={noCampo(filtros.precoAte)} />
            </div>
          </fieldset>
          <div className="campo">
            <label htmlFor="bateria-min">Bateria a partir de (%)</label>
            <input id="bateria-min" name="bateria" inputMode="numeric" autoComplete="off" maxLength={4} placeholder="Ex.: 85" defaultValue={filtros.bateriaMin ?? ''} />
          </div>
          <button type="submit" className="botao-principal botao-pequeno">
            <span aria-live="polite">{!previa ? 'Ver aparelhos' : previa.total === 0 ? 'Nenhum aparelho' : `Ver ${previa.total.toLocaleString('pt-BR')} ${previa.total === 1 ? 'aparelho' : 'aparelhos'}`}</span>
          </button>
          {erro ? <p className="erro" role="alert">{erro}</p> : aviso ? <p className="discreto aviso-de-fora">{aviso}</p> : null}
        </div>
      </form>
      {etiquetas.length ? (
        <div className="etiquetas-filtros" role="group" aria-label="Filtros ligados">
          {etiquetas.map((t) => (
            <Link key={t.rotulo} href={t.semEla} scroll={false} className="pilula etiqueta-filtro" aria-label={`Tirar o filtro ${t.rotulo}`}>
              {t.rotulo}<span aria-hidden="true">×</span>
            </Link>
          ))}
          <Link href={enderecoEstoque({ ...filtros, ...SEM_FILTROS })} scroll={false} className="limpar-filtros">Limpar filtros</Link>
        </div>
      ) : null}
    </>
  );
}
