'use client';

import { useEffect, useState, useTransition } from 'react';
import { formatarCpf, formatarWhatsapp } from '@gestorcell/core';
import { buscarVendedoresAcao, criarVendedorAcao } from '@/lib/entrada/acoes.ts';
import type { VendedorCliente as Vendedor } from '@/lib/entrada/salvar.ts';

interface Props {
  vendedor: Vendedor | null;
  cpf: string;
  aoEscolher: (v: Vendedor | null) => void;
  aoMudarCpf: (cpf: string) => void;
  erroCliente?: string | undefined;
  erroCpf?: string | undefined;
}

/** Compra de cliente: quem vende o aparelho (busca ou cadastro rápido) e o CPF que vai no termo. */
export function VendedorCliente({ vendedor, cpf, aoEscolher, aoMudarCpf, erroCliente, erroCpf }: Props) {
  const [busca, setBusca] = useState('');
  const [achados, setAchados] = useState<Vendedor[] | null>(null);
  const [novo, setNovo] = useState<{ nome: string; whatsapp: string } | null>(null);
  const [erro, setErro] = useState('');
  const [salvando, iniciar] = useTransition();

  useEffect(() => {
    const t = busca.trim();
    if (t.length < 2) { setAchados(null); return; }
    let vale = true;
    const h = setTimeout(() => { void buscarVendedoresAcao(t).then((r) => { if (vale) setAchados(r); }); }, 250);
    return () => { vale = false; clearTimeout(h); };
  }, [busca]);

  function escolher(v: Vendedor) {
    aoEscolher(v);
    aoMudarCpf(v.documento ? formatarCpf(v.documento) : '');
    setBusca(''); setAchados(null); setNovo(null); setErro('');
  }

  function cadastrar() {
    if (!novo) return;
    iniciar(async () => {
      const r = await criarVendedorAcao(novo);
      if (r.cliente) escolher(r.cliente);
      else setErro(r.erro ?? 'Não deu para cadastrar. Tente de novo.');
    });
  }

  return (
    <div className="vendedor-cliente">
      {vendedor ? (
        <p className="cliente-escolhido">
          <span className="forte">{vendedor.nome}</span>
          {vendedor.whatsapp ? <span className="discreto">{formatarWhatsapp(vendedor.whatsapp)}</span> : null}
          <button type="button" className="link-botao" onClick={() => { aoEscolher(null); aoMudarCpf(''); }}>Trocar</button>
        </p>
      ) : novo ? (
        <div className="grade-campos">
          <div className="campo">
            <label htmlFor="vendedor-nome">Nome de quem vende</label>
            <input id="vendedor-nome" value={novo.nome} maxLength={160} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} />
          </div>
          <div className="campo">
            <label htmlFor="vendedor-whatsapp">WhatsApp</label>
            <input id="vendedor-whatsapp" inputMode="tel" placeholder="(11) 98765-4321" value={novo.whatsapp} onChange={(e) => setNovo({ ...novo, whatsapp: e.target.value })} />
          </div>
          <div className="linha-acao">
            <button type="button" className="botao-neutro botao-pequeno" disabled={salvando} onClick={cadastrar}>{salvando ? 'Salvando…' : 'Salvar cliente'}</button>
            <button type="button" className="link-botao" onClick={() => setNovo(null)}>Cancelar</button>
          </div>
        </div>
      ) : (
        <div className="campo">
          <label htmlFor="busca-vendedor">Cliente que vende (nome, WhatsApp ou CPF)</label>
          <input id="busca-vendedor" value={busca} autoComplete="off" onChange={(e) => setBusca(e.target.value)} aria-invalid={erroCliente ? true : undefined} />
          {achados && achados.length > 0 ? (
            <ul className="lista-escolha" aria-label="Clientes encontrados">
              {achados.map((v) => (
                <li key={v.id}>
                  <button type="button" className="link-botao" onClick={() => escolher(v)}>
                    {v.nome}{v.whatsapp ? ` · ${formatarWhatsapp(v.whatsapp)}` : ''}{v.documento ? ` · CPF ${formatarCpf(v.documento)}` : ''}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {achados && achados.length === 0 ? <p className="ajuda">Nenhum cliente com esse nome.</p> : null}
          <p className="ajuda">
            <button type="button" className="link-botao link-acao" onClick={() => setNovo({ nome: /\d/.test(busca) ? '' : busca.trim(), whatsapp: /\d/.test(busca) ? busca.trim() : '' })}>
              Cadastrar cliente novo
            </button>
          </p>
          {erroCliente ? <p className="erro">{erroCliente}</p> : null}
        </div>
      )}
      {erro ? <p className="erro" role="alert">{erro}</p> : null}
      {vendedor ? (
        <div className="campo">
          <label htmlFor="vendedor-cpf">CPF de quem vende</label>
          <input id="vendedor-cpf" inputMode="numeric" placeholder="000.000.000-00" value={cpf} onChange={(e) => aoMudarCpf(e.target.value)}
            aria-describedby="vendedor-cpf-ajuda" aria-invalid={erroCpf ? true : undefined} />
          <p id="vendedor-cpf-ajuda" className="ajuda">Vai no termo de compra e fica no cadastro do cliente.</p>
          {erroCpf ? <p className="erro">{erroCpf}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
