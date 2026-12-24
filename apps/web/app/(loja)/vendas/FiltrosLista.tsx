'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useTransition, type FormEvent } from 'react';
import { enderecoVendas, PERIODOS, SITUACOES_VENDA, type EnderecoVendas, type PeriodoVendas, type SituacaoVenda } from '@/lib/vendas/filtros.ts';

type Props = {
  /** Os filtros de agora, sem o período quando ele é só o padrão. */
  atual: EnderecoVendas;
  periodo: PeriodoVendas;
  datas: { de: string; ate: string } | null;
  erroPeriodo: string | null;
  vendedores: { id: string; nome: string }[];
  hoje: string;
};

/**
 * Busca, período, vendedor e situação. Tudo vai para o endereço, então
 * recarregar e voltar mantêm a lista. Sem JavaScript, o formulário funciona
 * pelo botão Buscar.
 */
export function FiltrosLista({ atual, periodo, datas, erroPeriodo, vendedores, hoje }: Props) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [buscando, iniciar] = useTransition();
  const { busca = '', vendedor, situacao = 'todas' } = atual;

  // voltar e avançar mudam o endereço sem recriar os campos
  useEffect(() => {
    const valores: Record<string, string> = { busca, vendedor: vendedor ?? '', situacao, de: datas?.de ?? '', ate: datas?.ate ?? '' };
    for (const [nome, valor] of Object.entries(valores)) {
      const campo = form.current?.elements.namedItem(nome);
      if (campo instanceof HTMLInputElement || campo instanceof HTMLSelectElement) campo.value = valor;
    }
  }, [busca, vendedor, situacao, datas?.de, datas?.ate]);

  function aplicar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const texto = (nome: string) => String(d.get(nome) ?? '');
    iniciar(() => router.push(enderecoVendas({
      busca: texto('busca'), periodo: atual.periodo ?? null, de: texto('de'), ate: texto('ate'),
      vendedor: texto('vendedor'), situacao: texto('situacao') as SituacaoVenda,
    }), { scroll: false }));
  }

  return (
    <form ref={form} role="search" aria-label="Buscar e filtrar vendas" action="/vendas" className="filtros-vendas" onSubmit={aplicar} aria-busy={buscando}>
      {atual.periodo ? <input type="hidden" name="periodo" value={atual.periodo} /> : null}
      <div className="busca-estoque">
        <label htmlFor="busca-venda" className="visualmente-oculto">Buscar venda</label>
        <input id="busca-venda" name="busca" type="search" defaultValue={busca} autoComplete="off" maxLength={80} placeholder="Número, cliente ou IMEI" />
        <button type="submit" className="botao-neutro botao-pequeno">Buscar</button>
      </div>
      <nav aria-label="Período" className="filtros-situacao">
        {(Object.keys(PERIODOS) as (keyof typeof PERIODOS)[]).map((p) => (
          <Link key={p} href={enderecoVendas({ ...atual, periodo: p, ...(p === 'datas' && datas ? datas : {}) })} scroll={false}
            className="pilula" aria-current={p === periodo ? 'page' : undefined}>
            {PERIODOS[p]}
          </Link>
        ))}
      </nav>
      <div className="selecao-vendas">
        <label htmlFor="vendedor-venda" className="visualmente-oculto">Vendedor</label>
        <select id="vendedor-venda" name="vendedor" defaultValue={vendedor ?? ''} onChange={(e) => e.currentTarget.form?.requestSubmit()}>
          <option value="">Vendedor: todos</option>
          {vendedores.map((v) => <option key={v.id} value={v.id}>{v.nome}</option>)}
        </select>
        <label htmlFor="situacao-venda" className="visualmente-oculto">Situação</label>
        <select id="situacao-venda" name="situacao" defaultValue={situacao} onChange={(e) => e.currentTarget.form?.requestSubmit()}>
          {(Object.keys(SITUACOES_VENDA) as SituacaoVenda[]).map((s) => <option key={s} value={s}>{SITUACOES_VENDA[s]}</option>)}
        </select>
      </div>
      {periodo === 'datas' && datas ? (
        <div className="datas-vendas">
          <div className="campo"><label htmlFor="vendas-de">De</label><input id="vendas-de" name="de" type="date" max={hoje} defaultValue={datas.de} /></div>
          <div className="campo"><label htmlFor="vendas-ate">Até</label><input id="vendas-ate" name="ate" type="date" max={hoje} defaultValue={datas.ate} /></div>
          <button type="submit" className="botao-neutro botao-pequeno">Ver período</button>
          {erroPeriodo ? <p className="erro" role="alert">{erroPeriodo}</p> : null}
        </div>
      ) : null}
    </form>
  );
}
