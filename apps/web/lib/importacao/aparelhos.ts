// Planilha de aparelhos → linhas da Entrada de aparelhos. Puro.
// A pessoa indica uma vez qual coluna é o quê (e qual modelo do catálogo é
// cada texto do fornecedor); o mapa fica salvo para as próximas.
import type { LinhaFormulario } from '../entrada/formulario.ts';
import { nomeAparelho } from '../formato.ts';
import {
  dinheiroDaPlanilha, mapaParaSalvar as mapaParaSalvarGenerico, normalizar, separarCabecalho as separarCabecalhoGenerico,
  sugerirColunas as sugerirColunasGenerico, type Leitura, type Mapa, type Sinonimos,
} from './colunas.ts';
import type { Tabela } from './tabela.ts';

export { dinheiroDaPlanilha, normalizar };

export const LIMITE_APARELHOS = 500;

export const CAMPOS_APARELHO = ['modelo', 'capacidade', 'cor', 'imei', 'serial', 'condicao', 'bateria', 'custo', 'preco'] as const;
export type CampoAparelho = (typeof CAMPOS_APARELHO)[number];

export const ROTULO_CAMPO: Readonly<Record<CampoAparelho, string>> = {
  modelo: 'Modelo',
  capacidade: 'Capacidade',
  cor: 'Cor',
  imei: 'IMEI',
  serial: 'Número de série',
  condicao: 'Condição',
  bateria: 'Bateria (%)',
  custo: 'Custo',
  preco: 'Preço de venda',
};

/** Coluna escolhida para cada campo (índice na tabela) ou null. */
export type MapaColunas = Mapa<CampoAparelho>;

/** O que fica salvo: campo → cabeçalho normalizado, e texto normalizado → modelo. */
export interface MapaSalvo {
  colunas: Partial<Record<CampoAparelho, string>>;
  modelos: Record<string, string>;
}

export interface ModeloCatalogo { id: string; nome: string; capacidadeGb: number | null; cor: string | null }

// Cabeçalhos comuns. A ordem decide quem fica com a coluna quando dois servem.
const SINONIMOS: Sinonimos<CampoAparelho> = [
  ['imei', ['imei', 'imei 1', 'imei1'], ['imei']],
  ['serial', ['serial', 'sn', 's n', 'numero de serie', 'n serie', 'no serie', 'serie'], ['serial', 'serie']],
  ['preco', ['preco venda', 'preco de venda', 'venda', 'valor venda', 'valor de venda'], ['venda']],
  ['custo', ['custo', 'valor', 'preco', 'preco custo', 'preco de custo', 'valor unitario', 'unitario', 'compra', 'valor compra', 'price', 'cost'], ['custo', 'compra', 'unitario']],
  ['capacidade', ['capacidade', 'armazenamento', 'memoria', 'gb', 'storage', 'capacity'], ['capacidade', 'armazenamento']],
  ['cor', ['cor', 'color', 'colour', 'cores'], []],
  ['condicao', ['condicao', 'estado', 'condition', 'tipo'], ['condicao']],
  ['bateria', ['bateria', 'saude', 'saude bateria', 'saude da bateria', 'battery', 'bat'], ['bateria', 'battery']],
  ['modelo', ['modelo', 'aparelho', 'produto', 'descricao', 'item', 'nome', 'model', 'description'], ['modelo', 'aparelho', 'descricao', 'produto']],
];

export type { Leitura };

export function separarCabecalho(t: Tabela): Leitura {
  return separarCabecalhoGenerico(t, SINONIMOS);
}

/** Sugere as colunas: primeiro o mapa salvo, depois o nome do cabeçalho, depois o conteúdo (IMEI). */
export function sugerirColunas(l: Leitura, salvo: MapaSalvo | null): MapaColunas {
  const { mapa, usadas } = sugerirColunasGenerico(l, CAMPOS_APARELHO, SINONIMOS, salvo?.colunas ?? null);
  if (mapa.imei === null) {
    for (let i = 0; i < l.cabecalhos.length; i++) {
      if (usadas.has(i)) continue;
      const valores = l.dados.map((d) => (d[i] ?? '').replace(/\D/g, '')).filter(Boolean);
      if (valores.length > 0 && valores.filter((v) => v.length === 15).length >= valores.length * 0.8) {
        mapa.imei = i; break;
      }
    }
  }
  return mapa;
}

