'use client';

import { useActionState, useEffect, useRef, useState, useTransition } from 'react';
import { formatarPercentualBps, formatarReais } from '@gestorcell/core';
import { Formulario } from '@/components/Formulario.tsx';
import { buscarClientesCrediarioAcao, configCrediarioAcao, definirLimiteAcao, receberParcelaAcao, type EstadoConta } from '@/lib/financeiro/acoes.ts';

const reais = (c: number) => (c / 100).toFixed(2).replace('.', ',');
const Aviso = ({ e }: { e: EstadoConta }) => (e.erro ? <p className="erro" role="alert">{e.erro}</p> : e.ok ? <p className="aviso-ok" role="status">{e.ok}</p> : null);

export function ReceberParcela({ id, titulo, parcial, falta, encargos, hoje, contas, contaPadrao, voltar }: {
  id: string; titulo: string; parcial: boolean; falta: number; encargos: number; hoje: string; contas: { id: string; nome: string }[]; contaPadrao: string; voltar: string;
}) {
  const [estado, acao, enviando] = useActionState<EstadoConta, FormData>(receberParcelaAcao, {});
  const [direto, setDireto] = useState(false);
  return (
    <section className="receber-parcela" id="receber" aria-labelledby="t-receber">
      <h3 id="t-receber">{titulo}</h3>
      <Formulario action={acao} estado={estado} className="formulario-acao sem-borda">
        <input type="hidden" name="id" value={id} />
        <div className="grade-campos">
          <div className="campo">
            <label htmlFor="cred-valor">{parcial ? 'Valor recebido agora (R$)' : 'Valor da parcela recebido (R$)'}</label>
            <input id="cred-valor" name="valor" inputMode="decimal" defaultValue={parcial ? '' : reais(falta)} placeholder={parcial ? `até ${reais(falta)}` : undefined} autoFocus={parcial} required={parcial} />
          </div>
          <div className="campo"><label htmlFor="cred-destino">Recebido em</label>
            <select id="cred-destino" name="destino" defaultValue="caixa:dinheiro" onChange={(e) => setDireto(e.target.value.startsWith('conta:'))}>
              <option value="caixa:dinheiro">Caixa de hoje · dinheiro</option>
              <option value="caixa:pix">Caixa de hoje · Pix</option>
              {contas.map((c) => <option key={c.id} value={`conta:${c.id}`}>Direto na conta {c.nome}{c.id === contaPadrao ? ' (padrão)' : ''}</option>)}
            </select>
            <p className="ajuda">No balcão, entra no caixa aberto. Depósito ou Pix sem vir à loja: direto na conta.</p></div>
          {direto ? <div className="campo"><label htmlFor="cred-data">Data</label><input id="cred-data" name="data" type="date" max={hoje} defaultValue={hoje} /></div> : null}
        </div>
        {encargos > 0 ? (
          <label className="opcao"><input type="checkbox" name="encargos" value="sim" defaultChecked /> Cobrar multa e juros ({formatarReais(encargos)} sobre o total)</label>
        ) : null}
        <Aviso e={estado} />
        <div className="linha-acao">
          <button type="submit" className="botao-principal botao-pequeno" disabled={enviando}>Registrar recebimento</button>
          <a href={voltar} className="botao-neutro botao-pequeno">Cancelar</a>
        </div>
      </Formulario>
    </section>
  );
}

export function DefinirLimite() {
  const [estado, acao, enviando] = useActionState<EstadoConta, FormData>(definirLimiteAcao, {});
  const [busca, setBusca] = useState('');
  const [achados, setAchados] = useState<{ id: string; nome: string; whatsapp: string | null; limite: number | null }[]>([]);
  const [cliente, setCliente] = useState<{ id: string; nome: string; limite: number | null } | null>(null);
  const [, iniciar] = useTransition();
  const pedido = useRef(0);
  useEffect(() => {
    if (cliente || busca.trim().length < 2) { setAchados([]); return; }
    const n = ++pedido.current;
    const t = setTimeout(() => iniciar(async () => { const r = await buscarClientesCrediarioAcao(busca); if (n === pedido.current) setAchados(r); }), 250);
    return () => clearTimeout(t);
  }, [busca, cliente]);
  useEffect(() => { if (estado.ok) { setCliente(null); setBusca(''); } }, [estado]);
  return (
    <Formulario action={acao} estado={estado} className="formulario-acao sem-borda" aria-label="Definir limite">
      {cliente ? (
        <p className="linha-acao"><span className="forte">{cliente.nome}</span><button type="button" className="link-botao" onClick={() => setCliente(null)}>Trocar</button>
          <input type="hidden" name="clienteId" value={cliente.id} /></p>
      ) : (
        <div className="campo">
          <label htmlFor="limite-busca">Cliente</label>
          <input id="limite-busca" value={busca} autoComplete="off" placeholder="Nome ou WhatsApp" onChange={(e) => setBusca(e.target.value)} />
          {achados.length ? (
            <ul className="resultados-pdv">
              {achados.map((a) => <li key={a.id}><button type="button" className="resultado-pdv" onClick={() => setCliente(a)}><span className="forte">{a.nome}</span><span className="discreto">{a.limite !== null ? `limite ${formatarReais(a.limite)}` : 'sem limite'}</span></button></li>)}
            </ul>
          ) : null}
        </div>
      )}
      <div className="grade-campos">
        <div className="campo">
          <label htmlFor="limite-valor">Limite de crediário (R$)</label>
          <input id="limite-valor" name="limite" inputMode="decimal" key={cliente?.id ?? 'novo'} defaultValue={cliente?.limite !== null && cliente?.limite !== undefined ? reais(cliente.limite) : ''} placeholder="Vazio: sem crediário" />
        </div>
      </div>
      <Aviso e={estado} />
      <div className="linha-acao"><button type="submit" className="botao-neutro botao-pequeno" disabled={enviando || !cliente}>Salvar limite</button></div>
    </Formulario>
  );
}

export function ConfigCrediario({ multaBps, jurosMesBps }: { multaBps: number; jurosMesBps: number }) {
  const [estado, acao, enviando] = useActionState<EstadoConta, FormData>(configCrediarioAcao, {});
  return (
    <Formulario action={acao} estado={estado} className="formulario-acao sem-borda" noValidate>
      <div className="grade-campos">
        <div className="campo"><label htmlFor="cred-multa">Multa (%)</label><input id="cred-multa" name="multa" inputMode="decimal" defaultValue={formatarPercentualBps(multaBps)} /><p className="ajuda">Até 2%, pelo Código de Defesa do Consumidor.</p></div>
        <div className="campo"><label htmlFor="cred-juros">Juros ao mês (%)</label><input id="cred-juros" name="juros" inputMode="decimal" defaultValue={formatarPercentualBps(jurosMesBps)} /></div>
      </div>
      <Aviso e={estado} />
      <div className="linha-acao"><button type="submit" className="botao-neutro botao-pequeno" disabled={enviando}>Salvar multa e juros</button></div>
    </Formulario>
  );
}
