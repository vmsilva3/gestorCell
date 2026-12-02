'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { CHECKLIST_ENTRADA_OS, ROTULO_STATUS_OS, type ChaveChecklistOs, type EstadoChecklistOs } from '@gestorcell/core';
import { abrirOsAcao, aparelhoPorCodigoAcao, buscarClientesOsAcao, criarClienteOsAcao } from '@/lib/os/acoes.ts';
import type { AparelhoConhecido, InicioOsAparelho } from '@/lib/os/dados.ts';
import type { ClienteNaVenda } from '@/lib/vendas/dados.ts';

interface Props {
  modelos: { id: string; rotulo: string }[];
  defeitos: string[];
  origens: string[];
  tecnicos: { id: string; nome: string }[];
  hoje: string;
  /** Veio da ficha do aparelho: cliente da última venda e IMEI ou série. */
  inicial?: InicioOsAparelho | null;
}

export function NovaOs({ modelos, defeitos, origens, tecnicos, hoje, inicial = null }: Props) {
  const [cliente, setCliente] = useState<ClienteNaVenda | null>(inicial?.cliente ?? null);
  const [buscaCliente, setBuscaCliente] = useState('');
  const [clientes, setClientes] = useState<ClienteNaVenda[] | null>(null);
  const [novoCliente, setNovoCliente] = useState<{ nome: string; whatsapp: string; origem: string } | null>(null);
  const [codigo, setCodigo] = useState(inicial?.codigo ?? '');
  const [conhecido, setConhecido] = useState<AparelhoConhecido | null>(null);
  const [aparelho, setAparelho] = useState(inicial?.aparelho ?? '');
  const [tipo, setTipo] = useState<'nova' | 'garantia'>('nova');
  const [origemNumero, setOrigemNumero] = useState('');
  const [marcados, setMarcados] = useState<string[]>([]);
  const [relato, setRelato] = useState('');
  const [checklist, setChecklist] = useState<Record<ChaveChecklistOs, EstadoChecklistOs>>(
    () => Object.fromEntries(CHECKLIST_ENTRADA_OS.map((i) => [i.chave, 'nao_testado'])) as Record<ChaveChecklistOs, EstadoChecklistOs>);
  const [senhaTipo, setSenhaTipo] = useState<'nenhuma' | 'senha' | 'padrao'>('nenhuma');
  const [senhaValor, setSenhaValor] = useState('');
  const [acessorios, setAcessorios] = useState('');
  const [risco, setRisco] = useState('');
  const [previsao, setPrevisao] = useState('');
  const [tecnicoId, setTecnicoId] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, iniciar] = useTransition();
  const modeloPorRotulo = useMemo(() => new Map(modelos.map((m) => [m.rotulo.toLowerCase(), m.id])), [modelos]);

  useEffect(() => {
    const t = buscaCliente.trim();
    if (t.length < 2) { setClientes(null); return; }
    let vale = true;
    const h = setTimeout(() => { void buscarClientesOsAcao(t).then((r) => { if (vale) setClientes(r); }); }, 250);
    return () => { vale = false; clearTimeout(h); };
  }, [buscaCliente]);

  // IMEI ou série: acha o aparelho no estoque ou em OS anteriores
  useEffect(() => {
    const c = codigo.replace(/[\s.-]/g, '');
    if (c.length < 6) { setConhecido(null); return; }
    let vale = true;
    const h = setTimeout(() => {
      void aparelhoPorCodigoAcao(c).then((r) => {
        if (!vale) return;
        setConhecido(r);
        if (r && !aparelho) setAparelho(r.aparelho);
      });
    }, 300);
    return () => { vale = false; clearTimeout(h); };
  }, [codigo]); // eslint-disable-line react-hooks/exhaustive-deps

  async function cadastrarCliente() {
    if (!novoCliente) return;
    setErro('');
    const r = await criarClienteOsAcao(novoCliente);
    if (r.erro) { setErro(r.erro); return; }
    if (r.cliente) { setCliente(r.cliente); setNovoCliente(null); setBuscaCliente(''); }
  }

  function abrir() {
    setErro('');
    const so = codigo.replace(/[\s.-]/g, '');
    const ehImei = /^\d{15}$/.test(so);
    iniciar(async () => {
      const r = await abrirOsAcao({
        tipo, osOrigemNumero: tipo === 'garantia' ? Number(origemNumero) || null : null,
        clienteId: cliente?.id ?? '',
        itemId: conhecido?.itemId ?? null,
        modeloId: modeloPorRotulo.get(aparelho.trim().toLowerCase()) ?? conhecido?.modeloId ?? null,
        aparelho, imei: ehImei ? so : '', serial: !ehImei ? so : '',
        defeitos: marcados, relato, checklist, senhaTipo, senhaValor, acessorios, risco, previsao, tecnicoId,
      });
      if (r?.erro) setErro(r.erro);
    });
  }

  return (
    <div className="nova-os">
      <section className="painel" aria-labelledby="t-cliente-os">
        <h2 id="t-cliente-os">1. Cliente</h2>
        {cliente ? (
          <p className="linha-acao"><span className="forte">{cliente.nome}</span><button type="button" className="link-botao" onClick={() => setCliente(null)}>Trocar</button></p>
        ) : novoCliente ? (
          <div className="grade-campos">
            <div className="campo"><label htmlFor="os-cli-nome">Nome do cliente</label><input id="os-cli-nome" value={novoCliente.nome} onChange={(e) => setNovoCliente({ ...novoCliente, nome: e.target.value })} /></div>
            <div className="campo"><label htmlFor="os-cli-zap">WhatsApp</label><input id="os-cli-zap" inputMode="tel" value={novoCliente.whatsapp} onChange={(e) => setNovoCliente({ ...novoCliente, whatsapp: e.target.value })} /></div>
            <div className="campo">
              <label htmlFor="os-cli-origem">Como conheceu a loja</label>
              <select id="os-cli-origem" value={novoCliente.origem} onChange={(e) => setNovoCliente({ ...novoCliente, origem: e.target.value })}>
                <option value="">Não perguntei</option>{origens.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </div>
            <div className="linha-acao">
              <button type="button" className="botao-neutro botao-pequeno" onClick={() => { void cadastrarCliente(); }}>Salvar cliente</button>
              <button type="button" className="link-botao" onClick={() => setNovoCliente(null)}>Cancelar</button>
            </div>
          </div>
        ) : (
          <>
            <div className="campo"><label htmlFor="os-busca-cliente">Buscar cliente</label><input id="os-busca-cliente" value={buscaCliente} autoComplete="off" placeholder="Nome ou WhatsApp" onChange={(e) => setBuscaCliente(e.target.value)} /></div>
            {clientes && clientes.length > 0 ? (
              <ul className="resultados-pdv">
                {clientes.map((c) => <li key={c.id}><button type="button" className="resultado-pdv" onClick={() => { setCliente(c); setClientes(null); }}><span className="forte">{c.nome}</span><span className="discreto">{c.whatsapp ?? ''}</span></button></li>)}
              </ul>
            ) : null}
            <button type="button" className="botao-neutro botao-pequeno" onClick={() => setNovoCliente({ nome: /\d/.test(buscaCliente) ? '' : buscaCliente, whatsapp: /\d/.test(buscaCliente) ? buscaCliente : '', origem: '' })}>Cadastrar cliente novo</button>
          </>
        )}
      </section>

      <section className="painel" aria-labelledby="t-aparelho-os">
        <h2 id="t-aparelho-os">2. Aparelho e defeito</h2>
        <div role="radiogroup" aria-label="Tipo da OS" className="filtros-situacao">
          <button type="button" role="radio" aria-checked={tipo === 'nova'} className="pilula" onClick={() => setTipo('nova')}>Nova</button>
          <button type="button" role="radio" aria-checked={tipo === 'garantia'} className="pilula" onClick={() => setTipo('garantia')}>Retorno em garantia</button>
        </div>
        <div className="grade-campos">
          {tipo === 'garantia' ? (
            <div className="campo"><label htmlFor="os-origem">Número da OS original</label><input id="os-origem" inputMode="numeric" value={origemNumero} onChange={(e) => setOrigemNumero(e.target.value.replace(/\D/g, ''))} /></div>
          ) : null}
          <div className="campo">
            <label htmlFor="os-codigo">IMEI ou número de série</label>
            <input id="os-codigo" autoComplete="off" value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="Bipe ou digite" />
            {conhecido ? (
              <p className="ajuda">
                {conhecido.itemId ? 'Aparelho do estoque da loja. ' : ''}
                {conhecido.osAnteriores.length ? `OS anteriores: ${conhecido.osAnteriores.map((o) => `${o.numero} (${ROTULO_STATUS_OS[o.status]}, ${o.quando})`).join('; ')}` : ''}
              </p>
            ) : null}
          </div>
          <div className="campo">
            <label htmlFor="os-aparelho">Aparelho</label>
            <datalist id="modelos-os">{modelos.map((m) => <option key={m.id} value={m.rotulo} />)}</datalist>
            <input id="os-aparelho" list="modelos-os" autoComplete="off" value={aparelho} onChange={(e) => setAparelho(e.target.value)} placeholder="iPhone 11 64 GB Preto" />
          </div>
        </div>
        <fieldset className="campo">
          <legend>Defeito</legend>
          <div className="checklist-troca">
            {defeitos.map((d) => (
              <label key={d} className="opcao">
                <input type="checkbox" checked={marcados.includes(d)} onChange={(e) => setMarcados((m) => (e.target.checked ? [...m, d] : m.filter((x) => x !== d)))} />{d}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="campo"><label htmlFor="os-relato">O que o cliente relatou</label><textarea id="os-relato" rows={3} maxLength={1000} value={relato} onChange={(e) => setRelato(e.target.value)} /></div>
      </section>

      <section className="painel" aria-labelledby="t-entrada-os">
        <h2 id="t-entrada-os">3. Como chegou</h2>
        <div className="checklist-os">
          {CHECKLIST_ENTRADA_OS.map((i) => (
            <fieldset key={i.chave} className="item-checklist-os">
              <legend>{i.rotulo}</legend>
              {(['ok', 'problema', 'nao_testado'] as const).map((v) => (
                <label key={v} className="opcao">
                  <input type="radio" name={`ck-${i.chave}`} checked={checklist[i.chave] === v} onChange={() => setChecklist((c) => ({ ...c, [i.chave]: v }))} />
                  {v === 'ok' ? 'Ok' : v === 'problema' ? 'Problema' : 'Não testado'}
                </label>
              ))}
            </fieldset>
          ))}
        </div>
        <div className="grade-campos">
          <div className="campo">
            <label htmlFor="os-senha-tipo">Senha do aparelho</label>
            <select id="os-senha-tipo" value={senhaTipo} onChange={(e) => { setSenhaTipo(e.target.value as typeof senhaTipo); setSenhaValor(''); }}>
              <option value="nenhuma">Sem senha (ou cliente não informou)</option>
              <option value="senha">Senha (números ou letras)</option>
              <option value="padrao">Desenho (padrão)</option>
            </select>
          </div>
          {senhaTipo !== 'nenhuma' ? (
            <div className="campo">
              <label htmlFor="os-senha">{senhaTipo === 'senha' ? 'Senha' : 'Desenho (pontos 1 a 9)'}</label>
              <input id="os-senha" autoComplete="off" value={senhaValor} onChange={(e) => setSenhaValor(e.target.value)} placeholder={senhaTipo === 'padrao' ? '1-4-7-8-9' : ''} />
              <p className="ajuda">{senhaTipo === 'padrao' ? 'Os pontos na ordem do desenho. ' : ''}Guardada cifrada. Só quem mexe na OS vê, e fica registrado.</p>
            </div>
          ) : null}
          <div className="campo"><label htmlFor="os-acessorios">Deixou junto</label><input id="os-acessorios" maxLength={300} value={acessorios} onChange={(e) => setAcessorios(e.target.value)} placeholder="Capa, chip, carregador…" /></div>
          <div className="campo"><label htmlFor="os-previsao">Previsão</label><input id="os-previsao" type="date" min={hoje} value={previsao} onChange={(e) => setPrevisao(e.target.value)} /></div>
          <div className="campo">
            <label htmlFor="os-tecnico">Técnico</label>
            <select id="os-tecnico" value={tecnicoId} onChange={(e) => setTecnicoId(e.target.value)}>
              <option value="">Definir depois</option>{tecnicos.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
            </select>
          </div>
        </div>
        <div className="campo">
          <label htmlFor="os-risco">Risco do reparo</label>
          <textarea id="os-risco" rows={2} maxLength={500} value={risco} onChange={(e) => setRisco(e.target.value)} placeholder="Ex.: na troca de tela, o Face ID pode parar de funcionar." />
          <p className="ajuda">O cliente vê e aceita no comprovante.</p>
        </div>
      </section>

      {erro ? <p className="erro" role="alert">{erro}</p> : null}
      <div className="linha-acao">
        <button type="button" className="botao-principal" onClick={abrir} disabled={enviando}>{enviando ? 'Abrindo…' : 'Abrir OS'}</button>
      </div>
    </div>
  );
}
