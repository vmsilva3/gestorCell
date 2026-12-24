'use client';

import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import {
  formatarReais, lerReais, proximoEstadoChecklist, RISCOS_OS, ROTULO_STATUS_OS, SEM_RISCO_OS,
  type EstadoChecklistOs,
} from '@gestorcell/core';
import { abrirOsAcao, aparelhoPorCodigoAcao, buscarClientesOsAcao, criarClienteOsAcao } from '@/lib/os/acoes.ts';
import { buscarPecasAcao } from '@/lib/os/acoesOrcamento.ts';
import type { AparelhoConhecido, InicioOsAparelho } from '@/lib/os/dados.ts';
import type { PecaParaOrcamento, Servico } from '@/lib/os/orcamento.ts';
import type { ClienteNaVenda } from '@/lib/vendas/dados.ts';
import { CHAVE_RASCUNHO_ANTIGA, chaveDoRascunho } from '@/lib/os/rascunho.ts';

interface Props {
  /** Dono do rascunho guardado neste aparelho. */
  empresaId: string;
  usuarioId: string;
  modelos: { id: string; rotulo: string }[];
  defeitos: string[];
  origens: string[];
  tecnicos: { id: string; nome: string }[];
  servicos: Servico[];
  hoje: string;
  /** Veio da ficha do aparelho: cliente da última venda e IMEI ou série. */
  inicial?: InicioOsAparelho | null;
  /** Itens ativos do checklist da OS da loja (Configurações). */
  checklistItens: { chave: string; rotulo: string }[];
}

type Checklist = Record<string, EstadoChecklistOs>;
interface ItemNaTela { chave: string; tipo: 'servico' | 'peca'; servicoId: string | null; produtoId: string | null; descricao: string; quantidade: string; preco: string; saldo: number | null }

/** O que o rascunho guarda no navegador (nunca a senha do aparelho). */
interface Rascunho {
  passo: number; cliente: ClienteNaVenda | null; codigo: string; aparelho: string; tipo: 'nova' | 'garantia'; origemNumero: string;
  marcados: string[]; relato: string; checklist: Checklist; junto: string[]; acessorios: string; riscos: string[]; risco: string;
  previsao: string; tecnicoId: string; itens: ItemNaTela[]; salvoEm: string;
}

const DEIXOU_JUNTO = ['Chip', 'Capinha', 'Carregador', 'Cartão de memória'] as const;
const ESTADO: Record<EstadoChecklistOs, string> = { ok: 'Ok', problema: 'Problema', nao_testado: 'Não testado' };
const PASSOS = ['Aparelho e defeito', 'Checklist de entrada', 'Orçamento'] as const;

const reais = (c: number | null) => (c === null ? '' : (c / 100).toFixed(2).replace('.', ','));
function centavos(texto: string): number | null {
  try { return texto.trim() ? lerReais(texto) : null; } catch { return null; }
}

