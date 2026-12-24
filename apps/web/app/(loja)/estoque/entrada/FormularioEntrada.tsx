'use client';

import { Fragment, useActionState, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { formatarReais, type ProblemaLinha } from '@gestorcell/core';
import { salvarEntradaAcao, type EstadoEntrada } from '@/lib/entrada/acoes.ts';
import { CONFIG_ENTRADA_PADRAO, montarEntrada, separarImeis, type ConfigEntrada, type DadosFormulario, type CampoLinha, type LinhaFormulario } from '@/lib/entrada/formulario.ts';
import {
  chaveDoRascunhoEntrada, horaDoRascunho, lerRascunhoEntrada, limparVencidos, resumoDoRascunho, temConteudo, type RascunhoEntrada,
} from '@/lib/entrada/rascunho.ts';
import type { OpcoesFormulario, VendedorCliente as Vendedor } from '@/lib/entrada/salvar.ts';
import { nomeAparelho, formatarPercentual } from '@/lib/formato.ts';
import type { LinhaImportada, MapaSalvo } from '@/lib/importacao/aparelhos.ts';
import { avisoDoImeiLido, mudarCampo, repetirLinha } from '@/lib/entrada/repetir.ts';
import { Escanear } from '@/components/Escanear.tsx';
import { ImportarPlanilha } from './ImportarPlanilha.tsx';
import { CadastrarModelo } from './CadastrarModelo.tsx';
import { VendedorCliente } from './VendedorCliente.tsx';
import { AvisoSairEntrada } from './AvisoSairEntrada.tsx';

export type TipoInicial = 'compra' | 'cliente' | 'ajuste';

/** 2026-12-05 → 05/12 */
const dataCurta = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

const linhaVazia = (imei = ''): LinhaFormulario => ({ modeloId: '', imei, serial: '', condicao: 'seminovo', bateria: '', custo: '', preco: '' });

interface Props {
  /** Dono do rascunho guardado neste aparelho. */
  empresaId: string;
  usuarioId: string;
  opcoes: Pick<OpcoesFormulario, 'fornecedores' | 'modelos' | 'marcas' | 'contas' | 'contaPadrao'>;
  hoje: string;
  mapaPlanilha: MapaSalvo | null;
  /** Veio pelo "Importar planilha" do Estoque: abre o importador. */
  abrirImportar?: boolean;
  /** Veio por um link que já escolhe o tipo (?tipo=cliente, ?tipo=ajuste). */
  tipoInicial?: TipoInicial;
  /** Compra de cliente é paga pelo caixa: fechado, avisa antes de salvar. */
  caixaAberto?: boolean;
  /** Checklist da compra de usado e margens-alvo da loja (Configurações). */
  config?: ConfigEntrada;
}

/** Usado comprado de cliente entra em revisão (testar antes de vender). */
const inicioDoTipo = (t: TipoInicial) => ({ tipo: t, statusInicial: t === 'cliente' ? 'em_revisao' : 'disponivel', ...(t === 'cliente' ? { moeda: 'BRL' } : {}) });

export function FormularioEntrada({ empresaId, usuarioId, opcoes, hoje, mapaPlanilha, abrirImportar = false, tipoInicial = 'compra', caixaAberto = true, config = CONFIG_ENTRADA_PADRAO }: Props) {
  const itensChecklist = config.itensTroca.filter((c) => c.ativo);
  const [estado, acao, enviando] = useActionState<EstadoEntrada, FormData>(salvarEntradaAcao, {});
  const router = useRouter();
  const dadosIniciais = (): Omit<DadosFormulario, 'itens'> => ({
    fornecedorId: '', fornecedorNovo: '', data: hoje, moeda: 'BRL', cotacao: '', custosExtras: '',
    margem: '', pagamento: '', contaPagamento: opcoes.contaPadrao, vencimento: '', observacao: '', imeiPendente: '',
    clienteId: '', clienteCpf: '', formaCompra: 'dinheiro', ...inicioDoTipo(tipoInicial),
  });
  const [d, setD] = useState(dadosIniciais);
  const [vendedor, setVendedor] = useState<Vendedor | null>(null);
  const doCliente = d.tipo === 'cliente';
  const [itens, setItens] = useState<LinhaFormulario[]>([linhaVazia()]);
  const [colados, setColados] = useState('');
  const [nomeFornecedor, setNomeFornecedor] = useState('');
  // catálogo + modelos da loja; o cadastrado agora entra na lista na hora
  const [modelos, setModelos] = useState(opcoes.modelos);
  const [cadastrando, setCadastrando] = useState<number | null>(null);
  // linhas em que a pessoa pediu o campo do nº de série (aparelho sem IMEI)
  const [comSerial, setComSerial] = useState<Set<number>>(new Set());
  const [imprimirEtiquetas, setImprimirEtiquetas] = useState(false);

  // Rótulo do catálogo ↔ id (a lista de sugestões mostra o nome, o banco quer o id)
  const rotulos = useMemo(() => {
    const porId = new Map<string, string>();
    const porRotulo = new Map<string, string>();
    for (const m of modelos) {
      const r = nomeAparelho({ nome: m.nome, capacidade_gb: m.capacidadeGb, cor: m.cor });
      porId.set(m.id, r);
      porRotulo.set(r.toLowerCase(), m.id);
    }
    return { porId, porRotulo };
  }, [modelos]);
  const [textoModelo, setTextoModelo] = useState<string[]>(['']);

  const dados: DadosFormulario = { ...d, itens };
  const previa = useMemo(() => montarEntrada(dados, hoje, config), [JSON.stringify(dados), hoje, config]); // eslint-disable-line react-hooks/exhaustive-deps

  const calculada = previa.ok ? previa.entrada.calculada : (previa.calculada ?? null);

  // Problemas do servidor valem para o formulário como foi enviado; ao mudar
  // qualquer campo eles somem (as linhas podem ter mudado de posição).
  const [enviadoComo, setEnviadoComo] = useState('');
  const formularioAtual = JSON.stringify(dados);
  const valeRespostaServidor = enviadoComo === formularioAtual;
  const problemasServidor = valeRespostaServidor ? (estado.problemas ?? []) : [];
  const erroGeralServidor = valeRespostaServidor ? estado.erroGeral : undefined;
  const problema = (linha: number, ...campos: string[]): ProblemaLinha | undefined =>
    problemasServidor.find((p) => p.linha === linha && campos.includes(p.campo));

  const muda = <K extends keyof typeof d>(k: K, v: (typeof d)[K]) => setD((x) => ({ ...x, [k]: v }));
  const mudaLinha = (i: number, k: CampoLinha, v: string) =>
    setItens((xs) => xs.map((x, n) => (n === i ? mudarCampo(x, k, v) : x)));

  // Câmera: o que não serve não entra no campo. O aviso vale até mudar qualquer aparelho.
  const [avisoCamera, setAvisoCamera] = useState<{ linha: number; texto: string; itens: LinhaFormulario[] } | null>(null);
  function lidoPelaCamera(i: number, codigo: string) {
    const lido = avisoDoImeiLido(codigo, itens, i);
    if ('aviso' in lido) { setAvisoCamera({ linha: i, texto: lido.aviso, itens }); return; }
    setAvisoCamera(null);
    mudaLinha(i, 'imei', lido.imei);
  }

  // "Adicionar igual" leva o cursor para o IMEI do aparelho novo
  const focarImei = useRef<number | null>(null);
  useEffect(() => {
    if (focarImei.current === null) return;
    document.getElementById(`imei-${focarImei.current}`)?.focus();
    focarImei.current = null;
  }, [itens.length]);
  function adicionarIgual() {
    const n = itens.length;
    const modelo = textoModelo[n - 1] ?? '';
    focarImei.current = n;
    setItens([...itens, repetirLinha(itens[n - 1] ?? linhaVazia(), modelo)]);
    setTextoModelo([...textoModelo, modelo]);
  }

  function escolherFornecedor(nome: string) {
    setNomeFornecedor(nome);
    const achado = opcoes.fornecedores.find((f) => f.nome.toLowerCase() === nome.trim().toLowerCase());
    setD((x) => ({ ...x, fornecedorId: achado?.id ?? '', fornecedorNovo: achado ? '' : nome }));
  }

  function escolherModelo(i: number, texto: string) {
    setTextoModelo((xs) => { const c = [...xs]; c[i] = texto; return c; });
    mudaLinha(i, 'modeloId', rotulos.porRotulo.get(texto.trim().toLowerCase()) ?? '');
  }

  // ---- rascunho neste aparelho (sem o CPF nem o WhatsApp do cliente) ----
  const chaveRascunho = chaveDoRascunhoEntrada(empresaId, usuarioId);
  const rascunho: RascunhoEntrada = {
    tipo: d.tipo as TipoInicial, statusInicial: d.statusInicial, fornecedor: nomeFornecedor, data: d.data === hoje ? '' : d.data,
    moeda: d.moeda, cotacao: d.cotacao, custosExtras: d.custosExtras, margem: d.margem, pagamento: d.pagamento,
    contaPagamento: d.contaPagamento ?? '', vencimento: d.vencimento, observacao: d.observacao, imeiPendente: d.imeiPendente ?? '',
    formaCompra: d.formaCompra ?? '', vendedor: vendedor ? { id: vendedor.id, nome: vendedor.nome } : null,
    etiquetas: imprimirEtiquetas, colados, linhas: itens.map((l, i) => ({ ...l, modelo: textoModelo[i] ?? '' })),
  };
  const conteudo = JSON.stringify(rascunho);
  const pelaMetade = temConteudo(rascunho);
  const salva = Boolean(estado.destino);
  const [salvoEm, setSalvoEm] = useState<number | null>(null);
  const [semEspaco, setSemEspaco] = useState(false);
  const [retomado, setRetomado] = useState<{ resumo: string; faltaCpf: boolean } | null>(null);
  const carregou = useRef(false);
  /** Último conteúdo guardado: abrir a tela sem mexer não renova o prazo. */
  const guardado = useRef('');
  const acabouDeRetomar = useRef(false);
  const inicioDoFormulario = useRef<HTMLHeadingElement>(null);

  function guardarRascunho(): boolean {
    if (salva || !pelaMetade || conteudo === guardado.current) return !semEspaco;
    const agora = Date.now();
    try {
      localStorage.setItem(chaveRascunho, JSON.stringify({ ...rascunho, salvoEm: agora }));
    } catch {
      setSemEspaco(true); // navegador sem espaço ou sem armazenamento: segue sem rascunho
      return false;
    }
    guardado.current = conteudo;
    setSalvoEm(agora);
    setSemEspaco(false);
    return true;
  }
  function apagarRascunho() {
    try { localStorage.removeItem(chaveRascunho); } catch { /* nada */ }
    guardado.current = '';
    setSalvoEm(null);
  }

  /** Põe na tela o que estava guardado; o que não existe mais no cadastro volta a ser escolhido. */
  function retomar(r: RascunhoEntrada) {
    const { linhas, vendedor: v, etiquetas, colados: c, fornecedor, data, contaPagamento: conta, ...resto } = r;
    setD({
      ...dadosIniciais(), ...resto, data: data && data <= hoje ? data : hoje, clienteId: v?.id ?? '',
      contaPagamento: opcoes.contas.some((x) => x.id === conta) ? conta : opcoes.contaPadrao,
    });
    escolherFornecedor(fornecedor);
    setVendedor(v ? { ...v, whatsapp: null, documento: null } : null);
    const base = linhas.length > 0 ? linhas : [{ ...linhaVazia(), modelo: '' }];
    setItens(base.map(({ modelo, ...l }) => ({ ...l, modeloId: rotulos.porId.has(l.modeloId) ? l.modeloId : rotulos.porRotulo.get(modelo.trim().toLowerCase()) ?? '' })));
    setTextoModelo(base.map((l) => l.modelo));
    setColados(c);
    setImprimirEtiquetas(etiquetas);
    setComSerial(new Set());
    setCadastrando(null);
  }

  useEffect(() => {
    try {
      const agora = Date.now();
      limparVencidos(localStorage, agora);
      const r = lerRascunhoEntrada(localStorage.getItem(chaveRascunho), agora);
      if (r) {
        const { salvoEm: quando, ...dadosGuardados } = r;
        retomar(dadosGuardados);
        acabouDeRetomar.current = true;
        setSalvoEm(quando);
        setRetomado({ resumo: resumoDoRascunho(r, agora), faltaCpf: r.tipo === 'cliente' && r.vendedor !== null });
      }
    } catch { /* navegador sem armazenamento: segue sem rascunho */ }
    carregou.current = true;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!carregou.current || salva) return;
    if (!pelaMetade) { if (guardado.current) apagarRascunho(); return; }
    if (acabouDeRetomar.current) { acabouDeRetomar.current = false; guardado.current = conteudo; return; }
    const h = setTimeout(guardarRascunho, 600);
    return () => clearTimeout(h);
  }, [conteudo, salva]); // eslint-disable-line react-hooks/exhaustive-deps

  // entrada salva de verdade: só agora o rascunho some
  useEffect(() => {
    if (!estado.destino) return;
    apagarRascunho();
    router.replace(estado.destino); // no lugar da entrada a mais que o aviso de saída pôs no histórico
  }, [estado]); // eslint-disable-line react-hooks/exhaustive-deps

  function continuar() { setRetomado(null); inicioDoFormulario.current?.focus(); }
  function comecarDoZero() {
    apagarRascunho();
    setD(dadosIniciais()); setNomeFornecedor(''); setVendedor(null); setItens([linhaVazia()]); setTextoModelo(['']);
    setColados(''); setImprimirEtiquetas(false); setComSerial(new Set()); setCadastrando(null);
    continuar();
  }

  function adicionarColados() {
    const lista = separarImeis(colados);
    if (lista.length === 0) return;
    const ultimo = itens[itens.length - 1];
    const modeloBase = ultimo?.modeloId ?? '';
    // Linha só com modelo e condição é "molde": os IMEIs colados a substituem.
    const base = itens.filter((x) => x.imei.trim() || x.serial.trim() || x.custo.trim() || x.preco.trim() || x.bateria.trim());
    const novas = lista.map((imei) => ({ ...linhaVazia(imei), modeloId: modeloBase, condicao: ultimo?.condicao ?? 'seminovo' }));
    setItens([...base, ...novas]);
    setTextoModelo([...textoModelo.slice(0, base.length), ...novas.map(() => (modeloBase ? rotulos.porId.get(modeloBase) ?? '' : ''))]);
    setColados('');
  }

  // Linhas vindas da planilha entram depois das que já têm algo preenchido.
  function adicionarImportados(novas: LinhaImportada[]) {
    const preenchida = (x: LinhaFormulario) => Boolean(x.modeloId || x.imei.trim() || x.serial.trim() || x.custo.trim() || x.preco.trim() || x.bateria.trim());
    const manter = itens.map((x, i) => [x, textoModelo[i] ?? ''] as const).filter(([x]) => preenchida(x));
    setItens([...manter.map(([x]) => x), ...novas.map((n) => n.linha)]);
    setTextoModelo([...manter.map(([, t]) => t), ...novas.map((n) => (n.linha.modeloId ? rotulos.porId.get(n.linha.modeloId) ?? '' : n.textoModelo))]);
    // veio aparelho sem IMEI da planilha: já marca o "IMEI pendente"
    if (novas.some((n) => !n.linha.imei.trim() && !n.linha.serial.trim())) muda('imeiPendente', 'sim');
  }

  function removerLinha(i: number) {
    setItens((xs) => (xs.length === 1 ? [linhaVazia()] : xs.filter((_, n) => n !== i)));
    setComSerial((s) => new Set([...s].filter((n) => n !== i).map((n) => (n > i ? n - 1 : n))));
    setTextoModelo((xs) => (xs.length === 1 ? [''] : xs.filter((_, n) => n !== i)));
  }

  const geral = (campo: string) => problemasServidor.find((p) => p.linha === 0 && p.campo === campo)?.mensagem;
  const moedaCusto = d.moeda === 'USD' && !doCliente ? 'US$' : 'R$';
  const rotuloCusto = doCliente ? 'Valor pago' : 'Custo';
  const escolherTipo = (t: TipoInicial) => setD((x) => ({ ...x, ...inicioDoTipo(t) }));
  const marcar = (i: number, chave: string, ok: boolean) =>
    setItens((xs) => xs.map((x, n) => (n === i ? { ...x, checklist: { ...x.checklist, [chave]: ok } } : x)));
  const contaPagamento = opcoes.contas.find((c) => c.id === d.contaPagamento)?.nome;
  const qtd = `${itens.length} ${itens.length === 1 ? 'aparelho' : 'aparelhos'}`;

  return (
    <form action={acao} className="entrada" noValidate onSubmit={() => setEnviadoComo(formularioAtual)}>
      <input type="hidden" name="dados" value={formularioAtual} />
      <AvisoSairEntrada ativo={pelaMetade && !enviando && !salva} guardar={guardarRascunho} perdeCpf={doCliente && Boolean(d.clienteCpf?.trim())} />
      {retomado ? (
        <section className="aviso-ok aviso-rascunho" aria-labelledby="t-rascunho">
          <div>
            <h2 id="t-rascunho">Continuamos de onde você parou</h2>
            <p>{retomado.resumo}{retomado.faltaCpf ? ' O CPF do cliente não fica guardado: digite de novo.' : ''}</p>
          </div>
          <div className="aviso-rascunho-botoes">
            <button type="button" className="botao-neutro" onClick={comecarDoZero}>Começar do zero</button>
            <button type="button" className="botao-principal" onClick={continuar}>Continuar</button>
          </div>
        </section>
      ) : null}
      <div className="entrada-principal">
        <section className="painel" aria-labelledby="t-origem">
          <h2 id="t-origem" ref={inicioDoFormulario} tabIndex={-1}>De onde vêm os aparelhos</h2>
          <div role="radiogroup" aria-label="De quem você está comprando" className="filtros-situacao">
            {([['compra', 'Compra de fornecedor'], ['cliente', 'Compra de cliente (usado)']] as const).map(([v, r]) => (
              <button key={v} type="button" role="radio" aria-checked={d.tipo === v} className="pilula"
                onClick={() => escolherTipo(v)}>{r}</button>
            ))}
          </div>
          {d.tipo === 'ajuste' ? (
            <p className="aviso">
              <strong>Estoque que já tenho:</strong> aparelhos que já estavam na loja antes do sistema. Entram no estoque sem conta a pagar e sem mexer no caixa.
            </p>
          ) : (
            <p className="ajuda">
              Começando agora?{' '}
              <button type="button" className="link-botao link-acao" onClick={() => escolherTipo('ajuste')}>Cadastrar estoque que já tenho</button>
            </p>
          )}
          {doCliente ? (
            <>
              <VendedorCliente vendedor={vendedor} cpf={d.clienteCpf ?? ''}
                aoEscolher={(v) => { setVendedor(v); muda('clienteId', v?.id ?? ''); }}
                aoMudarCpf={(c) => muda('clienteCpf', c)}
                erroCliente={geral('cliente')} erroCpf={geral('clienteCpf')} />
              <p className="ajuda">Antes de pagar, confira o aparelho na frente do cliente: o checklist fica em cada aparelho, abaixo.</p>
            </>
          ) : null}
          <div className="grade-campos">
            {d.tipo === 'compra' ? (
              <div className="campo">
                <label htmlFor="fornecedor">Fornecedor</label>
                <input id="fornecedor" list="lista-fornecedores" value={nomeFornecedor} autoComplete="off" maxLength={160}
                  onChange={(e) => escolherFornecedor(e.target.value)} aria-describedby="fornecedor-ajuda"
                  aria-invalid={geral('fornecedor') ? true : undefined} />
                <datalist id="lista-fornecedores">{opcoes.fornecedores.map((f) => <option key={f.id} value={f.nome} />)}</datalist>
                <p id="fornecedor-ajuda" className="ajuda">{d.fornecedorId ? 'Fornecedor já cadastrado.' : nomeFornecedor.trim() ? 'Novo: será cadastrado ao salvar.' : 'Escolha da lista ou digite um novo.'}</p>
                {geral('fornecedor') ? <p className="erro">{geral('fornecedor')}</p> : null}
              </div>
            ) : null}
            {!doCliente ? (<>
            <div className="campo">
              <label htmlFor="data">Data</label>
              <input id="data" type="date" value={d.data} max={hoje} onChange={(e) => muda('data', e.target.value)} aria-invalid={geral('data') ? true : undefined} />
              {geral('data') ? <p className="erro">{geral('data')}</p> : null}
            </div>
            <div className="campo">
              <label htmlFor="moeda">Moeda do custo</label>
              <select id="moeda" value={d.moeda} onChange={(e) => muda('moeda', e.target.value)}>
                <option value="BRL">Real (R$)</option>
                <option value="USD">Dólar (US$) × cotação</option>
              </select>
            </div>
            {d.moeda === 'USD' ? (
              <div className="campo">
                <label htmlFor="cotacao">Cotação do dólar (R$)</label>
                <input id="cotacao" inputMode="decimal" placeholder="5,4321" value={d.cotacao} onChange={(e) => muda('cotacao', e.target.value)}
                  aria-invalid={geral('cotacao') ? true : undefined} />
                {geral('cotacao') ? <p className="erro">{geral('cotacao')}</p> : null}
              </div>
            ) : null}
            <div className="campo">
              <label htmlFor="extras">Frete e outros custos (R$)</label>
              <input id="extras" inputMode="decimal" placeholder="0,00" value={d.custosExtras} onChange={(e) => muda('custosExtras', e.target.value)} aria-describedby="extras-ajuda" />
              <p id="extras-ajuda" className="ajuda">Dividido entre os aparelhos pelo custo.</p>
            </div>
            </>) : null}
            <div className="campo">
              <label htmlFor="margem">Margem para sugerir preço (%)</label>
              <input id="margem" inputMode="decimal" value={d.margem} placeholder="Margem-alvo" onChange={(e) => muda('margem', e.target.value)} aria-invalid={geral('margem') ? true : undefined} aria-describedby="margem-ajuda" />
              <p id="margem-ajuda" className="ajuda">Vazio: a margem-alvo de cada condição. Preencha para usar uma só nesta entrada.</p>
              {geral('margem') ? <p className="erro">{geral('margem')}</p> : null}
            </div>
          </div>
        </section>

        <section className="painel" aria-labelledby="t-aparelhos">
          <h2 id="t-aparelhos">Aparelhos</h2>
          {!doCliente ? <ImportarPlanilha modelos={modelos} mapaSalvo={mapaPlanilha} listaModelos="lista-modelos" onAdicionar={adicionarImportados} abertoInicial={abrirImportar}
            marcas={opcoes.marcas} onModeloNovo={(m) => setModelos((xs) => (xs.some((x) => x.id === m.id) ? xs : [...xs, m]))} /> : null}
          <div className="campo">
            <label htmlFor="colados">Bipe, digite ou cole vários IMEIs</label>
            <div className="linha-colados">
              <textarea id="colados" rows={2} value={colados} onChange={(e) => setColados(e.target.value)}
                placeholder="Um por linha, ou separados por vírgula" />
              <button type="button" className="botao-neutro botao-pequeno" onClick={adicionarColados}>Adicionar</button>
            </div>
            <p className="ajuda">Cada IMEI vira uma linha com o modelo e a condição da última linha.</p>
          </div>
          <datalist id="lista-modelos">{modelos.map((m) => <option key={m.id} value={rotulos.porId.get(m.id)} />)}</datalist>
          <div className="tabela-rolavel">
            <table className="tabela tabela-entrada">
              <thead>
                <tr>
                  <th scope="col"><span className="visualmente-oculto">Aparelho</span></th>
                  <th scope="col">Modelo (catálogo)</th>
                  <th scope="col">IMEI</th>
                  <th scope="col">Condição</th>
                  <th scope="col">Bateria</th>
                  <th scope="col" className="direita">{rotuloCusto}</th>
                  {!doCliente ? <th scope="col" className="direita">Frete rateado</th> : null}
                  <th scope="col" className="direita">Preço de venda</th>
                  <th scope="col"><span className="visualmente-oculto">Remover</span></th>
                </tr>
              </thead>
              <tbody>
                {itens.map((l, i) => {
                  const n = i + 1;
                  const calc = calculada?.itens[i];
                  const erroId = problema(n, 'imei1', 'serial');
                  const erroModelo = problema(n, 'modeloId');
                  const erroCusto = problema(n, 'custo');
                  const erroPreco = problema(n, 'precoVenda');
                  const erroBateria = problema(n, 'bateria');
                  const repetido = i > 0 && l.repetido;
                  const erroCamera = avisoCamera?.linha === i && avisoCamera.itens === itens ? avisoCamera.texto : null;
                  const verSerial = comSerial.has(i) || Boolean(l.serial);
                  const erroChecklist = problema(n, 'checklist');
                  const marcados = itensChecklist.filter((c) => l.checklist?.[c.chave]).length;
                  return (
                    <Fragment key={i}>
                    <tr className={doCliente ? 'linha-com-checklist' : undefined}>
                      <td data-rotulo="Aparelho" className="numero discreto cel-num">{n}{repetido ? <span className="selo-repetido so-celular">Repetido do anterior</span> : null}</td>
                      <td data-rotulo="Modelo (catálogo)" className="cel-modelo">
                        <input id={`modelo-${i}`} list="lista-modelos" autoComplete="off" value={textoModelo[i] ?? ''}
                          aria-label={`Modelo (catálogo) do aparelho ${n}`}
                          onChange={(e) => escolherModelo(i, e.target.value)} aria-invalid={erroModelo ? true : undefined}
                          placeholder="Comece a digitar: iPhone 13…" />
                        {erroModelo ? <p className="erro">{erroModelo.mensagem}</p> : (textoModelo[i] && !l.modeloId ? (
                          <p className="ajuda">Escolha um modelo da lista ou <button type="button" className="link-botao link-acao" onClick={() => setCadastrando(i)}>cadastre “{textoModelo[i]}” como modelo novo</button>.</p>
                        ) : null)}
                        {repetido ? <span className="selo-repetido so-computador">Repetido do anterior</span> : null}
                        {cadastrando === i ? (
                          <CadastrarModelo texto={textoModelo[i] ?? ''} marcas={opcoes.marcas} aoCancelar={() => setCadastrando(null)}
                            aoCadastrar={(m) => {
                              setModelos((xs) => (xs.some((x) => x.id === m.id) ? xs : [...xs, m]));
                              const r = nomeAparelho({ nome: m.nome, capacidade_gb: m.capacidadeGb, cor: m.cor });
                              setTextoModelo((xs) => { const c = [...xs]; c[i] = r; return c; });
                              mudaLinha(i, 'modeloId', m.id);
                              setCadastrando(null);
                            }} />
                        ) : null}
                      </td>
                      <td data-rotulo="IMEI" className="cel-imei">
                        <div className="imei-camera">
                          <input id={`imei-${i}`} inputMode="numeric" autoComplete="off" value={l.imei} onChange={(e) => mudaLinha(i, 'imei', e.target.value)}
                            aria-label={`IMEI do aparelho ${n}`} aria-invalid={erroId ? true : undefined} className="numero" />
                          <Escanear rotulo="Câmera" descricao={`Câmera: ler o IMEI do aparelho ${n}`} classe="botao-neutro botao-camera-imei" aoLer={(c) => lidoPelaCamera(i, c)} />
                        </div>
                        {erroCamera ? <p className="erro" role="alert">{erroCamera}</p> : null}
                        {verSerial ? (
                          <input id={`serial-${i}`} autoComplete="off" value={l.serial} onChange={(e) => mudaLinha(i, 'serial', e.target.value)}
                            aria-label={`Nº de série do aparelho ${n} (sem IMEI)`} placeholder="Nº de série" className="campo-serial" />
                        ) : (
                          <button type="button" className="link-botao link-acao link-serial" onClick={() => setComSerial((s) => new Set(s).add(i))}>
                            Sem IMEI? Nº de série
                          </button>
                        )}
                        {erroId ? (
                          <p className="erro" role="alert">
                            {erroId.mensagem}
                            {erroId.link ? <> <a href={erroId.link} target="_blank" rel="noopener" className="forte">Abrir ficha</a></> : null}
                          </p>
                        ) : null}
                      </td>
                      <td data-rotulo="Condição">
                        <select id={`condicao-${i}`} aria-label={`Condição do aparelho ${n}`} value={l.condicao} onChange={(e) => mudaLinha(i, 'condicao', e.target.value)}>
                          <option value="lacrado">Lacrado</option>
                          <option value="seminovo">Seminovo</option>
                          <option value="usado">Usado</option>
                        </select>
                      </td>
                      <td data-rotulo="Bateria (%)" className="cel-curta">
                        <input id={`bateria-${i}`} inputMode="numeric" value={l.bateria} onChange={(e) => mudaLinha(i, 'bateria', e.target.value)}
                          aria-label={`Bateria (%) do aparelho ${n}`} placeholder="%" aria-invalid={erroBateria ? true : undefined} />
                        {erroBateria ? <p className="erro">{erroBateria.mensagem}</p> : null}
                      </td>
                      <td data-rotulo={`${rotuloCusto} (${moedaCusto})`} className="cel-valor">
                        <input id={`custo-${i}`} inputMode="decimal" value={l.custo} onChange={(e) => mudaLinha(i, 'custo', e.target.value)}
                          aria-label={`${rotuloCusto} (${moedaCusto}) do aparelho ${n}`} aria-invalid={erroCusto ? true : undefined} className="numero" />
                        {erroCusto ? <p className="erro">{erroCusto.mensagem}</p> : null}
                      </td>
                      {!doCliente ? <td data-rotulo="Frete rateado" className="direita numero discreto">{calc ? formatarReais(calc.custoExtra) : '—'}</td> : null}
                      <td data-rotulo="Preço de venda (R$)" className="cel-valor">
                        <input id={`preco-${i}`} inputMode="decimal" value={l.preco} onChange={(e) => mudaLinha(i, 'preco', e.target.value)}
                          placeholder={calc?.precoVenda && !l.preco ? formatarReais(calc.precoVenda).replace('R$ ', '') : ''}
                          aria-label={`Preço de venda (R$) do aparelho ${n}`} aria-describedby={`preco-ajuda-${i}`} aria-invalid={erroPreco ? true : undefined} className="numero preco-entrada" />
                        <p id={`preco-ajuda-${i}`} className="ajuda numero">{!l.preco && calc?.precoVenda ? 'sugerido' : ''}</p>
                        {erroPreco ? <p className="erro">{erroPreco.mensagem}</p> : null}
                      </td>
                      <td className="cel-remover">
                        <button type="button" className="botao-remover" onClick={() => removerLinha(i)} aria-label={`Remover aparelho ${n}`} title="Remover">×</button>
                      </td>
                    </tr>
                    {doCliente ? (
                      <tr className="linha-checklist">
                        <td colSpan={8}>
                          <span className="rotulo-campo" id={`t-checklist-${i}`}>Checklist do aparelho {n} ({marcados}/{itensChecklist.length} ok)</span>
                          <div className="pilulas-troca" role="group" aria-labelledby={`t-checklist-${i}`}>
                            {itensChecklist.map((c) => {
                              const ok = Boolean(l.checklist?.[c.chave]);
                              return (
                                <button key={c.chave} type="button" aria-pressed={ok} className="pilula-troca" onClick={() => marcar(i, c.chave, !ok)}>
                                  {ok ? <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg> : null}
                                  {c.rotulo}{c.obrigatorio ? ' (obrigatório)' : ''}
                                </button>
                              );
                            })}
                          </div>
                          {erroChecklist ? <p className="erro">{erroChecklist.mensagem}</p> : null}
                        </td>
                      </tr>
                    ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="ajuda">
            Preço sugerido = {doCliente ? 'valor pago' : 'custo + frete rateado'} com {d.margem.trim() ? `a margem de ${d.margem}%` : `a margem-alvo da condição (lacrado ${formatarPercentual(config.margens.lacrado)}, seminovo ${formatarPercentual(config.margens.seminovo)}, usado ${formatarPercentual(config.margens.usado)})`}. Deixe o preço vazio para usar o sugerido, ou digite outro em cada linha.
          </p>
          <label className="opcao">
            <input type="checkbox" checked={d.imeiPendente === 'sim'} onChange={(e) => muda('imeiPendente', e.target.checked ? 'sim' : '')} />
            Aceitar aparelho sem IMEI: fica com "IMEI pendente" no estoque e o sistema pede o IMEI na hora de vender
          </label>
          <div className="adicionar-aparelho">
            <button type="button" className="botao-neutro botao-pequeno" onClick={adicionarIgual}>Adicionar igual</button>
            <button type="button" className="botao-neutro botao-pequeno" onClick={() => { setItens((xs) => [...xs, linhaVazia()]); setTextoModelo((xs) => [...xs, '']); }}>Adicionar em branco</button>
          </div>
          <p className="ajuda rascunho-entrada" role="status">
            {semEspaco ? 'Este navegador não conseguiu guardar o rascunho. Salve a entrada antes de sair.'
              : salvoEm !== null ? `Rascunho salvo neste aparelho às ${horaDoRascunho(salvoEm)}${doCliente ? ', sem o CPF do cliente' : ''}` : null}
          </p>
        </section>
      </div>

      <aside className="painel entrada-resumo" aria-labelledby="t-resumo">
        <h2 id="t-resumo">Resumo da entrada</h2>
        <dl className="linhas-resumo numero">
          <div><dt>{qtd}</dt><dd>{calculada ? formatarReais(calculada.totalItens) : '—'}</dd></div>
          {!doCliente ? <div><dt>Frete e outros</dt><dd>{calculada ? formatarReais(calculada.custosExtras) : '—'}</dd></div> : null}
          <div className="total"><dt>{doCliente ? 'Total a pagar' : 'Total'}</dt><dd>{calculada ? formatarReais(calculada.total) : '—'}</dd></div>
        </dl>
        {!previa.ok && previa.problemas.length > 0 && problemasServidor.length === 0 ? (
          <p className="ajuda">Falta: {[...new Set(previa.problemas.map((p) => p.mensagem))].slice(0, 3).join(' ')}</p>
        ) : null}

        <fieldset className="campo">
          <legend>Situação ao entrar</legend>
          <label className="opcao"><input type="radio" name="_st" checked={d.statusInicial === 'disponivel'} onChange={() => muda('statusInicial', 'disponivel')} /> Disponível para venda</label>
          <label className="opcao"><input type="radio" name="_st" checked={d.statusInicial === 'em_revisao'} onChange={() => muda('statusInicial', 'em_revisao')} /> Em revisão (testar antes)</label>
        </fieldset>

        {d.tipo === 'compra' ? (
          <div className="campo">
            <span className="rotulo-campo">Pagamento ao fornecedor</span>
            <div role="radiogroup" aria-label="Como pagar" className="botoes-pagamento-entrada">
              {([['agora', 'Pago agora'], ['prazo', 'A prazo']] as const).map(([v, r]) => (
                <button key={v} type="button" role="radio" aria-checked={d.pagamento === v} className="pilula"
                  onClick={() => muda('pagamento', v)}>{r}</button>
              ))}
            </div>
            {d.pagamento === 'prazo' ? (
              <>
                <label htmlFor="vencimento">Vencimento</label>
                <input id="vencimento" type="date" value={d.vencimento} min={d.data} onChange={(e) => muda('vencimento', e.target.value)}
                  aria-invalid={geral('vencimento') ? true : undefined} aria-describedby="pagamento-ajuda" />
                {geral('vencimento') ? <p className="erro">{geral('vencimento')}</p> : null}
              </>
            ) : null}
            {d.pagamento === 'agora' ? (
              <>
                <label htmlFor="conta-pagamento">Saiu de</label>
                <select id="conta-pagamento" value={d.contaPagamento} onChange={(e) => muda('contaPagamento', e.target.value)}
                  aria-invalid={geral('contaPagamento') ? true : undefined} aria-describedby="pagamento-ajuda">
                  {opcoes.contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
                {geral('contaPagamento') ? <p className="erro">{geral('contaPagamento')}</p> : null}
              </>
            ) : null}
            {geral('pagamento') ? <p className="erro">{geral('pagamento')}</p> : null}
            <p id="pagamento-ajuda" className="ajuda">
              {d.pagamento === 'prazo' ? 'Fica em aberto em Contas a pagar até você pagar.'
                : d.pagamento === 'agora' ? 'O valor sai do saldo desta conta, na data da entrada.'
                  : 'Escolha: já pagou o fornecedor ou vai pagar depois?'}
            </p>
          </div>
        ) : null}

        {doCliente ? (
          <div className="campo">
            <span className="rotulo-campo">Pagamento ao cliente (sai do caixa)</span>
            <div role="radiogroup" aria-label="Pagamento ao cliente" className="botoes-pagamento-entrada">
              {([['dinheiro', 'Dinheiro'], ['pix', 'Pix']] as const).map(([v, r]) => (
                <button key={v} type="button" role="radio" aria-checked={d.formaCompra === v} className="pilula"
                  onClick={() => muda('formaCompra', v)}>{r}</button>
              ))}
            </div>
            {geral('formaCompra') ? <p className="erro">{geral('formaCompra')}</p> : null}
            {caixaAberto
              ? <p className="ajuda">Sai do caixa aberto agora{d.formaCompra === 'pix' ? ' (Pix da loja para o cliente)' : ''}. Depois de salvar, o termo abre para o cliente assinar.</p>
              : <p className="aviso" role="status">O caixa está fechado. <Link href="/caixa">Abra o caixa</Link> antes de salvar: o pagamento ao cliente sai dele.</p>}
          </div>
        ) : null}

        <label className="opcao">
          <input type="checkbox" name="etiquetas" value="1" checked={imprimirEtiquetas} onChange={(e) => setImprimirEtiquetas(e.target.checked)} />
          Imprimir etiquetas ao salvar
        </label>

        <div className="campo">
          <label htmlFor="observacao">Observação</label>
          <input id="observacao" maxLength={500} value={d.observacao} onChange={(e) => muda('observacao', e.target.value)} />
        </div>

        {problemasServidor.length > 0 ? (
          <p className="erro" role="alert">Corrija {problemasServidor.length === 1 ? 'o campo marcado' : `os ${problemasServidor.length} campos marcados`} e salve de novo.</p>
        ) : null}
        {erroGeralServidor ? <p className="erro" role="alert">{erroGeralServidor}</p> : null}

        <button type="submit" className="botao-principal" disabled={enviando || salva}>{enviando || salva ? 'Salvando…' : 'Salvar entrada'}</button>
        <p className="ajuda centro">
          {d.tipo === 'compra'
            ? `Cria ${qtd} no estoque e ${d.pagamento === 'prazo' ? `a conta a pagar${d.vencimento ? ` em ${dataCurta(d.vencimento)}` : ''}` : d.pagamento === 'agora' ? `o pagamento ao fornecedor${contaPagamento ? `, saindo de ${contaPagamento}` : ''}` : 'o pagamento ao fornecedor'}.`
            : doCliente
              ? `Cria ${qtd} no estoque, a saída do caixa em ${d.formaCompra === 'pix' ? 'Pix' : 'dinheiro'} e o termo para o cliente assinar.`
              : `Cria ${qtd} no estoque, sem conta a pagar.`}
        </p>
        <Link href="/estoque" className="centro">Cancelar</Link>
      </aside>
    </form>
  );
}
