'use client';

import { SemResultado } from '@/components/SemResultado.tsx';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from 'react';
import {
  calcularVenda, cobrarParaReceber, ErroDominio, motivoParaNaoGuardar, obrigatorioFaltando, formatarReais, lerPercentual, lerReais, repassarTaxaNoPreco, repassarTaxas, ROTULO_FORMA, taxaDaForma, taxaSobre, vendaFechada,
  ROTULO_CUSTO_VENDA, somarCustosVenda, MAXIMO_CUSTOS_VENDA, VALIDADES_ORCAMENTO, type CustoVenda, type ItemChecklist, type DescontoInformado, type FormaPagamento, type PagamentoInformado,
} from '@gestorcell/core';
import { buscarClientesAcao, buscarParaVendaAcao, criarClienteAcao, enviarVendaGuardadaAcao, finalizarVendaAcao, guardarEsperaAcao } from '@/lib/vendas/acoes.ts';
import { salvarOrcamentoAcao } from '@/lib/orcamentos/acoes.ts';
import { informarImeiAcao } from '@/lib/aparelho/acoes.ts';
import type { EsperaRetomada } from '@/lib/vendas/espera.ts';
import type { ClienteNaVenda, ItemParaVenda, RetratoParaVenda } from '@/lib/vendas/dados.ts';
import { buscarClientesNoRetrato, buscarNoRetrato, ehFaltaDeConexao, type VendaGuardada } from '@/lib/vendas/sem-internet.ts';
import { barraDaVenda, contarChecklist, identificacaoDaTroca, notaDaForma, resumoDoTotal, separarDetalhe, textoRepasse, trocaMudou, type FaltaNaVenda, type FormaDoPdv } from '@/lib/vendas/pdv-regras.ts';
import { formatarPercentual } from '@/lib/formato.ts';
import { AvisoSair } from './AvisoSair.tsx';
import { LimiteCrediario, useLimiteCrediario } from './LimiteCrediario.tsx';
import { TrocaPainel, type Troca } from './TrocaPainel.tsx';
import { CalculadoraPainel } from '../calculadora/CalculadoraPainel.tsx';
import type { EscolhaCalculadora, MaqCalculadora } from '../calculadora/Calculadora.tsx';
import { Escanear } from '@/components/Escanear.tsx';
import { rotuloModelo, type ModeloCatalogo } from '@/lib/modelos/escolha.ts';
import { FormularioCusto } from '@/components/FormularioCusto.tsx';

type Maq = MaqCalculadora;

interface Props {
  maquininhas: Maq[];
  /** Catálogo (com os modelos da loja) para o aparelho da troca. */
  modelos: ModeloCatalogo[];
  marcas: string[];
  origens: string[];
  descontoMaximoBps: number;
  pode: { editarPreco: boolean; descontoAcima: boolean; verLucro: boolean; cadastrarProduto?: boolean; definirLimite: boolean; lancarContas: boolean };
  /** Nome da loja, para a prévia do termo da troca. */
  loja: string;
  /** Lucro escondido ao abrir (cookie "ocultar_valores", o mesmo do Início). */
  lucroOculto: boolean;
  /** Venda em espera ou orçamento sendo retomado. */
  inicial?: EsperaRetomada | null;
  /** "Virar venda": o orçamento que fica ligado à venda. */
  orcamentoId?: string | null;
  /** Itens ativos do checklist da troca da loja (Configurações). */
  checklistTroca: ItemChecklist[];
  /** Margens-alvo de seminovo e usado: preço sugerido do aparelho da troca. */
  margensTroca: { seminovo: number; usado: number };
  /** Vender sem internet (tela 23): conexão, retrato do estoque e onde guardar a venda. */
  semInternet: SemInternetPdv;
  /** Venda guardada pendente aberta no Vender: finaliza com a mesma chave. */
  chaveEnvio?: string | null;
}

export interface SemInternetPdv {
  online: boolean;
  retrato: RetratoParaVenda | null;
  caixaId: string;
  /** Guarda neste aparelho; false quando o navegador não deixa guardar. */
  guardar: (g: VendaGuardada) => boolean;
  /** A venda com esta chave entrou no banco: sai das guardadas. */
  enviada: (chave: string) => void;
  aviso: ReactNode;
}

interface Linha extends ItemParaVenda { chave: string; quantidade: number; precoTexto: string }
type FormaPdv = FormaPagamento | 'crediario';
/** `valorTexto` é a parte do preço que o pagamento cobre; com `repassarTaxa` (só no crédito), a taxa entra por cima na conta. */
interface Pagamento { forma: FormaPdv; valorTexto: string; maquininhaId: string; parcelas: number; vencimento?: string; repassarTaxa?: boolean }
const ROTULO_PDV: Record<FormaPdv, string> = { ...ROTULO_FORMA, crediario: 'Crediário' };
const ROTULO_BOTAO: Record<FormaDoPdv, string> = { pix: 'Pix', credito: 'Crédito', debito: 'Débito', dinheiro: 'Dinheiro', crediario: 'Crediário', dividir: 'Dividir' };
const daquiA30Dias = () => new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
const trocaVazia = (itens: readonly ItemChecklist[]): Troca => ({
  modeloTexto: '', imei: '', condicao: 'usado', bateria: '', valorTexto: '', observacao: '',
  checklist: Object.fromEntries(itens.map((i) => [i.chave, false])),
});
const COOKIE_OCULTAR = 'ocultar_valores';
const NOTA_CONTA: Record<CustoVenda['conta'], string> = { ligar: 'ligado à conta a pagar', criar: 'cria conta a pagar', nenhuma: 'sem conta a pagar' };

const reais = (c: number | null) => (c === null ? '' : formatarReais(c).replace('R$ ', ''));
function centavos(t: string): number | null {
  if (!t.trim()) return null;
  try { return lerReais(t); } catch (e) { if (e instanceof ErroDominio) return null; throw e; }
}

function trocaValida(t: unknown): t is Troca {
  const x = t as Troca;
  return typeof x?.modeloTexto === 'string' && typeof x.imei === 'string' && typeof x.valorTexto === 'string' && typeof x.checklist === 'object';
}

function EtiquetaImei({ texto }: { texto: string }) {
  return <span className="etiqueta-imei"><span aria-hidden="true" className="barras-imei" />{texto}</span>;
}