export function NovaOs({ empresaId, usuarioId, modelos, defeitos, origens, tecnicos, servicos, hoje, inicial = null, checklistItens }: Props) {
  const checklistVazio = (): Checklist => Object.fromEntries(checklistItens.map((i) => [i.chave, 'nao_testado']));
  const chaveRascunho = chaveDoRascunho(empresaId, usuarioId);
  const [passo, setPasso] = useState(1);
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
  const [checklist, setChecklist] = useState<Checklist>(checklistVazio);
  const [junto, setJunto] = useState<string[]>([]);
  const [acessorios, setAcessorios] = useState('');
  const [senhaTipo, setSenhaTipo] = useState<'nenhuma' | 'senha' | 'padrao'>('nenhuma');
  const [senhaValor, setSenhaValor] = useState('');
  const [riscos, setRiscos] = useState<string[]>([]);
  const [risco, setRisco] = useState('');
  const [previsao, setPrevisao] = useState('');
  const [tecnicoId, setTecnicoId] = useState('');
  const [itens, setItens] = useState<ItemNaTela[]>([]);
  const [salvoEm, setSalvoEm] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, iniciar] = useTransition();
  const carregou = useRef(false);
  const modeloPorRotulo = useMemo(() => new Map(modelos.map((m) => [m.rotulo.toLowerCase(), m.id])), [modelos]);

  // rascunho: volta o que ficou do último preenchimento (a OS da ficha do aparelho começa limpa)
  useEffect(() => {
    try { localStorage.removeItem(CHAVE_RASCUNHO_ANTIGA); } catch { /* nada */ }
    if (!inicial) {
      try {
        const r = JSON.parse(localStorage.getItem(chaveRascunho) ?? 'null') as Rascunho | null;
        if (r && typeof r === 'object') {
          setPasso(r.passo === 2 || r.passo === 3 ? r.passo : 1); setCliente(r.cliente ?? null); setCodigo(r.codigo ?? ''); setAparelho(r.aparelho ?? '');
          setTipo(r.tipo === 'garantia' ? 'garantia' : 'nova'); setOrigemNumero(r.origemNumero ?? ''); setMarcados(Array.isArray(r.marcados) ? r.marcados : []);
          setRelato(r.relato ?? ''); setChecklist({ ...checklistVazio(), ...(r.checklist ?? {}) }); setJunto(Array.isArray(r.junto) ? r.junto : []);
          setAcessorios(r.acessorios ?? ''); setRiscos(Array.isArray(r.riscos) ? r.riscos : []); setRisco(r.risco ?? '');
          setPrevisao(r.previsao && r.previsao >= hoje ? r.previsao : ''); setTecnicoId(r.tecnicoId ?? ''); setItens(Array.isArray(r.itens) ? r.itens : []);
          setSalvoEm(r.salvoEm ?? '');
        }
      } catch { /* rascunho estragado: começa do zero */ }
    }
    carregou.current = true;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const temConteudo = Boolean(cliente || codigo || aparelho || marcados.length || relato || itens.length);
  useEffect(() => {
    if (!carregou.current) return;
    if (!temConteudo) return;
    const h = setTimeout(() => {
      const agora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      const r: Rascunho = { passo, cliente, codigo, aparelho, tipo, origemNumero, marcados, relato, checklist, junto, acessorios, riscos, risco, previsao, tecnicoId, itens, salvoEm: agora };
      try { localStorage.setItem(chaveRascunho, JSON.stringify(r)); setSalvoEm(agora); } catch { /* navegador sem espaço: segue sem rascunho */ }
    }, 600);
    return () => clearTimeout(h);
  }, [passo, cliente, codigo, aparelho, tipo, origemNumero, marcados, relato, checklist, junto, acessorios, riscos, risco, previsao, tecnicoId, itens, temConteudo]);

  function descartarRascunho() {
    try { localStorage.removeItem(chaveRascunho); } catch { /* nada */ }
    setPasso(1); setCliente(null); setCodigo(''); setAparelho(''); setTipo('nova'); setOrigemNumero(''); setMarcados([]); setRelato('');
    setChecklist(checklistVazio()); setJunto([]); setAcessorios(''); setSenhaTipo('nenhuma'); setSenhaValor(''); setRiscos([]); setRisco('');
    setPrevisao(''); setTecnicoId(''); setItens([]); setSalvoEm(''); setErro('');
  }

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

  /** O que falta no passo 1 para seguir (o servidor confere de novo ao criar). */
  function faltaNoPasso1(): string {
    if (!cliente) return 'Escolha ou cadastre o cliente.';
    if (aparelho.trim().length < 2) return 'Informe o aparelho (modelo).';
    if (tipo === 'garantia' && !Number(origemNumero)) return 'Retorno em garantia: informe o número da OS original.';
    if (marcados.length === 0 && !relato.trim()) return 'Marque o defeito ou escreva o que o cliente relatou.';
    return '';
  }
  function irPara(n: number) {
    setErro('');
    if (n > 1) {
      const falta = faltaNoPasso1();
      if (falta) { setErro(falta); setPasso(1); return; }
    }
    setPasso(n);
    window.scrollTo({ top: 0 });
  }

  function criar(comOrcamento: boolean) {
    setErro('');
    const falta = faltaNoPasso1();
    if (falta) { setErro(falta); setPasso(1); return; }
    const so = codigo.replace(/[\s.-]/g, '');
    const ehImei = /^\d{15}$/.test(so);
    const deixou = [...DEIXOU_JUNTO.filter((j) => junto.includes(j)), ...(acessorios.trim() ? [acessorios.trim()] : [])].join(', ');
    iniciar(async () => {
      try { localStorage.removeItem(chaveRascunho); } catch { /* nada */ }
      const r = await abrirOsAcao({
        tipo, osOrigemNumero: tipo === 'garantia' ? Number(origemNumero) || null : null,
        clienteId: cliente?.id ?? '',
        itemId: conhecido?.itemId ?? null,
        modeloId: modeloPorRotulo.get(aparelho.trim().toLowerCase()) ?? conhecido?.modeloId ?? null,
        aparelho, imei: ehImei ? so : '', serial: !ehImei ? so : '',
        defeitos: marcados, relato, checklist, senhaTipo, senhaValor, acessorios: deixou, riscos, risco, previsao, tecnicoId,
        orcamento: comOrcamento ? itens.map((i) => ({ tipo: i.tipo, servicoId: i.servicoId, produtoId: i.produtoId, descricao: i.descricao, quantidade: i.quantidade, preco: i.preco })) : [],
      });
      if (r?.erro) {
        setErro(r.erro);
        // não abriu: o rascunho apagado acima volta a ser guardado (nova lista dispara o salvamento)
        setItens((x) => [...x]);
      }
    });
  }

  const total = itens.reduce((t, i) => t + (centavos(i.preco) ?? 0) * (Number(i.quantidade) || 1), 0);

  return (
    <div className="nova-os">
      <div className="passos-nova-os">
        <nav aria-label="Passos da nova OS" className="passos-os">
          {PASSOS.map((p, i) => {
            const n = i + 1;
            return (
              <button key={p} type="button" className="passo-os" aria-current={passo === n ? 'step' : undefined} aria-disabled={n > passo ? 'true' : undefined}
                data-feito={n < passo ? 'sim' : undefined} onClick={() => { if (n <= passo) irPara(n); }}>
                {n}. {p}{n < passo ? ' · feito' : ''}
              </button>
            );
          })}
        </nav>
        <span className="discreto rascunho-os" role="status" aria-live="polite">
          {salvoEm ? <>Rascunho salvo às {salvoEm} · <button type="button" className="link-botao link-perigo" onClick={descartarRascunho}>Descartar</button></> : null}
        </span>
      </div>

      {passo === 1 ? (
        <section className="painel" aria-labelledby="t-passo-os">
          <h2 id="t-passo-os" className="visualmente-oculto">1. Aparelho e defeito</h2>
          <div className="grade-campos">
            <div className="campo">
              {cliente ? (
                <>
                  <span className="rotulo-campo">Cliente *</span>
                  <p className="linha-acao"><span className="forte">{cliente.nome}{cliente.whatsapp ? ` · ${cliente.whatsapp}` : ''}</span><button type="button" className="link-botao" onClick={() => setCliente(null)}>Trocar</button></p>
                </>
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
                  <label htmlFor="os-busca-cliente">Buscar cliente</label>
                  <input id="os-busca-cliente" value={buscaCliente} autoComplete="off" placeholder="Nome ou WhatsApp" onChange={(e) => setBuscaCliente(e.target.value)} />
                  {clientes && clientes.length > 0 ? (
                    <ul className="resultados-pdv">
                      {clientes.map((c) => <li key={c.id}><button type="button" className="resultado-pdv" onClick={() => { setCliente(c); setClientes(null); }}><span className="forte">{c.nome}</span><span className="discreto">{c.whatsapp ?? ''}</span></button></li>)}
                    </ul>
                  ) : null}
                  <button type="button" className="link-botao" onClick={() => setNovoCliente({ nome: /\d/.test(buscaCliente) ? '' : buscaCliente, whatsapp: /\d/.test(buscaCliente) ? buscaCliente : '', origem: '' })}>Cadastrar cliente novo</button>
                </>
              )}
            </div>
            <div className="campo">
              <label htmlFor="os-aparelho">Aparelho *</label>
              <datalist id="modelos-os">{modelos.map((m) => <option key={m.id} value={m.rotulo} />)}</datalist>
              <input id="os-aparelho" list="modelos-os" autoComplete="off" value={aparelho} onChange={(e) => setAparelho(e.target.value)} placeholder="iPhone 11 64 GB Preto" />
            </div>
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
          </div>

          <div role="radiogroup" aria-label="Tipo da OS" className="filtros-situacao">
            <button type="button" role="radio" aria-checked={tipo === 'nova'} className="pilula" onClick={() => setTipo('nova')}>Nova</button>
            <button type="button" role="radio" aria-checked={tipo === 'garantia'} className="pilula" onClick={() => setTipo('garantia')}>Retorno em garantia</button>
          </div>
          {tipo === 'garantia' ? (
            <div className="campo campo-curto"><label htmlFor="os-origem">Número da OS original</label><input id="os-origem" inputMode="numeric" value={origemNumero} onChange={(e) => setOrigemNumero(e.target.value.replace(/\D/g, ''))} /></div>
          ) : null}

          <fieldset className="grupo-pilulas">
            <legend>Defeitos * (lista da loja)</legend>
            <div className="pilulas-marcar">
              {defeitos.map((d) => (
                <label key={d} className="pilula pilula-marcar">
                  <input type="checkbox" checked={marcados.includes(d)} onChange={(e) => setMarcados((m) => (e.target.checked ? [...m, d] : m.filter((x) => x !== d)))} />{d}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="campo"><label htmlFor="os-relato">O que o cliente relatou</label><textarea id="os-relato" rows={2} maxLength={1000} value={relato} onChange={(e) => setRelato(e.target.value)} placeholder="Outro defeito ou detalhes" /></div>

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
                <p className="ajuda">{senhaTipo === 'padrao' ? 'Os pontos na ordem do desenho. ' : ''}Guardada cifrada (fora do rascunho). Só quem mexe na OS vê, e fica registrado.</p>
              </div>
            ) : null}
            <div className="campo">
              <label htmlFor="os-tecnico">Técnico</label>
              <select id="os-tecnico" value={tecnicoId} onChange={(e) => setTecnicoId(e.target.value)}>
                <option value="">Definir depois</option>{tecnicos.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
              </select>
            </div>
            <div className="campo"><label htmlFor="os-previsao">Previsão</label><input id="os-previsao" type="date" min={hoje} value={previsao} onChange={(e) => setPrevisao(e.target.value)} /></div>
          </div>

          <fieldset className="grupo-pilulas">
            <legend>Risco do reparo (o cliente vê no comprovante)</legend>
            <div className="pilulas-marcar">
              {RISCOS_OS.map((r) => (
                <label key={r} className="pilula pilula-marcar">
                  <input type="checkbox" checked={riscos.includes(r)} onChange={(e) => setRiscos((x) => {
                    if (!e.target.checked) return x.filter((y) => y !== r);
                    // "Sem risco" não combina com os outros
                    return r === SEM_RISCO_OS ? [r] : [...x.filter((y) => y !== SEM_RISCO_OS), r];
                  })} />{r}
                </label>
              ))}
            </div>
            <div className="campo">
              <label htmlFor="os-risco" className="visualmente-oculto">Outro risco (texto livre)</label>
              <input id="os-risco" maxLength={500} value={risco} onChange={(e) => setRisco(e.target.value)} placeholder="Outro risco (opcional). Ex.: na troca de tela, o Face ID pode parar." />
            </div>
          </fieldset>
        </section>
      ) : null}

      {passo === 2 ? (
        <section className="painel" aria-labelledby="t-passo-os">
          <h2 id="t-passo-os" className="visualmente-oculto">2. Checklist de entrada</h2>
          <fieldset className="grupo-pilulas">
            <legend>Como o aparelho chegou</legend>
            <p className="ajuda">Teste na frente do cliente. Cada toque muda: Ok → Problema → Não testado.</p>
            <div className="pilulas-marcar">
              {checklistItens.map((i) => {
                const e = checklist[i.chave] ?? 'nao_testado';
                return (
                  <button key={i.chave} type="button" className="pilula pilula-checklist" data-estado={e}
                    aria-label={`${i.rotulo}: ${ESTADO[e]}`}
                    onClick={() => setChecklist((c) => ({ ...c, [i.chave]: proximoEstadoChecklist(c[i.chave] ?? 'nao_testado') }))}>
                    <span aria-hidden="true" className="marca-checklist">{e === 'ok' ? '✓' : e === 'problema' ? '!' : '·'}</span>
                    {i.rotulo}{e === 'problema' ? ': problema' : ''}
                  </button>
                );
              })}
            </div>
            <p className="linha-acao">
              <button type="button" className="link-botao" onClick={() => setChecklist((c) => ({ ...c, ...Object.fromEntries(checklistItens.map((i) => [i.chave, c[i.chave] === 'problema' ? 'problema' : 'ok'])) }))}>Marcar o resto como ok</button>
              <button type="button" className="link-botao link-perigo" onClick={() => setChecklist(checklistVazio())}>Limpar</button>
            </p>
          </fieldset>
          <fieldset className="grupo-pilulas">
            <legend>Deixou junto</legend>
            <div className="pilulas-marcar">
              {DEIXOU_JUNTO.map((j) => (
                <label key={j} className="pilula pilula-marcar">
                  <input type="checkbox" checked={junto.includes(j)} onChange={(e) => setJunto((x) => (e.target.checked ? [...x, j] : x.filter((y) => y !== j)))} />{j}
                </label>
              ))}
            </div>
            <div className="campo">
              <label htmlFor="os-acessorios" className="visualmente-oculto">Outra coisa que deixou junto</label>
              <input id="os-acessorios" maxLength={200} value={acessorios} onChange={(e) => setAcessorios(e.target.value)} placeholder="Outra coisa (opcional)" />
            </div>
          </fieldset>
          <p className="ajuda">Fotos de entrada: depois de criar, aponte o celular para o QR da OS e fotografe frente, verso e tela.</p>
        </section>
      ) : null}

      {passo === 3 ? (
        <section className="painel" aria-labelledby="t-passo-os">
          <h2 id="t-passo-os" className="visualmente-oculto">3. Orçamento</h2>
          {itens.length === 0 ? <p className="estado-vazio">Nenhum serviço ou peça ainda. Inclua abaixo, ou crie a OS e orce depois.</p> : (
            <div className="tabela-rolavel">
              <table className="tabela tabela-orcamento">
                <thead><tr><th scope="col">Item</th><th scope="col">Tipo</th><th scope="col">Estoque</th><th scope="col" className="direita">Valor</th><th scope="col"><span className="visualmente-oculto">Ações</span></th></tr></thead>
                <tbody>
                  {itens.map((i) => {
                    const q = Number(i.quantidade) || 1;
                    return (
                      <tr key={i.chave}>
                        <td data-rotulo="Item" className="forte">{i.descricao}{q > 1 ? ` (${q}×)` : ''}</td>
                        <td data-rotulo="Tipo">{i.tipo === 'peca' ? 'Peça' : 'Serviço'}</td>
                        <td data-rotulo="Estoque">{i.saldo === null ? '—' : <span className={i.saldo < q ? 'saldo-baixo' : 'situacao situacao-disponivel'}>{i.saldo < q ? `só ${i.saldo} em estoque` : `${i.saldo} em estoque`}</span>}</td>
                        <td data-rotulo="Valor" className="direita numero">{formatarReais((centavos(i.preco) ?? 0) * q)}</td>
                        <td className="direita"><button type="button" className="link-botao link-perigo" aria-label={`Remover ${i.descricao}`} onClick={() => setItens((x) => x.filter((y) => y.chave !== i.chave))}>Remover</button></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {itens.length > 0 ? <p className="total-orcamento"><span>Total do orçamento</span><span className="numero">{formatarReais(total)}</span></p> : null}
          <IncluirItem servicos={servicos} aoIncluir={(i) => setItens((x) => [...x, i])} />
          <p className="aviso-info">Ao criar com itens, o orçamento já vai para o cliente aprovar: mande o link pelo WhatsApp na tela da OS. Garantia e sinal seguem as regras da loja.</p>
        </section>
      ) : null}

      {erro ? <p className="erro" role="alert">{erro}</p> : null}
      <div className="linha-acao acoes-passo-os">
        {passo > 1 ? <button type="button" className="botao-neutro" onClick={() => irPara(passo - 1)}>Voltar</button> : null}
        {passo === 1 ? <button type="button" className="botao-principal" onClick={() => irPara(2)}>Continuar</button> : null}
        {passo === 2 ? (
          <>
            <button type="button" className="botao-neutro" onClick={() => criar(false)} disabled={enviando}>{enviando ? 'Criando…' : 'Criar OS e orçar depois'}</button>
            <button type="button" className="botao-principal" onClick={() => irPara(3)}>Continuar para o orçamento</button>
          </>
        ) : null}
        {passo === 3 ? (
          <button type="button" className="botao-principal" onClick={() => criar(true)} disabled={enviando}>
            {enviando ? 'Criando…' : itens.length > 0 ? 'Criar OS e enviar orçamento' : 'Criar OS sem orçamento'}
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** Inclui serviço (da tabela da loja ou digitado) ou peça do estoque no orçamento da nova OS. */
function IncluirItem({ servicos, aoIncluir }: { servicos: Servico[]; aoIncluir: (i: ItemNaTela) => void }) {
  const [tipo, setTipo] = useState<'servico' | 'peca'>('servico');
  const [servicoId, setServicoId] = useState(servicos[0]?.id ?? 'avulso');
  const [descricao, setDescricao] = useState('');
  const [preco, setPreco] = useState(reais(servicos[0]?.preco ?? null));
  const [quantidade, setQuantidade] = useState('1');
  const [busca, setBusca] = useState('');
  const [pecas, setPecas] = useState<PecaParaOrcamento[] | null>(null);
  const [peca, setPeca] = useState<PecaParaOrcamento | null>(null);
  const [erro, setErro] = useState('');
  const [, iniciar] = useTransition();
  const pedido = useRef(0);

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
    setTipo(t); setPeca(null); setBusca(''); setErro('');
    const sv = servicos.find((x) => x.id === servicoId);
    setPreco(t === 'servico' && sv ? reais(sv.preco) : '');
  }
  function escolherServico(id: string) {
    setServicoId(id);
    const sv = servicos.find((x) => x.id === id);
    setPreco(sv ? reais(sv.preco) : '');
  }
  function incluir() {
    setErro('');
    const q = quantidade.trim() === '' ? 1 : Number(quantidade);
    if (!Number.isInteger(q) || q < 1 || q > 999) { setErro('Quantidade de 1 a 999.'); return; }
    if (!preco.trim() || centavos(preco) === null || (centavos(preco) ?? 0) < 0) { setErro('Informe o preço do item.'); return; }
    const chave = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    if (tipo === 'peca') {
      if (!peca) { setErro('Escolha a peça na busca.'); return; }
      aoIncluir({ chave, tipo, servicoId: null, produtoId: peca.id, descricao: peca.nome, quantidade: String(q), preco, saldo: peca.saldo });
      setPeca(null); setBusca(''); setPreco('');
    } else {
      const sv = servicos.find((x) => x.id === servicoId);
      const nome = sv ? sv.nome : descricao.replace(/\s+/g, ' ').trim();
      if (nome.length < 2) { setErro('Descreva o serviço (2 a 120 letras).'); return; }
      aoIncluir({ chave, tipo, servicoId: sv?.id ?? null, produtoId: null, descricao: nome, quantidade: String(q), preco, saldo: null });
      setDescricao('');
    }
    setQuantidade('1');
  }

  return (
    <div className="adicionar-item-os" role="group" aria-label="Incluir no orçamento">
      <div className="filtros-situacao" role="radiogroup" aria-label="Tipo do item">
        <button type="button" role="radio" aria-checked={tipo === 'servico'} className="pilula" onClick={() => mudarTipo('servico')}>Serviço</button>
        <button type="button" role="radio" aria-checked={tipo === 'peca'} className="pilula" onClick={() => mudarTipo('peca')}>Peça do estoque</button>
      </div>
      {tipo === 'servico' ? (
        <div className="grade-campos">
          <div className="campo">
            <label htmlFor="item-servico">Serviço</label>
            <select id="item-servico" value={servicoId} onChange={(e) => escolherServico(e.target.value)}>
              {servicos.map((sv) => <option key={sv.id} value={sv.id}>{sv.nome}</option>)}
              <option value="avulso">Outro (digitar)</option>
            </select>
          </div>
          {servicoId === 'avulso' ? (
            <div className="campo">
              <label htmlFor="item-descricao">Descrição do serviço</label>
              <input id="item-descricao" maxLength={120} value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Ex.: Mão de obra · troca de tela" />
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
        <div className="campo"><label htmlFor="item-quantidade">Quantidade</label><input id="item-quantidade" inputMode="numeric" value={quantidade} onChange={(e) => setQuantidade(e.target.value)} /></div>
        <div className="campo"><label htmlFor="item-preco">Preço (R$)</label><input id="item-preco" inputMode="decimal" value={preco} onChange={(e) => setPreco(e.target.value)} placeholder="0,00" /></div>
      </div>
      {erro ? <p className="erro" role="alert">{erro}</p> : null}
      <div className="linha-acao"><button type="button" className="botao-neutro botao-pequeno" onClick={incluir}>Incluir no orçamento</button></div>
    </div>
  );
}