/** O que guardar do mapa atual (cabeçalhos normalizados). */
export function mapaParaSalvar(l: Leitura, mapa: MapaColunas): MapaSalvo['colunas'] {
  return mapaParaSalvarGenerico(l, CAMPOS_APARELHO, mapa);
}

// ---------------------------------------------------------------- modelos

/** Capacidade em GB lida de um texto ("128", "128GB", "1 TB"). */
function capacidadeNoTexto(n: string): number | null {
  const m = /\b(\d{1,4}) (gb|tb)\b/.exec(n);
  if (m) return Number(m[1]) * (m[2] === 'tb' ? 1024 : 1);
  return null;
}

export interface CatalogoPreparado {
  porRotulo: Map<string, string>;
  itens: { id: string; nome: string; capacidadeGb: number | null; cor: string | null }[];
}

export function prepararCatalogo(modelos: ModeloCatalogo[]): CatalogoPreparado {
  const porRotulo = new Map<string, string>();
  for (const m of modelos) porRotulo.set(normalizar(nomeAparelho({ nome: m.nome, capacidade_gb: m.capacidadeGb, cor: m.cor })), m.id);
  return {
    porRotulo,
    itens: modelos.map((m) => ({ id: m.id, nome: normalizar(m.nome), capacidadeGb: m.capacidadeGb, cor: m.cor ? normalizar(m.cor) : null })),
  };
}

/**
 * Texto da planilha → modelo do catálogo, só quando não há dúvida: nome do
 * modelo (o mais longo que couber: "iphone 13 pro" antes de "iphone 13"),
 * capacidade e cor. Na dúvida devolve null e a pessoa escolhe.
 */
export function casarModelo(chave: string, c: CatalogoPreparado): string | null {
  const exato = c.porRotulo.get(chave);
  if (exato) return exato;
  const texto = ` ${chave.replace(/^apple /, '')} `;
  const comNome = c.itens.filter((m) => texto.includes(` ${m.nome} `));
  if (comNome.length === 0) return null;
  const maior = Math.max(...comNome.map((m) => m.nome.length));
  let candidatos = comNome.filter((m) => m.nome.length === maior);
  const cap = capacidadeNoTexto(chave) ?? (() => {
    // capacidade solta ("iphone 13 128 estelar"): número que é capacidade de algum candidato
    const nums = (texto.replace(` ${candidatos[0]!.nome} `, ' ').match(/\b\d{2,4}\b/g) ?? []).map(Number);
    return nums.find((n) => candidatos.some((m) => m.capacidadeGb === n || m.capacidadeGb === n * 1024)) ?? null;
  })();
  if (candidatos.some((m) => m.capacidadeGb !== null)) {
    candidatos = cap === null ? candidatos : candidatos.filter((m) => m.capacidadeGb === cap || (cap < 10 && m.capacidadeGb === cap * 1024));
  }
  if (candidatos.some((m) => m.cor !== null)) {
    candidatos = candidatos.filter((m) => m.cor !== null && texto.includes(` ${m.cor} `));
  }
  return candidatos.length === 1 ? candidatos[0]!.id : null;
}

// ---------------------------------------------------------------- linhas

function condicaoDe(t: string): string {
  const n = normalizar(t);
  if (!n) return 'seminovo';
  if (/\b(lacrado|novo|new|sealed|nib)\b/.test(n)) return 'lacrado';
  if (/\b(semi|seminovo|vitrine|swap|cpo|recondicionado|like new)\b/.test(n)) return 'seminovo';
  if (/\b(usado|used)\b/.test(n)) return 'usado';
  return 'seminovo';
}

function bateriaDe(t: string): string {
  const s = t.replace('%', '').replace(',', '.').trim();
  if (!s) return '';
  const n = Number(s);
  if (!Number.isFinite(n)) return t;
  return String(Math.round(n > 0 && n <= 1 && s.includes('.') ? n * 100 : n));
}

export interface LinhaImportada {
  /** Linha na planilha (1 = primeira linha do arquivo). */
  origem: number;
  /** Texto do modelo como veio (modelo + capacidade + cor). */
  textoModelo: string;
  chaveModelo: string;
  linha: LinhaFormulario;
}

