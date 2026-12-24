'use client';

import { useEffect, useRef, useState } from 'react';
import { formatarWhatsapp } from '@gestorcell/core';
import { buscarIndicadorAcao } from '@/lib/clientes/acoes.ts';
import { buscaDeClienteValida } from '@/lib/clientes/regras.ts';

export interface Indicador { id: string; nome: string; whatsapp: string | null }

/**
 * "Indicado por": lista os clientes da loja enquanto digita e grava o escolhido
 * pelo id (nome repetido não confunde). Só vai no envio o que mudou: sem
 * mexer, ou em "Trocar" sem escolher ninguém, a indicação fica como está.
 */
export function CampoIndicadoPor({ clienteId, atual }: { clienteId?: string | undefined; atual: Indicador | null }) {
  const [escolhido, setEscolhido] = useState<Indicador | null>(atual);
  /** Quem estava escolhido antes do "Trocar". */
  const [anterior, setAnterior] = useState<Indicador | null>(null);
  const [busca, setBusca] = useState('');
  const [achados, setAchados] = useState<Indicador[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  const campo = useRef<HTMLInputElement>(null);
  const botaoTrocar = useRef<HTMLButtonElement>(null);
  const focar = useRef(false);

  useEffect(() => {
    if (!focar.current) return;
    focar.current = false;
    (escolhido ? botaoTrocar.current : campo.current)?.focus();
  }, [escolhido]);

  useEffect(() => {
    setAchados(null);
    setFalhou(false);
    if (!buscaDeClienteValida(busca)) return;
    let vale = true;
    const h = setTimeout(() => {
      buscarIndicadorAcao(busca, clienteId ?? null).then((r) => { if (vale) setAchados(r); }, () => { if (vale) setFalhou(true); });
    }, 250);
    return () => { vale = false; clearTimeout(h); };
  }, [busca, clienteId]);

  function mudar(novo: Indicador | null, antes: Indicador | null) {
    focar.current = true;
    setEscolhido(novo);
    setAnterior(antes);
    setBusca('');
  }

  if (escolhido) {
    return (
      <div className="campo" role="group" aria-labelledby="cli-indicado-rotulo">
        <span className="rotulo-campo" id="cli-indicado-rotulo">Indicado por (opcional)</span>
        {escolhido.id !== atual?.id ? <input type="hidden" name="indicadoPorId" value={escolhido.id} /> : null}
        <p><span className="forte">{escolhido.nome}</span>{escolhido.whatsapp ? ` · ${formatarWhatsapp(escolhido.whatsapp)}` : ''}</p>
        <div className="linha-acao">
          <button ref={botaoTrocar} type="button" className="link-botao" onClick={() => mudar(null, escolhido)}>Trocar</button>
          <button type="button" className="link-botao" onClick={() => mudar(null, null)}>Tirar</button>
        </div>
      </div>
    );
  }

  // "Trocar" sem escolher ninguém: vale quem estava antes
  const manter = anterior !== null && busca.trim() === '';
  return (
    <div className="campo">
      <label htmlFor="cli-indicado">Indicado por (opcional)</label>
      {manter && anterior.id !== atual?.id ? <input type="hidden" name="indicadoPorId" value={anterior.id} /> : null}
      <input ref={campo} id="cli-indicado" name={manter ? undefined : 'indicadoPor'} maxLength={160} value={busca} onChange={(e) => setBusca(e.target.value)}
        autoComplete="off" placeholder="Nome ou WhatsApp do cliente" aria-describedby="cli-indicado-ajuda" />
      {achados && achados.length > 0 ? (
        <ul className="resultados-pdv" aria-label="Clientes encontrados">
          {achados.map((c) => (
            <li key={c.id}><button type="button" className="resultado-pdv" onClick={() => mudar(c, null)}>
              <span className="forte">{c.nome}</span><span className="discreto">{c.whatsapp ? formatarWhatsapp(c.whatsapp) : 'Sem WhatsApp'}</span>
            </button></li>
          ))}
        </ul>
      ) : null}
      <p className="ajuda" id="cli-indicado-ajuda" aria-live="polite">
        {falhou ? 'Não deu para buscar agora. Confira a internet e digite de novo.'
          : achados?.length === 0 ? 'Nenhum cliente encontrado. Quem indicou precisa já ser cliente.'
            : achados ? 'Toque em quem indicou.' : 'Quem indicou a loja. Precisa já ser cliente.'}
      </p>
      {anterior ? <button type="button" className="link-botao" onClick={() => mudar(anterior, null)}>Manter {anterior.nome}</button> : null}
    </div>
  );
}