export function Pdv({ maquininhas, modelos: catalogo, marcas, origens, descontoMaximoBps, pode, loja, lucroOculto, inicial, orcamentoId = null, checklistTroca, margensTroca, semInternet, chaveEnvio = null }: Props) {
  const { online, retrato } = semInternet;
  const router = useRouter();
  // chave da venda: a mesma não grava duas vezes, nem se a conexão cair no meio do envio
  const [chave] = useState(() => chaveEnvio ?? crypto.randomUUID());
  const padrao = maquininhas.find((m) => m.padrao)?.id ?? maquininhas[0]?.id ?? '';
  const [busca, setBusca] = useState('');
  const [resultados, setResultados] = useState<ItemParaVenda[] | null>(null);
  const [linhas, setLinhas] = useState<Linha[]>(() => (inicial?.estado.linhas ?? []).flatMap((l) => {
    const i = inicial?.itens.find((x) => x.tipo === l.tipo && x.id === l.id);
    if (!i) return [];
    return [{ ...i, chave: `${i.tipo}:${i.id}`, quantidade: Math.min(l.quantidade, i.saldo ?? 1), precoTexto: pode.editarPreco && l.precoTexto ? l.precoTexto : reais(i.preco) }];
  }));
  const [descTipo, setDescTipo] = useState<'valor' | 'percentual'>(inicial?.estado.descTipo ?? 'valor');
  const [descTexto, setDescTexto] = useState(inicial?.estado.descTexto ?? '');
  const [descAberto, setDescAberto] = useState(Boolean(inicial?.estado.descTexto));
  const [cliente, setCliente] = useState<ClienteNaVenda | null>(inicial?.estado.cliente ?? null);
  const [buscaCliente, setBuscaCliente] = useState('');
  const [clientes, setClientes] = useState<ClienteNaVenda[] | null>(null);
  const [novoCliente, setNovoCliente] = useState<{ nome: string; whatsapp: string; origem: string } | null>(null);
  // Pagamento: um botão (uma forma com o total) ou "Dividir" (várias linhas, como antes).
  const [modo, setModo] = useState<'unico' | 'dividir' | null>(null);
  const [unico, setUnico] = useState<Pagamento | null>(null);
  const [pagamentos, setPagamentos] = useState<Pagamento[]>([]);
  const [observacao, setObservacao] = useState(inicial?.estado.observacao ?? '');
  const [trocas, setTrocas] = useState<Troca[]>(() => (inicial?.estado.trocas ?? []).filter(trocaValida));
  // brinde e frete que a loja paga: baixam o lucro, sem mudar o total nem o recibo
  const [custos, setCustos] = useState<CustoVenda[]>(() => (pode.verLucro ? inicial?.estado.custos ?? [] : []));
  const [custoAberto, setCustoAberto] = useState(false);
  // painel da troca: `indice` diz qual troca da venda está sendo editada (null = nova) e
  // `original` é como ela abriu, para só perguntar ao fechar quando algo mudou
  const [painelTroca, setPainelTroca] = useState<{ indice: number | null; original: Troca; troca: Troca } | null>(null);
  const trocaAberta = painelTroca?.troca ?? null;
  const [erroTroca, setErroTroca] = useState('');
  const [calcAberta, setCalcAberta] = useState(false);
  const [cpf, setCpf] = useState('');
  const [oculto, setOculto] = useState(lucroOculto);
  // catálogo da página + o que foi cadastrado agora na troca
  const [modelosNovos, setModelosNovos] = useState<ModeloCatalogo[]>([]);
  const modelos = useMemo(() => [...catalogo, ...modelosNovos.filter((n) => !catalogo.some((m) => m.id === n.id))], [catalogo, modelosNovos]);
  const modeloPorRotulo = useMemo(() => new Map(modelos.map((m) => [rotuloModelo(m).toLowerCase(), m.id])), [modelos]);
  const [validade, setValidade] = useState(7);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState(inicial?.indisponiveis && inicial.id ? `${inicial.indisponiveis} ${inicial.indisponiveis === 1 ? 'item guardado não está' : 'itens guardados não estão'} mais à venda e ${inicial.indisponiveis === 1 ? 'saiu' : 'saíram'} do carrinho.` : '');
  const [enviando, iniciar] = useTransition();
  const campoBusca = useRef<HTMLInputElement>(null);

  // sem internet, a busca é no retrato do estoque baixado com a tela aberta
  async function buscarItens(t: string): Promise<ItemParaVenda[]> {
    if (!online) return retrato ? buscarNoRetrato(retrato.itens, t) : [];
    try { return await buscarParaVendaAcao(t); } catch (e) {
      if (ehFaltaDeConexao(e)) return retrato ? buscarNoRetrato(retrato.itens, t) : [];
      throw e;
    }
  }
  async function buscarClientes(t: string): Promise<ClienteNaVenda[]> {
    if (!online) return retrato ? buscarClientesNoRetrato(retrato.clientes, t) : [];
    try { return await buscarClientesAcao(t); } catch (e) {
      if (ehFaltaDeConexao(e)) return retrato ? buscarClientesNoRetrato(retrato.clientes, t) : [];
      throw e;
    }
  }

  // busca com pequena espera enquanto digita
  useEffect(() => {
    const t = busca.trim();
    if (t.length < 2) { setResultados(null); return; }
    let vale = true;
    const h = setTimeout(() => { void buscarItens(t).then((r) => { if (vale) setResultados(r); }); }, 250);
    return () => { vale = false; clearTimeout(h); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busca, online, retrato]);

  useEffect(() => {
    const t = buscaCliente.trim();
    if (t.length < 2) { setClientes(null); return; }
    let vale = true;
    const h = setTimeout(() => { void buscarClientes(t).then((r) => { if (vale) setClientes(r); }); }, 250);
    return () => { vale = false; clearTimeout(h); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buscaCliente, online, retrato]);

  // F2 já no Vender: põe o cursor no campo de bipar (em outra tela, a busca geral abre o Vender).
  useEffect(() => {
    function tecla(e: KeyboardEvent) {
      if (e.key !== 'F2' || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      campoBusca.current?.focus();
    }
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, []);

  // O erro fica sempre à vista na barra do celular: mudou a venda, ele já não vale.
  useEffect(() => { setErro(''); }, [linhas, trocas, custos, custoAberto, cliente, modo, unico, pagamentos, descTipo, descTexto]);

  // F12 finaliza a venda (protótipo, tela 2), só quando o botão está liberado.
  const botaoFinalizar = useRef<HTMLButtonElement>(null);
  const botaoBarra = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    function tecla(e: KeyboardEvent) {
      if (e.key !== 'F12' || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      const b = botaoFinalizar.current;
      if (b && !b.disabled) b.click();
    }
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, []);

  // Aparelho com IMEI pendente: pede o IMEI (bipado ou digitado) antes de pôr na venda.
  const [pedirImei, setPedirImei] = useState<ItemParaVenda | null>(null);
  const [imeiTexto, setImeiTexto] = useState('');
  const [erroImei, setErroImei] = useState('');
  const [salvandoImei, iniciarImei] = useTransition();
  function confirmarImei() {
    const item = pedirImei;
    if (!item) return;
    const t = imeiTexto.trim();
    if (!online) { setErroImei('Sem internet não dá para salvar o IMEI. Tire o aparelho da venda ou espere a conexão voltar.'); return; }
    const pareceImei = /^[\d\s.-]{14,}$/.test(t);
    iniciarImei(async () => {
      const r = await informarImeiAcao(item.id, pareceImei ? t : '', pareceImei ? '' : t);
      if (!r.ok) { setErroImei(r.erro); return; }
      setPedirImei(null); setImeiTexto(''); setErroImei('');
      const pronto = { ...item, pendente: false, detalhe: (item.detalhe ?? '').replace('IMEI pendente', r.detalhe) };
      // item de carrinho retomado: só atualiza a linha
      if (linhas.some((l) => l.tipo === 'aparelho' && l.id === item.id)) {
        setLinhas((ls) => ls.map((l) => (l.tipo === 'aparelho' && l.id === item.id ? { ...l, pendente: false, detalhe: pronto.detalhe } : l)));
        setAviso(`IMEI de ${item.descricao} salvo.`);
      } else adicionar(pronto);
    });
  }

  function adicionar(i: ItemParaVenda) {
    setErro('');
    if (i.tipo === 'aparelho' && i.pendente) {
      setPedirImei(i); setImeiTexto(''); setErroImei(''); setResultados(null);
      setAviso(`${i.descricao} está com IMEI pendente: informe o IMEI para vender.`);
      return;
    }
    const chave = `${i.tipo}:${i.id}`;
    const existe = linhas.find((l) => l.chave === chave);
    if (existe) {
      if (i.tipo === 'aparelho') { setAviso(`${i.descricao} já está na venda.`); return; }
      setLinhas((ls) => ls.map((l) => (l.chave === chave ? { ...l, quantidade: Math.min(l.quantidade + 1, l.saldo ?? 99999) } : l)));
    } else {
      if (i.tipo === 'produto' && (i.saldo ?? 0) < 1) { setAviso(`${i.descricao} está sem estoque.`); return; }
      setLinhas((ls) => [...ls, { ...i, chave, quantidade: 1, precoTexto: reais(i.preco) }]);
    }
    setAviso(`${i.descricao} adicionado.`);
    setBusca('');
    setResultados(null);
    campoBusca.current?.focus();
  }

  // Enter na busca: leitor de código de barras ou IMEI digitado adiciona direto quando só um item bate
  async function buscarEnter(codigo?: string) {
    const t = (codigo ?? busca).trim();
    if (t.length < 2) return;
    const r = await buscarItens(t);
    if (r.length === 1) adicionar(r[0]!);
    else setResultados(r);
  }

  const desconto: DescontoInformado | null = useMemo(() => {
    if (!descTexto.trim()) return null;
    try {
      if (descTipo === 'percentual') return { tipo: 'percentual', bps: lerPercentual(descTexto, 'desconto') };
      const v = lerReais(descTexto);
      return v > 0 ? { tipo: 'valor', valor: v } : null;
    } catch (e) { if (e instanceof ErroDominio) return null; throw e; }
  }, [descTipo, descTexto]);

  const valorTroca = trocas.reduce((a, t) => a + (centavos(t.valorTexto) ?? 0), 0);
  const itensCalc = useMemo(() => linhas.map((l) => ({ chave: l.chave, quantidade: l.quantidade, precoUnitario: centavos(l.precoTexto) ?? -1, custoUnitario: l.custo ?? 0 })), [linhas]);
  const pagsTroca = useMemo((): PagamentoInformado[] => trocas.map((t) => ({ forma: 'troca', valor: centavos(t.valorTexto) ?? 0 })), [trocas]);

  // Total da venda (sem as formas de pagamento): base do "Total a cobrar" e do botão que cobra o total numa forma só.
  const base = useMemo(() => {
    if (itensCalc.length === 0 || itensCalc.some((i) => i.precoUnitario < 0)) return null;
    try { return calcularVenda({ itens: itensCalc, desconto, pagamentos: pagsTroca }); } catch (e) { if (e instanceof ErroDominio) return null; throw e; }
  }, [itensCalc, desconto, pagsTroca]);
  const aCobrar = base === null ? 0 : Math.max(0, base.total - valorTroca);

  const pagamentosEfetivos: Pagamento[] = useMemo(() => {
    if (modo === 'dividir') return pagamentos;
    if (modo === 'unico' && unico) {
      const recebido = unico.forma === 'dinheiro' ? centavos(unico.valorTexto) : null;
      return [{ ...unico, valorTexto: recebido ? unico.valorTexto : reais(aCobrar) }];
    }
    return [];
  }, [modo, unico, pagamentos, aCobrar]);

  const calc = useMemo(() => {
    if (itensCalc.length === 0 || itensCalc.some((i) => i.precoUnitario < 0)) return { problema: itensCalc.length ? 'Confira o preço dos itens.' : '', onde: 'preco' as const };
    const pags: (PagamentoInformado & { repassarTaxa?: boolean; posicao?: number })[] = [...pagsTroca];
    for (const [posicao, p] of pagamentosEfetivos.entries()) {
      const v = centavos(p.valorTexto);
      if (v === null || v <= 0) continue;
      const pg: (typeof pags)[number] = { forma: p.forma, valor: v, posicao };
      if (p.forma === 'debito' || p.forma === 'credito') {
        const m = maquininhas.find((x) => x.id === p.maquininhaId);
        if (!m) return { problema: 'Escolha a maquininha do cartão.', onde: 'pagamento' as const };
        try {
          pg.taxaBps = taxaDaForma({ debitoBps: m.debitoBps, creditoBps: m.creditoBps }, p.forma, p.forma === 'credito' ? p.parcelas : 1);
        } catch (e) { if (e instanceof ErroDominio) return { problema: e.message, onde: 'pagamento' as const }; throw e; }
        if (p.forma === 'credito') { pg.parcelas = p.parcelas; pg.repassarTaxa = p.repassarTaxa === true; }
      }
      if (p.forma === 'crediario') pg.parcelas = p.parcelas;
      pags.push(pg);
    }
    try {
      const r = repassarTaxas({ itens: itensCalc, desconto, pagamentos: pags });
      return {
        venda: calcularVenda({ itens: r.itens, desconto, pagamentos: r.pagamentos, custosDaVenda: somarCustosVenda(custos) }),
        acrescimo: r.acrescimo,
        // o que passar em cada pagamento, já com a taxa repassada
        cobrados: new Map(r.pagamentos.flatMap((p) => (p.posicao === undefined ? [] : [[p.posicao, p.valor] as const]))),
      };
    } catch (e) {
      if (e instanceof ErroDominio) {
        const onde: FaltaNaVenda = e.codigo.startsWith('DESCONTO') ? 'desconto' : e.codigo === 'TROCA_MAIOR_QUE_VENDA' ? 'troca' : 'pagamento';
        return { problema: e.message, onde };
      }
      throw e;
    }
  }, [itensCalc, desconto, pagamentosEfetivos, maquininhas, pagsTroca, custos]);

  const venda = 'venda' in calc ? calc.venda : null;
  const acrescimo = 'acrescimo' in calc ? calc.acrescimo : 0;
  const cobradoDe = (i: number) => ('cobrados' in calc ? calc.cobrados.get(i) : undefined) ?? centavos(pagamentosEfetivos[i]?.valorTexto ?? '') ?? 0;
  // o que o cliente paga: o preço e a taxa repassada
  const totalACobrar = aCobrar + acrescimo;
  // sobre o preço sem a taxa repassada, como no servidor
  const acimaDoLimite = venda && base ? base.descontoBps > descontoMaximoBps && !pode.descontoAcima : false;
  const faltaCliente = (trocas.length > 0 || pagamentosEfetivos.some((p) => p.forma === 'crediario')) && !cliente;
  const imeiPendente = linhas.some((l) => l.pendente);
  // só a parte no crediário usa o limite do cliente (na venda dividida também)
  const usaCrediario = pagamentosEfetivos.some((p) => p.forma === 'crediario');
  const noCrediario = pagamentosEfetivos.reduce((a, p) => a + (p.forma === 'crediario' ? Math.max(0, centavos(p.valorTexto) ?? 0) : 0), 0);
  const credito = useLimiteCrediario(usaCrediario && cliente ? cliente.id : null, online);
  const semLimite = noCrediario > 0 && credito.naoCobre(noCrediario);
  const pronta = venda !== null && vendaFechada(venda) && !acimaDoLimite && !faltaCliente && !imeiPendente && !semLimite;

  const escolhida: FormaDoPdv | null = modo === 'dividir' ? 'dividir' : modo === 'unico' && unico ? unico.forma as FormaDoPdv : null;
  const botoes: FormaDoPdv[] = (['pix', 'credito', 'debito', 'dinheiro', 'crediario', 'dividir'] as const)
    .filter((f) => maquininhas.length > 0 || (f !== 'debito' && f !== 'credito'));

  // Barra de baixo no celular: acompanha a venda até o Finalizar (melhoria 13).
  const comValor = pagamentosEfetivos.filter((p) => (centavos(p.valorTexto) ?? 0) > 0);
  const nomeDaForma = (p: Pagamento) => `${ROTULO_BOTAO[p.forma as FormaDoPdv]}${(p.forma === 'credito' || p.forma === 'crediario') && p.parcelas > 1 ? ` ${p.parcelas}x` : ''}${p.repassarTaxa && acrescimo > 0 ? ' com taxa' : ''}`;
  const semCliente = trocas.length > 0 ? 'Escolha ou cadastre o cliente: a troca precisa do nome dele no termo.' : 'Escolha o cliente: o crediário fica no nome dele.';
  const barra = barraDaVenda({
    total: base === null ? null : totalACobrar,
    escolheu: escolhida !== null,
    formas: comValor.map(nomeDaForma),
    restante: venda?.restante ?? 0,
    troco: venda?.troco ?? 0,
    pronta,
    pendencias: [
      'problema' in calc && calc.problema ? { onde: calc.onde, aviso: calc.problema } : null,
      imeiPendente ? { onde: 'imei', aviso: 'Há aparelho com IMEI pendente: informe o IMEI para vender.' } : null,
      acimaDoLimite ? { onde: 'desconto', aviso: `O desconto passa do limite de ${formatarPercentual(descontoMaximoBps)}. Peça a quem pode liberar.` } : null,
      faltaCliente ? { onde: 'cliente', aviso: semCliente } : null,
      semLimite ? { onde: 'limite', aviso: 'O limite do crediário não cobre esta venda.' } : null,
    ],
  });
  // o que a barra já diz não se repete no pagamento (só no celular)
  const naBarra = barra.aviso ? ' so-computador' : '';

  /** "Ver o que falta": leva até o campo que resolve a pendência e põe o cursor nele. */
  function irParaOQueFalta(onde: FaltaNaVenda) {
    if (onde === 'desconto') setDescAberto(true);
    const pendente = linhas.find((l) => l.pendente);
    if (onde === 'imei' && pendente && !pedirImei) { setPedirImei(pendente); setImeiTexto(''); setErroImei(''); }
    const semPreco = linhas.find((l) => (centavos(l.precoTexto) ?? -1) < 0);
    const ids: Record<FaltaNaVenda, string[]> = {
      preco: semPreco ? [`preco-${semPreco.chave}`] : [],
      desconto: ['desconto'],
      troca: ['editar-troca-0'],
      imei: ['imei-pendente'],
      cliente: ['cliente-nome', 'busca-cliente'],
      limite: ['limite-na-venda', 'limite-crediario'],
      pagamento: modo === 'dividir' ? [venda ? 'outra-forma' : `valor-pg-${pagamentos.length - 1}`] : ['valor-pg-0'],
    };
    // espera a tela abrir o campo (desconto e IMEI)
    requestAnimationFrame(() => {
      const alvo = [...ids[onde], 't-pagamento'].map((id) => document.getElementById(id)).find((e) => e !== null);
      alvo?.focus({ preventScroll: true });
      alvo?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  function escolherForma(f: FormaDoPdv) {
    setErro('');
    if (f === 'dividir') {
      if (modo !== 'dividir') {
        setPagamentos(pagamentosEfetivos.length > 0 ? pagamentosEfetivos
          : [{ forma: 'pix', valorTexto: aCobrar > 0 ? reais(aCobrar) : '', maquininhaId: padrao, parcelas: 1 }]);
        setModo('dividir');
      }
      return;
    }
    setUnico({ forma: f, valorTexto: '', maquininhaId: unico?.maquininhaId ?? padrao, parcelas: 1, ...(f === 'crediario' ? { vencimento: daquiA30Dias() } : {}) });
    setModo('unico');
  }

  function adicionarPagamento() {
    const restante = aCobrar - pagamentos.reduce((a, p) => a + (centavos(p.valorTexto) ?? 0), 0);
    setPagamentos((ps) => [...ps, { forma: 'pix', valorTexto: restante > 0 ? reais(restante) : '', maquininhaId: padrao, parcelas: 1 }]);
  }
  const mudaPagamento = (i: number, p: Partial<Pagamento>) => setPagamentos((ps) => ps.map((x, n) => (n === i ? { ...x, ...p } : x)));
  const mudaUnico = (p: Partial<Pagamento>) => setUnico((u) => (u ? { ...u, ...p } : u));

  // Calculadora no painel: começa com o que falta pagar; "Usar na venda" vira o pagamento no cartão.
  const faltaParaCalculadora = modo === 'dividir' ? Math.max(0, aCobrar - pagamentos.reduce((a, p) => a + (centavos(p.valorTexto) ?? 0), 0)) : aCobrar;
  const descricaoVenda = linhas.length === 0 ? null
    : linhas.length === 1 ? linhas[0]!.descricao
      : `${linhas[0]!.descricao} e mais ${linhas.length - 1} ${linhas.length === 2 ? 'item' : 'itens'}`;
  const motivoSemUsar = linhas.length === 0 ? 'Adicione um item à venda para usar a simulação.'
    : base === null ? 'Confira o preço dos itens da venda.' : undefined;
  function usarCalculadora(e: EscolhaCalculadora) {
    setErro('');
    let acrescimo = 0;
    // No crédito, a taxa repassada é a caixinha do pagamento: marcar também o preço cobraria duas vezes.
    if (e.forma === 'debito' && e.repassar && e.bruto > e.valor) {
      // No débito, sobe o preço do item na hora (decisão do dono: sem linha de acréscimo na venda).
      try {
        const r = repassarTaxaNoPreco({ itens: itensCalc, desconto, acrescimo: e.bruto - e.valor });
        setLinhas((ls) => ls.map((l) => (l.chave === r.chave ? { ...l, precoTexto: reais(r.precoUnitario) } : l)));
        acrescimo = r.acrescimoReal;
      } catch (err) {
        if (err instanceof ErroDominio) { setErro(err.message); setCalcAberta(false); return; }
        throw err;
      }
    }
    const pg: Pagamento = { forma: e.forma, valorTexto: reais(e.valor + acrescimo), maquininhaId: e.maquininhaId, parcelas: e.parcelas, ...(e.forma === 'credito' ? { repassarTaxa: e.repassar } : {}) };
    if (modo === 'dividir') setPagamentos((ps) => [...ps, pg]);
    else if (e.valor === aCobrar) { setUnico({ ...pg, valorTexto: '' }); setModo('unico'); }
    else { setPagamentos([pg]); setModo('dividir'); }
    setCalcAberta(false);
  }

  async function cadastrarCliente() {
    if (!novoCliente) return;
    setErro('');
    if (!online) { setErro('Sem internet não dá para cadastrar cliente novo. Busque um cliente já cadastrado ou venda sem cliente.'); return; }
    const r = await criarClienteAcao(novoCliente);
    if (r.erro) { setErro(r.erro); return; }
    if (r.cliente) { setCliente(r.cliente); setNovoCliente(null); setBuscaCliente(''); }
  }

  function finalizar() {
    if (!venda || !pronta) return;
    if (custoAberto) { setErro('Adicione ou cancele o custo que está aberto antes de finalizar.'); return; }
    setErro('');
    const carrinho = {
      linhas: linhas.map((l) => ({ tipo: l.tipo, id: l.id, quantidade: l.quantidade, preco: centavos(l.precoTexto) })),
      desconto,
      pagamentos: pagamentosEfetivos.map((p, i) => ({ p, i })).filter(({ p }) => (centavos(p.valorTexto) ?? 0) > 0).map(({ p, i }) => ({
        forma: p.forma, valor: centavos(p.valorTexto),
        ...(p.forma === 'credito' && p.repassarTaxa ? { repassarTaxa: true, cobrado: cobradoDe(i) } : {}),
        ...(p.forma === 'debito' || p.forma === 'credito' ? { maquininhaId: p.maquininhaId } : {}),
        ...(p.forma === 'credito' || p.forma === 'crediario' ? { parcelas: p.parcelas } : {}),
        ...(p.forma === 'crediario' ? { vencimento: p.vencimento ?? daquiA30Dias() } : {}),
      })),
      clienteId: cliente?.id ?? null,
      cpfCliente: trocas.length > 0 && cpf.trim() ? cpf : null,
      trocas: trocas.map((t) => ({
        modeloId: modeloPorRotulo.get(t.modeloTexto.trim().toLowerCase()) ?? '',
        ...(/^\d[\d\s.-]{13,}$/.test(t.imei.trim()) ? { imei: t.imei } : { serial: t.imei }),
        condicao: t.condicao,
        bateria: t.bateria.trim() ? Number(t.bateria.replace('%', '')) : null,
        valor: centavos(t.valorTexto),
        checklist: t.checklist,
        observacao: t.observacao,
      })),
      observacao,
      custos,
    };
    // venda retomada da espera ou do orçamento: o caminho de antes (some da lista junto com a venda)
    if (orcamentoId || inicial?.id) {
      if (!online) { setErro('Venda retomada da espera ou do orçamento só finaliza com internet. Espere a conexão voltar.'); return; }
      iniciar(async () => {
        try {
          const r = await finalizarVendaAcao(carrinho, orcamentoId ? null : inicial?.id || null, orcamentoId);
          if (r?.erro) { setErro(r.erro); credito.conferir(); if (acrescimo > 0) router.refresh(); }
        } catch (e) {
          if (!ehFaltaDeConexao(e)) throw e;
          setErro('A conexão caiu. Confira em Vendas se a venda entrou antes de tentar de novo.');
        }
      });
      return;
    }
    if (!online) { guardarNoAparelho(carrinho); return; }
    iniciar(async () => {
      try {
        const r = await enviarVendaGuardadaAcao(chave, carrinho, null, null);
        if (r.ok) { semInternet.enviada(chave); router.push(`/vendas/${r.vendaId}?nova=1`); return; }
        setErro(r.erro);
        credito.conferir();
        // a taxa pode ter mudado com a tela aberta: busca as maquininhas de novo
        if (acrescimo > 0) router.refresh();
      } catch (e) {
        if (!ehFaltaDeConexao(e)) throw e;
        if (chaveEnvio) { setErro('Sem internet: a venda continua pendente neste aparelho. Tente quando a conexão voltar.'); return; }
        guardarNoAparelho(carrinho);
      }
    });
  }

  /** Sem internet: a venda fica neste aparelho e vai para o banco quando a conexão voltar (mesma chave). */
  function guardarNoAparelho(carrinho: { linhas: { tipo: 'aparelho' | 'produto'; id: string; quantidade: number }[]; pagamentos: { forma: string; valor: number | null; cobrado?: number; parcelas?: number }[] }) {
    if (!venda) return;
    if (chaveEnvio) { setErro('Sem internet: a venda continua pendente neste aparelho. Tente quando a conexão voltar.'); return; }
    const motivo = motivoParaNaoGuardar({ trocas: trocas.length, imeiPendente });
    if (motivo) { setErro(motivo); return; }
    const ok = semInternet.guardar({
      chave, vendidaEm: new Date().toISOString(), caixaId: semInternet.caixaId, carrinho,
      estado: estadoDoPdv(),
      itens: linhas.map(({ chave: _c, quantidade: _q, precoTexto: _p, ...i }) => i),
      resumo: {
        total: venda.total, troco: venda.troco, cliente: cliente?.nome ?? null,
        itens: linhas.map((l, n) => ({ descricao: l.descricao, detalhe: l.detalhe, quantidade: l.quantidade, total: venda.itens[n]?.total ?? 0 })),
        pagamentos: carrinho.pagamentos.map((p) => ({ forma: p.forma, valor: p.cobrado ?? p.valor ?? 0, ...(p.parcelas ? { parcelas: p.parcelas } : {}) })),
      },
      situacao: 'aguardando', erro: null,
    });
    if (!ok) setErro('Este navegador não deixou guardar a venda. Não entregue o produto: anote a venda e lance quando a internet voltar.');
  }

  const estadoDoPdv = () => ({
    linhas: linhas.map((l) => ({ tipo: l.tipo, id: l.id, quantidade: l.quantidade, precoTexto: l.precoTexto })),
    descTipo, descTexto, cliente, trocas, observacao, custos,
  });

  // aviso ao sair: só com itens na venda e algo diferente de quando a tela abriu
  const [estadoAoAbrir] = useState(() => JSON.stringify(estadoDoPdv()));
  const avaliacaoPendente = painelTroca !== null && trocaMudou(painelTroca.original, painelTroca.troca);
  const mudou = avaliacaoPendente || ((linhas.length > 0 || trocas.length > 0) && JSON.stringify(estadoDoPdv()) !== estadoAoAbrir);
  // com o painel da troca pela metade não oferece guardar: a avaliação não iria junto
  const podeGuardar = !avaliacaoPendente && linhas.length > 0 && online && !orcamentoId && !chaveEnvio;

  function salvarOrcamento() {
    if (!venda || acimaDoLimite) return;
    setErro('');
    iniciar(async () => {
      const r = await salvarOrcamentoAcao(estadoDoPdv(), validade, inicial?.id || null);
      if (r?.erro) setErro(r.erro);
    });
  }

  function guardar() {
    if (linhas.length === 0) return;
    setErro('');
    iniciar(async () => {
      const r = await guardarEsperaAcao(estadoDoPdv(), base?.total ?? 0);
      if (r?.erro) setErro(r.erro);
    });
  }

  const maqDe = (id: string) => maquininhas.find((m) => m.id === id);

  function abrirTroca(indice: number | null) {
    const vazia = trocaVazia(checklistTroca);
    const lancada = indice === null ? undefined : trocas[indice];
    const troca = lancada ? { ...vazia, ...lancada, checklist: { ...vazia.checklist, ...lancada.checklist } } : vazia;
    setErroTroca('');
    setPainelTroca({ indice, original: troca, troca });
  }

  function confirmarTroca() {
    if (!painelTroca || !trocaAberta) return;
    setErroTroca('');
    if (!modeloPorRotulo.get(trocaAberta.modeloTexto.trim().toLowerCase())) { setErroTroca('Escolha o modelo do aparelho da troca na lista do catálogo.'); return; }
    if (!trocaAberta.imei.trim()) { setErroTroca('Informe o IMEI (ou o número de série) do aparelho da troca.'); return; }
    if (!((centavos(trocaAberta.valorTexto) ?? 0) > 0)) { setErroTroca('Informe quanto a loja paga pelo aparelho da troca.'); return; }
    const falta = obrigatorioFaltando(trocaAberta.checklist, checklistTroca);
    if (falta) {
      setErroTroca(falta.chave === 'conta' ? 'Sem a conta (iCloud ou Google) desvinculada a loja não aceita o aparelho.' : `Sem "${falta.rotulo}" a loja não aceita o aparelho.`);
      return;
    }
    const { indice } = painelTroca;
    setTrocas((ts) => (indice === null ? [...ts, trocaAberta] : ts.map((t, n) => (n === indice ? trocaAberta : t))));
    setPainelTroca(null);
  }

  function alternarLucro() {
    const novo = !oculto;
    setOculto(novo);
    document.cookie = `${COOKIE_OCULTAR}=${novo ? '1' : '0'}; path=/; max-age=31536000; samesite=lax`;
  }

  // Campos que cada forma pede além do valor (maquininha, parcelas, vencimento do crediário).
  function camposDaForma(p: Pagamento, i: number, muda: (x: Partial<Pagamento>) => void) {
    const m = maqDe(p.maquininhaId);
    const v = centavos(p.valorTexto);
    const bps = p.forma === 'credito' ? m?.creditoBps[p.parcelas - 1] ?? 0 : 0;
    const valorParcela = (n: number) => (p.repassarTaxa && v && m?.creditoBps[n - 1] ? cobrarParaReceber(v, m.creditoBps[n - 1]!, n).valorParcela : Math.floor((v ?? 0) / n));
    const simulada = v && v > 0 && bps > 0 ? cobrarParaReceber(v, bps, p.parcelas) : null;
    const cobrado = p.repassarTaxa ? cobradoDe(i) : simulada?.bruto ?? 0;
    return (
      <>
        {(p.forma === 'debito' || p.forma === 'credito') && maquininhas.length > 1 ? (
          <div className="campo">
            <label htmlFor={`maq-${i}`}>Maquininha do pagamento {i + 1}</label>
            <select id={`maq-${i}`} value={p.maquininhaId} onChange={(e) => muda({ maquininhaId: e.target.value, parcelas: 1 })}>
              {maquininhas.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
            </select>
          </div>
        ) : null}
        {p.forma === 'credito' && m ? (
          <div className="campo">
            <label htmlFor={`parcelas-${i}`}>Parcelas do pagamento {i + 1}</label>
            <select id={`parcelas-${i}`} value={p.parcelas} onChange={(e) => muda({ parcelas: Number(e.target.value) })}>
              {m.creditoBps.map((_, n) => <option key={n} value={n + 1}>{n === 0 ? 'À vista' : `${n + 1}x`}{v && n > 0 ? ` de ${formatarReais(valorParcela(n + 1))}` : ''}</option>)}
            </select>
          </div>
        ) : null}
        {bps > 0 ? (
          <label className="repasse-taxa">
            <input type="checkbox" checked={p.repassarTaxa === true} aria-describedby={simulada ? `repasse-${i}` : undefined} onChange={(e) => muda({ repassarTaxa: e.target.checked })} />
            <span>Repassar a taxa para o cliente{modo === 'dividir' ? <span className="visualmente-oculto"> no pagamento {i + 1}</span> : null}</span>
            {simulada && v ? (
              <span id={`repasse-${i}`} className="discreto numero">
                {textoRepasse({ marcada: p.repassarTaxa === true, cobrado, acrescimo: cobrado - v, dividido: modo === 'dividir', ...(pode.verLucro ? { recebe: cobrado - taxaSobre(cobrado, bps) } : {}) })}
              </span>
            ) : null}
          </label>
        ) : null}
        {p.forma === 'crediario' ? (
          <>
            <div className="campo">
              <label htmlFor={`parcelas-${i}`}>Parcelas do crediário</label>
              <select id={`parcelas-${i}`} value={p.parcelas} onChange={(e) => muda({ parcelas: Number(e.target.value) })}>
                {Array.from({ length: 12 }, (_, n) => <option key={n} value={n + 1}>{n + 1}x{v ? ` de ${formatarReais(Math.floor(v / (n + 1)))}` : ''}</option>)}
              </select>
            </div>
            <div className="campo">
              <label htmlFor={`venc-${i}`}>Primeiro vencimento</label>
              <input id={`venc-${i}`} type="date" value={p.vencimento ?? ''} onChange={(e) => muda({ vencimento: e.target.value })} />
            </div>
          </>
        ) : null}
      </>
    );
  }

  // Nota embaixo dos botões: com uma forma só, a taxa é a da venda inteira.
  const efetivo = modo === 'unico' ? pagamentosEfetivos[0] : undefined;
  const maqEfetiva = efetivo ? maqDe(efetivo.maquininhaId) : undefined;
  let taxaBps: number | undefined;
  if (efetivo && maqEfetiva && (efetivo.forma === 'debito' || efetivo.forma === 'credito')) {
    try { taxaBps = taxaDaForma({ debitoBps: maqEfetiva.debitoBps, creditoBps: maqEfetiva.creditoBps }, efetivo.forma, efetivo.forma === 'credito' ? efetivo.parcelas : 1); } catch { taxaBps = undefined; }
  }
  const taxaTodaRepassada = acrescimo > 0 && comValor.every((p) => p.forma !== 'debito' && (p.forma !== 'credito' || p.repassarTaxa));
  const nota = notaDaForma({
    forma: escolhida, verTaxa: pode.verLucro, temCliente: cliente !== null,
    ...(venda && taxaBps !== undefined ? { taxa: venda.taxas, taxaBps } : {}),
    ...(efetivo ? { parcelas: efetivo.parcelas } : {}),
    ...(efetivo?.repassarTaxa ? { repassada: true } : {}),
    ...(maqEfetiva && maquininhas.length > 1 ? { maquininha: maqEfetiva.nome } : {}),
  });

  return (
    <div className="pdv">
      {orcamentoId ? null : (
        <button type="button" className="guardar-celular" aria-label="Guardar venda para depois" disabled={linhas.length === 0 || enviando || !online} onClick={guardar}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 3h12v18l-6-4-6 4z" /></svg>
        </button>
      )}
      <div className="pdv-principal">
        <div className="escanear-venda">
          <Escanear rotulo="Escanear IMEI com a câmera" classe="botao-escanear-venda" aoLer={(c) => { setBusca(c); void buscarEnter(c); }} />
        </div>
        <div className="bipar-venda">
          <span aria-hidden="true" className="icone-barras" />
          <label htmlFor="busca-pdv" className="visualmente-oculto">Buscar aparelho ou produto</label>
          <input id="busca-pdv" ref={campoBusca} value={busca} autoFocus autoComplete="off" enterKeyHint="search"
            placeholder="Bipe o IMEI ou digite o modelo"
            onChange={(e) => setBusca(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void buscarEnter(); } }} />
          <kbd className="tecla-atalho">F2</kbd>
        </div>
        {semInternet.aviso}
        {aviso ? <p className="ajuda" role="status" aria-live="polite">{aviso}</p> : <p className="visualmente-oculto" role="status" aria-live="polite" />}
        {pedirImei ? (
          <div className="aviso pedir-imei" role="group" aria-label="Informar o IMEI">
            <p className="forte">{pedirImei.descricao}: IMEI pendente</p>
            <div className="campo">
              <label htmlFor="imei-pendente">IMEI do aparelho (ou número de série)</label>
              <input id="imei-pendente" value={imeiTexto} autoFocus inputMode="text" autoComplete="off" className="numero"
                onChange={(e) => setImeiTexto(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); confirmarImei(); } }}
                placeholder="Bipe a caixa ou digite *#06# no aparelho" />
            </div>
            {erroImei ? <p className="erro" role="alert">{erroImei}</p> : null}
            <div className="linha-acao">
              <button type="button" className="botao-principal botao-pequeno" disabled={salvandoImei || !imeiTexto.trim()} onClick={confirmarImei}>{salvandoImei ? 'Salvando…' : linhas.some((l) => l.id === pedirImei.id) ? 'Salvar IMEI' : 'Salvar IMEI e adicionar'}</button>
              <button type="button" className="botao-neutro botao-pequeno" onClick={() => { setPedirImei(null); setAviso(''); }}>Cancelar</button>
            </div>
          </div>
        ) : null}
        {resultados !== null ? (
          resultados.length === 0 ? (
            <SemResultado titulo={`Nada à venda com “${busca.trim().slice(0, 40)}”`}
              dica={`Confira o nome ou bipe o IMEI ou o código de barras.${pode.cadastrarProduto ? ' Produto novo? Cadastre em outra aba, sem perder esta venda, e busque de novo aqui.' : ''}`}>
              <button type="button" className="botao-neutro botao-pequeno" onClick={() => { setBusca(''); setResultados(null); }}>Limpar busca</button>
              {pode.cadastrarProduto ? (
                <a href={`/estoque/produtos/novo${busca.trim() ? `?nome=${encodeURIComponent(busca.trim().slice(0, 120))}` : ''}`} target="_blank" rel="noopener" className="botao-principal botao-pequeno">
                  Cadastrar produto
                </a>
              ) : null}
            </SemResultado>
          ) : (
            <ul className="resultados-pdv">
              {resultados.map((r) => (
                <li key={`${r.tipo}:${r.id}`}>
                  <button type="button" className="resultado-pdv" onClick={() => adicionar(r)} aria-label={`Adicionar ${r.descricao}`}>
                    <span className="forte">{r.descricao}</span>
                    <span className="discreto">{r.detalhe}{r.tipo === 'produto' ? ` · ${r.saldo} em estoque` : ''}{r.status === 'reservado' ? ' · reservado' : ''}</span>
                    <span className="numero">{r.preco === null ? 'sem preço' : formatarReais(r.preco)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )
        ) : null}

        <section className="cartao-itens" aria-labelledby="t-itens">
          <h2 id="t-itens" className="visualmente-oculto">Itens da venda</h2>
          {linhas.length === 0 && trocas.length === 0 && custos.length === 0 ? <p className="estado-vazio itens-vazio">Nenhum item ainda. Bipe o IMEI ou o código de barras.</p> : null}
          {linhas.length > 0 || trocas.length > 0 || custos.length > 0 ? (
            <ul className="carrinho">
              {linhas.map((l) => {
                const brinde = l.tipo === 'produto' && centavos(l.precoTexto) === 0;
                const { identificacao, resto } = l.tipo === 'aparelho' ? separarDetalhe(l.detalhe) : { identificacao: null, resto: l.detalhe };
                return (
                  <li key={l.chave} className={l.tipo === 'aparelho' ? 'linha-carrinho linha-aparelho' : 'linha-carrinho'}>
                    <div className="linha-carrinho-nome">
                      <span className="nome-item">{l.descricao}{brinde ? <span className="selo-brinde">Brinde</span> : null}</span>
                      <span className="detalhe-item">
                        {identificacao ? <EtiquetaImei texto={identificacao} /> : null}
                        <span className="discreto">{brinde ? `Sai por R$ 0,00${pode.verLucro && !oculto && l.custo !== null ? ` · custo ${formatarReais(l.custo * l.quantidade)}` : ''}` : resto}</span>
                        {l.tipo === 'produto' && pode.editarPreco && (!brinde || l.preco) ? (
                          <button type="button" className="link-botao dar-brinde" aria-label={brinde ? `Voltar ao preço: ${l.descricao}` : `Dar de brinde: ${l.descricao}`}
                            onClick={() => setLinhas((ls) => ls.map((x) => (x.chave === l.chave ? { ...x, precoTexto: brinde ? reais(l.preco) : '0,00' } : x)))}>
                            {brinde ? 'Voltar ao preço' : 'Dar de brinde'}
                          </button>
                        ) : null}
                        {l.pendente ? (
                          <button type="button" className="link-botao" aria-label={`Informar IMEI de ${l.descricao}`}
                            onClick={() => { setPedirImei(l); setImeiTexto(''); setErroImei(''); }}>Informar IMEI</button>
                        ) : null}
                      </span>
                    </div>
                    <div className="linha-carrinho-valores">
                      {l.tipo === 'produto' ? (
                        <div className="campo campo-qtd-pdv">
                          <label htmlFor={`qtd-${l.chave}`}>Qtd.</label>
                          <input id={`qtd-${l.chave}`} inputMode="numeric" value={l.quantidade} aria-label={`Quantidade de ${l.descricao}`}
                            onChange={(e) => {
                              const n = Number(e.target.value.replace(/\D/g, '')) || 1;
                              setLinhas((ls) => ls.map((x) => (x.chave === l.chave ? { ...x, quantidade: Math.min(n, x.saldo ?? 99999) } : x)));
                            }} />
                        </div>
                      ) : null}
                      <div className="campo campo-preco-pdv">
                        <label htmlFor={`preco-${l.chave}`}>Preço (R$)</label>
                        <input id={`preco-${l.chave}`} inputMode="decimal" className="numero" value={l.precoTexto} readOnly={!pode.editarPreco}
                          aria-label={`Preço de ${l.descricao} (R$)`}
                          onChange={(e) => setLinhas((ls) => ls.map((x) => (x.chave === l.chave ? { ...x, precoTexto: e.target.value } : x)))} />
                      </div>
                      <button type="button" className="link-botao link-perigo" aria-label={`Remover ${l.descricao}`}
                        onClick={() => setLinhas((ls) => ls.filter((x) => x.chave !== l.chave))}>Remover</button>
                    </div>
                  </li>
                );
              })}
              {trocas.map((t, i) => (
                <li key={`troca-${i}`} className="linha-carrinho linha-troca">
                  <div className="linha-carrinho-nome">
                    <span className="nome-item">Troca: {t.modeloTexto}</span>
                    <span className="detalhe-item">
                      <EtiquetaImei texto={identificacaoDaTroca(t.imei)} />
                      <span className="resumo-troca">{contarChecklist(t.checklist, checklistTroca)} · {t.condicao}{t.bateria ? ` · bateria ${t.bateria.replace('%', '')}%` : ''}</span>
                    </span>
                  </div>
                  <div className="linha-carrinho-valores">
                    <span className="numero valor-troca">− {formatarReais(centavos(t.valorTexto) ?? 0)}</span>
                    <button type="button" id={`editar-troca-${i}`} className="link-botao editar-troca" aria-label={`Editar troca ${t.modeloTexto}`} onClick={() => abrirTroca(i)}>Editar</button>
                    <button type="button" className="link-botao link-perigo" aria-label={`Remover troca ${t.modeloTexto}`} onClick={() => setTrocas((ts) => ts.filter((_, n) => n !== i))}>Remover</button>
                  </div>
                </li>
              ))}
              {custos.map((c, i) => (
                <li key={`custo-${i}`} className="linha-carrinho linha-custo">
                  <div className="linha-carrinho-nome">
                    <span className="nome-item">{ROTULO_CUSTO_VENDA[c.tipo]}: {c.descricao}</span>
                    <span className="detalhe-item"><span className="discreto">Custo da loja · {NOTA_CONTA[c.conta]}</span></span>
                  </div>
                  <div className="linha-carrinho-valores">
                    <span className="numero valor-troca">− {oculto ? 'R$ •••••' : formatarReais(c.valor)}</span>
                    <button type="button" className="link-botao link-perigo" aria-label={`Remover custo ${c.descricao}`} onClick={() => setCustos((cs) => cs.filter((_, n) => n !== i))}>Remover</button>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}

          {custoAberto ? (
            <FormularioCusto podeLancarConta={pode.lancarContas} online={online} lancados={custos} cancelar={() => setCustoAberto(false)}
              adicionar={(c) => { setCustos((cs) => [...cs, c]); setCustoAberto(false); setErro(''); setAviso(`${c.descricao}: custo adicionado.`); return null; }} />
          ) : null}

          {descAberto ? (
            <div className="desconto-pdv">
              <div className="linha-desconto">
                <div role="radiogroup" aria-label="Tipo de desconto" className="filtros-situacao">
                  <button type="button" role="radio" aria-checked={descTipo === 'valor'} className="pilula" onClick={() => setDescTipo('valor')}>R$</button>
                  <button type="button" role="radio" aria-checked={descTipo === 'percentual'} className="pilula" onClick={() => setDescTipo('percentual')}>%</button>
                </div>
                <label htmlFor="desconto" className="visualmente-oculto">Desconto</label>
                <input id="desconto" inputMode="decimal" className="numero" value={descTexto} onChange={(e) => setDescTexto(e.target.value)} placeholder="0" autoFocus={!descTexto} />
              </div>
              <p className={acimaDoLimite ? 'erro' : 'ajuda'}>
                {acimaDoLimite ? `Passa do limite de ${formatarPercentual(descontoMaximoBps)}. Peça a quem pode liberar.` : `Limite do seu perfil: ${pode.descontoAcima ? 'sem limite' : formatarPercentual(descontoMaximoBps)}.`}
              </p>
            </div>
          ) : null}

          <div className="acoes-venda">
            <button type="button" className="botao-venda" onClick={() => abrirTroca(null)} disabled={linhas.length === 0 || !online} title={online ? undefined : 'Troca só com internet'}>Adicionar troca</button>
            <button type="button" className="botao-venda so-celular" onClick={() => document.getElementById(cliente ? 't-cliente' : 'busca-cliente')?.focus()}>Cliente</button>
            <button type="button" className="botao-venda" aria-expanded={descAberto} onClick={() => setDescAberto((a) => !a)}>Desconto</button>
            {pode.verLucro ? (
              <button type="button" className="botao-venda" aria-expanded={custoAberto} disabled={linhas.length === 0 || custos.length >= MAXIMO_CUSTOS_VENDA}
                onClick={() => setCustoAberto((a) => !a)}>Custos da venda</button>
            ) : null}
            {maquininhas.length > 0
              ? <button type="button" className="botao-venda" onClick={() => setCalcAberta(true)}>Calculadora</button>
              : <Link href="/calculadora" className="botao-venda">Calculadora</Link>}
            {orcamentoId ? null : (
              <button type="button" className="botao-venda so-computador-venda" disabled={linhas.length === 0 || enviando || !online} onClick={guardar}>Guardar para depois</button>
            )}
          </div>
        </section>

        <section className="cliente-venda" aria-labelledby="t-cliente">
          <h2 id="t-cliente" tabIndex={-1} className="rotulo-cliente">Cliente</h2>
          {cliente ? (
            <p className="cliente-escolhido">
              <span className="forte">{cliente.nome}</span>
              {cliente.whatsapp ? <span className="discreto">{cliente.whatsapp}</span> : null}
              <button type="button" className="link-botao" onClick={() => setCliente(null)}>Trocar</button>
            </p>
          ) : novoCliente ? (
            <div className="grade-campos">
              <div className="campo">
                <label htmlFor="cliente-nome">Nome do cliente</label>
                <input id="cliente-nome" value={novoCliente.nome} maxLength={160} onChange={(e) => setNovoCliente({ ...novoCliente, nome: e.target.value })} />
              </div>
              <div className="campo">
                <label htmlFor="cliente-whatsapp">WhatsApp</label>
                <input id="cliente-whatsapp" inputMode="tel" placeholder="(11) 98765-4321" value={novoCliente.whatsapp} onChange={(e) => setNovoCliente({ ...novoCliente, whatsapp: e.target.value })} />
              </div>
              <div className="campo">
                <label htmlFor="cliente-origem">Como conheceu a loja</label>
                <select id="cliente-origem" value={novoCliente.origem} onChange={(e) => setNovoCliente({ ...novoCliente, origem: e.target.value })}>
                  <option value="">Não perguntei</option>
                  {origens.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </div>
              <div className="linha-acao">
                <button type="button" className="botao-neutro botao-pequeno" onClick={() => { void cadastrarCliente(); }}>Salvar cliente</button>
                <button type="button" className="link-botao" onClick={() => setNovoCliente(null)}>Cancelar</button>
              </div>
            </div>
          ) : (
            <>
              <label htmlFor="busca-cliente" className="visualmente-oculto">Buscar cliente (opcional)</label>
              <input id="busca-cliente" className="campo-cliente" value={buscaCliente} autoComplete="off" placeholder="Nome ou WhatsApp (opcional)" onChange={(e) => setBuscaCliente(e.target.value)} />
              {clientes && clientes.length > 0 ? (
                <ul className="resultados-pdv">
                  {clientes.map((c) => (
                    <li key={c.id}><button type="button" className="resultado-pdv" onClick={() => { setCliente(c); setClientes(null); }}>
                      <span className="forte">{c.nome}</span><span className="discreto">{c.whatsapp ?? ''}</span>
                    </button></li>
                  ))}
                </ul>
              ) : null}
              <p className="ajuda cliente-ajuda">
                Sem cliente, a venda sai para &quot;Consumidor&quot;.{' '}
                <button type="button" className="link-botao"
                  onClick={() => setNovoCliente({ nome: /\d/.test(buscaCliente) ? '' : buscaCliente, whatsapp: /\d/.test(buscaCliente) ? buscaCliente : '', origem: '' })}>
                  Cadastrar cliente novo
                </button>
              </p>
            </>
          )}
        </section>
      </div>

      <aside className="pdv-resumo" aria-labelledby="t-pagamento">
        <div className="total-cobrar">
          <h2 id="t-pagamento" tabIndex={-1}>Total a cobrar</h2>
          <strong className="numero">{base === null ? '—' : formatarReais(totalACobrar)}</strong>
          {base ? <span className="discreto">{resumoDoTotal({ subtotal: base.subtotal, troca: valorTroca, desconto: base.desconto, taxaRepassada: acrescimo })}</span> : null}
        </div>

        <div role="group" aria-label="Forma de pagamento" className="formas-pdv">
          {botoes.map((f) => (
            <button key={f} type="button" aria-pressed={escolhida === f} className="forma-pdv" disabled={linhas.length === 0} onClick={() => escolherForma(f)}>
              {ROTULO_BOTAO[f]}
            </button>
          ))}
        </div>
        <p className="nota-forma">{nota}</p>
        {!online && pagamentosEfetivos.some((p) => p.forma === 'pix') ? <p className="aviso" role="status">Sem internet: confira o Pix no seu celular antes de entregar o produto.</p> : null}
        {!online && trocas.length > 0 ? <p className="erro">Sem internet não dá para fazer troca. Tire a troca ou espere a conexão voltar.</p> : null}

        {modo === 'unico' && unico ? (
          <div className="campos-forma">
            {unico.forma === 'dinheiro' ? (
              <div className="campo">
                <label htmlFor="valor-pg-0">Recebido em dinheiro (R$)</label>
                <input id="valor-pg-0" inputMode="decimal" className="numero" value={unico.valorTexto} placeholder={reais(aCobrar)} onChange={(e) => mudaUnico({ valorTexto: e.target.value })} />
              </div>
            ) : null}
            {camposDaForma(pagamentosEfetivos[0] ?? unico, 0, mudaUnico)}
          </div>
        ) : null}

        {modo === 'dividir' ? (
          <>
            <ol className="pagamentos-pdv">
              {pagamentos.map((p, i) => (
                <li key={i} className="pagamento-pdv">
                  <div className="campo">
                    <label htmlFor={`forma-${i}`}>Forma do pagamento {i + 1}</label>
                    <select id={`forma-${i}`} value={p.forma} onChange={(e) => mudaPagamento(i, { forma: e.target.value as FormaPdv, parcelas: 1, repassarTaxa: false, ...(e.target.value === 'crediario' ? { vencimento: daquiA30Dias() } : {}) })}>
                      {(['pix', 'dinheiro', 'debito', 'credito', 'crediario'] as const)
                        .filter((f) => maquininhas.length > 0 || (f !== 'debito' && f !== 'credito'))
                        .map((f) => <option key={f} value={f}>{ROTULO_PDV[f]}</option>)}
                    </select>
                  </div>
                  <div className="campo">
                    <label htmlFor={`valor-pg-${i}`}>{p.forma === 'dinheiro' ? `Recebido em dinheiro ${i + 1} (R$)` : `Valor do pagamento ${i + 1} (R$)`}</label>
                    <input id={`valor-pg-${i}`} inputMode="decimal" className="numero" value={p.valorTexto} onChange={(e) => mudaPagamento(i, { valorTexto: e.target.value })} />
                  </div>
                  {camposDaForma(p, i, (x) => mudaPagamento(i, x))}
                  <button type="button" className="link-botao link-perigo" aria-label={`Remover pagamento ${i + 1}`} onClick={() => setPagamentos((ps) => ps.filter((_, n) => n !== i))}>
                    <span className="so-computador">Remover</span><span className="so-celular" aria-hidden="true">×</span>
                  </button>
                </li>
              ))}
            </ol>
            <button id="outra-forma" type="button" className="botao-neutro botao-pequeno" onClick={adicionarPagamento}
              aria-label={pagamentos.length === 0 ? 'Adicionar forma' : 'Adicionar outra forma'}>
              <span className="so-computador">{pagamentos.length === 0 ? 'Adicionar forma' : 'Adicionar outra forma'}</span>
              <span className="so-celular">{pagamentos.length === 0 ? '+ Forma' : '+ Outra forma'}</span>
            </button>
          </>
        ) : null}

        {usaCrediario && cliente ? (
          <LimiteCrediario key={cliente.id} cliente={cliente} uso={noCrediario} credito={credito} online={online} podeDefinir={pode.definirLimite}
            aoSalvar={() => requestAnimationFrame(() => [botaoFinalizar.current, botaoBarra.current].find((b) => b?.offsetParent)?.focus())} />
        ) : null}

        {venda && ((venda.restante > 0 && escolhida !== null) || venda.troco > 0) ? (
          <dl className="linhas-resumo numero">
            {venda.restante > 0 && escolhida !== null ? <div><dt>Falta pagar</dt><dd className="texto-alerta">{formatarReais(venda.restante)}</dd></div> : null}
            {venda.troco > 0 ? <div><dt>Troco</dt><dd className="forte">{formatarReais(venda.troco)}</dd></div> : null}
          </dl>
        ) : null}

        {pode.verLucro && venda ? (
          <div className="lucro-venda">
            <span>
              {custos.length > 0 ? (
                <>
                  <span className="parte-lucro"><span>Lucro dos itens</span><span className="numero">{oculto ? 'R$ •••••' : formatarReais(venda.lucro + venda.custosDaVenda)}</span></span>
                  <span className="parte-lucro"><span>Custos da venda</span><span className="numero">− {oculto ? 'R$ •••••' : formatarReais(venda.custosDaVenda)}</span></span>
                </>
              ) : null}
              Lucro desta venda: <strong className={venda.lucro < 0 && !oculto ? 'numero texto-alerta' : 'numero'}>{oculto ? 'R$ •••••' : `${formatarReais(venda.lucro)} · ${formatarPercentual(venda.margemBps)}`}</strong>
              {!oculto && venda.taxas > 0 ? <span className="discreto taxas-venda">Taxas da maquininha: {formatarReais(venda.taxas)}{taxaTodaRepassada ? ', pagas pelo cliente' : ''}</span> : null}
            </span>
            <button type="button" aria-pressed={!oculto} onClick={alternarLucro}>{oculto ? 'Mostrar' : 'Ocultar'}</button>
          </div>
        ) : null}

        {'problema' in calc && calc.problema ? <p className={`ajuda${naBarra}`}>{calc.problema}</p> : null}
        {faltaCliente ? <p className={`erro${naBarra}`}>{semCliente}</p> : null}
        {imeiPendente ? <p className={`erro${naBarra}`}>Há aparelho com IMEI pendente: informe o IMEI para vender.</p> : null}

        <div className="campo">
          <label htmlFor="obs-venda">Observação (opcional)</label>
          <input id="obs-venda" maxLength={500} value={observacao} onChange={(e) => setObservacao(e.target.value)} />
        </div>
        {erro ? <p className="erro so-computador" role="alert">{erro}</p> : null}
        <button ref={botaoFinalizar} type="button" className="botao-principal botao-finalizar" disabled={!pronta || enviando} onClick={finalizar}>
          {enviando ? 'Finalizando…' : online ? 'Finalizar venda' : 'Finalizar sem internet'}
          {enviando ? null : <kbd className="tecla-finalizar" aria-hidden="true">F12</kbd>}
        </button>
        {orcamentoId ? null : (
          <div className="salvar-orcamento">
            <div className="campo">
              <label htmlFor="validade-orcamento">Validade do orçamento</label>
              <select id="validade-orcamento" value={validade} onChange={(e) => setValidade(Number(e.target.value))}>
                {VALIDADES_ORCAMENTO.map((d) => <option key={d} value={d}>{d} dias</option>)}
              </select>
            </div>
            <button type="button" className="botao-neutro botao-pequeno" disabled={!venda || acimaDoLimite || enviando || !online} onClick={salvarOrcamento}>
              Salvar como orçamento
            </button>
          </div>
        )}
      </aside>

      {/* Só no celular e no tablet em pé: aqui o Finalizar do fim do pagamento não aparece. */}
      <div className="barra-cobrar" role="group" aria-label="Fechar a venda">
        {erro ? <p className="erro" role="alert">{erro}</p> : barra.aviso ? <p className="erro">{barra.aviso}</p> : null}
        <div>
          <span className={barra.modo === 'falta' && !barra.aviso ? 'barra-falta' : 'discreto'}>{barra.rotulo}</span>
          <strong className="numero">{barra.valor}</strong>
        </div>
        {barra.modo === 'cobrar' ? (
          <button type="button" className="botao-principal" onClick={() => document.getElementById('t-pagamento')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>Cobrar</button>
        ) : barra.modo === 'falta' ? (
          <button type="button" className="botao-neutro" onClick={() => irParaOQueFalta(barra.onde)}>Ver o que falta</button>
        ) : (
          <button ref={botaoBarra} type="button" className="botao-principal" disabled={enviando} onClick={finalizar}>
            {enviando ? 'Finalizando…' : online ? 'Finalizar venda' : 'Finalizar sem internet'}
          </button>
        )}
      </div>

      <AvisoSair ativo={mudou && !enviando} retomada={Boolean(orcamentoId || inicial?.id || chaveEnvio)}
        guardar={podeGuardar ? async () => (await guardarEsperaAcao(estadoDoPdv(), base?.total ?? 0, true)).erro ?? null : null} />

      {painelTroca && trocaAberta ? (
        <TrocaPainel
          troca={trocaAberta} mudar={(t) => { setPainelTroca({ ...painelTroca, troca: t }); setErroTroca(''); }} valor={centavos(trocaAberta.valorTexto)} modelos={modelos}
          cadastroModelo={pode.cadastrarProduto ? { marcas, aoCadastrar: (m) => setModelosNovos((xs) => [...xs.filter((x) => x.id !== m.id), m]) } : null}
          loja={loja} cliente={cliente?.nome ?? null} cpf={cpf} mudarCpf={setCpf} erro={erroTroca}
          confirmar={confirmarTroca} cancelar={() => setPainelTroca(null)} editando={painelTroca.indice !== null} mudou={avaliacaoPendente} itens={checklistTroca} margens={margensTroca}
        />
      ) : null}

      {calcAberta ? (
        <CalculadoraPainel
          maquininhas={maquininhas} verLiquido={pode.verLucro} valorInicial={faltaParaCalculadora} descricao={descricaoVenda}
          usar={{ aplicar: usarCalculadora, podeRepassar: pode.editarPreco, ...(motivoSemUsar ? { motivo: motivoSemUsar } : {}) }}
          fechar={() => setCalcAberta(false)}
        />
      ) : null}
    </div>
  );
}