export interface ResultadoImportacao {
  linhas: LinhaImportada[];
  /** Textos de modelo sem correspondência no catálogo, com quantas linhas cada. */
  semModelo: { chave: string; texto: string; linhas: number }[];
  /** Linhas puladas: sem IMEI, sem número de série e sem modelo do catálogo (total, subtítulo). */
  semIdentificacao: number[];
  /** Linhas sem IMEI nem série, mas com modelo do catálogo: entram com IMEI pendente. */
  pendentes: number[];
  /** IMEIs repetidos dentro da própria planilha (fica só a primeira). */
  repetidas: number[];
  /** Passou do limite de uma entrada. */
  cortadas: number;
}

/** Monta as linhas da entrada com o mapa de colunas e os modelos escolhidos. */
export function montarLinhas(
  l: Leitura, mapa: MapaColunas, catalogo: CatalogoPreparado, modelosEscolhidos: Record<string, string>,
): ResultadoImportacao {
  const cel = (d: string[], campo: CampoAparelho) => (mapa[campo] === null ? '' : (d[mapa[campo]!] ?? '').trim());
  const linhas: LinhaImportada[] = [];
  const semModelo = new Map<string, { texto: string; linhas: number }>();
  const semIdentificacao: number[] = [];
  const pendentes: number[] = [];
  const repetidas: number[] = [];
  const vistos = new Set<string>();
  let cortadas = 0;
  l.dados.forEach((d, n) => {
    const origem = l.linhaCabecalho + 2 + n;
    const imeiBruto = cel(d, 'imei');
    const soDigitos = imeiBruto.replace(/[\s.-]/g, '');
    const imei = /^\d{15}$/.test(soDigitos) ? soDigitos : imeiBruto;
    const serial = cel(d, 'serial').replace(/\s/g, '').toUpperCase();
    const partes = [cel(d, 'modelo'), cel(d, 'capacidade'), cel(d, 'cor')];
    // capacidade só com número ("128") vira "128 GB" para casar com o catálogo
    if (/^\d{2,4}$/.test(partes[1]!)) partes[1] = `${partes[1]} GB`;
    const textoModelo = partes.filter(Boolean).join(' ');
    const chaveModelo = normalizar(textoModelo);
    const modeloId = chaveModelo ? (modelosEscolhidos[chaveModelo] ?? casarModelo(chaveModelo, catalogo) ?? '') : '';
    if (!imei && !serial) {
      // Sem IMEI e sem série: com modelo do catálogo, entra com IMEI pendente
      // (informado na venda); sem modelo, é linha de total ou subtítulo.
      if (!modeloId) {
        if (cel(d, 'modelo') || cel(d, 'custo')) semIdentificacao.push(origem);
        return;
      }
      if (linhas.length >= LIMITE_APARELHOS) { cortadas++; return; }
      pendentes.push(origem);
    } else {
      const id = imei || serial;
      if (vistos.has(id)) { repetidas.push(origem); return; }
      vistos.add(id);
      if (linhas.length >= LIMITE_APARELHOS) { cortadas++; return; }
    }
    if (!modeloId && chaveModelo) {
      const s = semModelo.get(chaveModelo) ?? { texto: textoModelo, linhas: 0 };
      s.linhas++;
      semModelo.set(chaveModelo, s);
    }
    linhas.push({
      origem, textoModelo, chaveModelo,
      linha: {
        modeloId,
        imei,
        serial: imei ? '' : serial,
        condicao: condicaoDe(cel(d, 'condicao')),
        bateria: bateriaDe(cel(d, 'bateria')),
        custo: dinheiroDaPlanilha(cel(d, 'custo')),
        preco: dinheiroDaPlanilha(cel(d, 'preco')),
      },
    });
  });
  return {
    linhas,
    semModelo: [...semModelo].map(([chave, s]) => ({ chave, ...s })).sort((a, b) => b.linhas - a.linhas),
    semIdentificacao, pendentes, repetidas, cortadas,
  };
}

/** Campo para onde vai uma coluna da planilha (a tela mostra coluna → campo). */
export function campoDaColuna(mapa: MapaColunas, coluna: number): CampoAparelho | null {
  return CAMPOS_APARELHO.find((c) => mapa[c] === coluna) ?? null;
}

/** Manda a coluna para um campo (ou para nenhum). O campo sai da coluna onde estava: cada campo vem de uma coluna só. */
export function mandarColunaPara(mapa: MapaColunas, coluna: number, campo: CampoAparelho | null): MapaColunas {
  const novo = { ...mapa };
  for (const c of CAMPOS_APARELHO) if (novo[c] === coluna) novo[c] = null;
  if (campo) novo[campo] = coluna;
  return novo;
}
