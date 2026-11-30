// Mapa da importação por planilha, na transação do comEmpresa.
import type { Transacao } from '../db/acesso.ts';
import { ErroDominio } from '@gestorcell/core';
import { criarProduto, movimentar, type Quem } from '../produtos/dados.ts';
import { CAMPOS_APARELHO, type MapaSalvo } from './aparelhos.ts';
import { CAMPOS_PRODUTO, LIMITE_PRODUTOS, type LinhaProdutoPlanilha, type ProdutoPronto } from './produtos.ts';
import { chaveCliente, type ParcelaPronta } from './crediario.ts';

export type TipoImportacao = 'entrada_aparelhos' | 'produtos';

/** Quantos textos de modelo guardar (os mais recentes ficam). */
export const LIMITE_MODELOS_SALVOS = 1000;

export async function lerMapa(tx: Transacao, tipo: TipoImportacao): Promise<MapaSalvo | null> {
  const [m] = await tx<{ colunas: MapaSalvo['colunas']; modelos: MapaSalvo['modelos'] }[]>`
    select colunas, modelos from importacao_mapa where tipo = ${tipo}`;
  return m ? { colunas: m.colunas, modelos: m.modelos } : null;
}

/** Só aceita campos conhecidos, textos curtos e modelos que existem no catálogo. */
export async function limparMapa(tx: Transacao, bruto: unknown, campos: readonly string[] = CAMPOS_APARELHO): Promise<MapaSalvo> {
  const b = (typeof bruto === 'object' && bruto !== null ? bruto : {}) as { colunas?: unknown; modelos?: unknown };
  const colunas: Record<string, string> = {};
  if (typeof b.colunas === 'object' && b.colunas !== null) {
    for (const campo of campos) {
      const v = (b.colunas as Record<string, unknown>)[campo];
      if (typeof v === 'string' && v.length >= 1 && v.length <= 80) colunas[campo] = v;
    }
  }
  const pares: [string, string][] = [];
  if (typeof b.modelos === 'object' && b.modelos !== null) {
    for (const [k, v] of Object.entries(b.modelos as Record<string, unknown>)) {
      if (k.length >= 1 && k.length <= 100 && typeof v === 'string' && /^[a-z0-9-]{1,80}$/.test(v)) pares.push([k, v]);
    }
  }
  const ids = [...new Set(pares.map(([, v]) => v))];
  const existentes = ids.length === 0 ? new Set<string>()
    : new Set((await tx<{ id: string }[]>`select id from modelo where id = any(${ids}::text[])`).map((r) => r.id));
  const modelos = Object.fromEntries(pares.filter(([, v]) => existentes.has(v)));
  return { colunas: colunas as MapaSalvo['colunas'], modelos };
}

/**
 * Junta com o que já estava salvo e grava. Passando do limite, os textos
 * desta importação ficam e os antigos completam até o limite (o jsonb não
 * guarda a ordem das chaves, então não dá para saber qual antigo é o mais velho).
 */
export async function salvarMapa(tx: Transacao, tipo: TipoImportacao, novo: { colunas: Record<string, string>; modelos: Record<string, string> }, empresaId: string): Promise<void> {
  const antes = await lerMapa(tx, tipo);
  const novos = Object.entries(novo.modelos).slice(0, LIMITE_MODELOS_SALVOS);
  const chaves = new Set(novos.map(([k]) => k));
  const antigos = Object.entries(antes?.modelos ?? {}).filter(([k]) => !chaves.has(k)).slice(0, LIMITE_MODELOS_SALVOS - novos.length);
  const modelos = Object.fromEntries([...novos, ...antigos]);
  await tx`
    insert into importacao_mapa (empresa_id, tipo, colunas, modelos)
    values (${empresaId}, ${tipo}, ${tx.json(novo.colunas)}, ${tx.json(modelos)})
    on conflict (empresa_id, tipo) do update
       set colunas = excluded.colunas, modelos = excluded.modelos, atualizado_em = now()`;
}

// ---------------------------------------------------------------- acessórios

/** Linhas vindas do navegador: tudo vira texto curto; o resto se confere em conferirProdutos. */
export function limparLinhasProdutos(bruto: unknown): LinhaProdutoPlanilha[] {
  if (!Array.isArray(bruto)) return [];
  const texto = (v: unknown) => (typeof v === 'string' ? v.slice(0, 200) : typeof v === 'number' ? String(v) : '');
  return bruto.slice(0, LIMITE_PRODUTOS).map((x: unknown, i) => {
    const o = (typeof x === 'object' && x !== null ? x : {}) as Record<string, unknown>;
    const origem = Number.isSafeInteger(o.origem) && (o.origem as number) > 0 ? (o.origem as number) : i + 2;
    return {
      origem, nome: texto(o.nome), codigoBarras: texto(o.codigoBarras), categoria: texto(o.categoria),
      quantidade: texto(o.quantidade), custo: texto(o.custo), preco: texto(o.preco), estoqueMinimo: texto(o.estoqueMinimo),
    };
  });
}

export interface ResumoImportacaoProdutos {
  criados: number;
  /** Já existiam (mesmo código ou, sem código, mesmo nome) e receberam entrada. */
  comEntrada: number;
  /** Já existiam e a linha não trazia quantidade: nada mudou. */
  semMudanca: number;
}

/**
 * Grava tudo na MESMA transação: produto novo (com a primeira entrada, se a
 * linha tiver quantidade) ou entrada no que já existe. Os dados do produto
 * que já existe (nome, preço, mínimo) não mudam pela planilha.
 */
export async function importarProdutos(tx: Transacao, prontos: ProdutoPronto[], q: Quem): Promise<ResumoImportacaoProdutos> {
  const codigos = prontos.map((p) => p.dados.codigoBarras).filter((c): c is string => c !== null);
  const nomes = prontos.filter((p) => p.dados.codigoBarras === null).map((p) => p.dados.nome.toLowerCase());
  const existentes = await tx<{ id: string; codigo: string | null; nome: string }[]>`
    select id, codigo_barras as codigo, lower(nome) as nome from produto
     where codigo_barras = any(${codigos}::text[]) or lower(nome) = any(${nomes}::text[])`;
  const porCodigo = new Map(existentes.filter((e) => e.codigo).map((e) => [e.codigo!, e.id]));
  const porNome = new Map(existentes.map((e) => [e.nome, e.id]));
  const r: ResumoImportacaoProdutos = { criados: 0, comEntrada: 0, semMudanca: 0 };
  for (const p of prontos) {
    try {
      const id = p.dados.codigoBarras ? porCodigo.get(p.dados.codigoBarras) : porNome.get(p.dados.nome.toLowerCase());
      if (!id) {
        await criarProduto(tx, p.dados, p.entrada, q);
        r.criados++;
      } else if (p.entrada) {
        await movimentar(tx, id, { tipo: 'entrada', quantidade: p.entrada.quantidade, custoUnitario: p.entrada.custo, motivo: 'Importação de planilha' }, q);
        r.comEntrada++;
      } else {
        r.semMudanca++;
      }
    } catch (e) {
      if (e instanceof ErroDominio) throw new ErroDominio(e.codigo, `Linha ${p.origem}: ${e.message}`);
      throw e;
    }
  }
  await tx`insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
           values (${q.empresaId}, ${q.usuarioId}, 'importar', 'produto', null, ${tx.json({ ...r })})`;
  return r;
}

export { CAMPOS_PRODUTO };

// ---------------------------------------------------------------- clientes

export interface ResumoImportacaoClientes { criados: number; jaExistiam: number }

/** Grava os clientes novos; quem já existe (mesmo WhatsApp ou CPF/CNPJ) fica como está. */
export async function importarClientes(tx: Transacao, prontos: import('./clientes.ts').ClientePronto[], q: Quem): Promise<ResumoImportacaoClientes> {
  const r: ResumoImportacaoClientes = { criados: 0, jaExistiam: 0 };
  for (const { dados: d } of prontos) {
    const [existe] = await tx`
      select 1 from pessoa where (${d.whatsapp}::text is not null and eh_cliente and whatsapp = ${d.whatsapp})
                              or (${d.documento}::text is not null and documento = ${d.documento}) limit 1`;
    if (existe) { r.jaExistiam++; continue; }
    await tx`insert into pessoa (empresa_id, nome, tipo_pessoa, documento, whatsapp, email, aniversario, endereco, origem, observacao, eh_cliente)
             values (${q.empresaId}, ${d.nome}, ${d.tipoPessoa}, ${d.documento}, ${d.whatsapp}, ${d.email}, ${d.aniversario}::date, ${d.endereco}, ${d.origem}, ${d.observacao}, true)`;
    r.criados++;
  }
  await tx`insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
           values (${q.empresaId}, ${q.usuarioId}, 'importar', 'pessoa', null, ${tx.json({ ...r })})`;
  return r;
}

export interface ResumoImportacaoCrediario { parcelas: number; total: number; jaImportadas: number; clientesNovos: number; clientesExistentes: number }

/**
 * Crediário em aberto da planilha: acha o cliente (WhatsApp, CPF ou, se só
 * houver um com o mesmo nome, pelo nome) ou cadastra, e grava cada parcela
 * como a receber de crediário com origem "migracao". Parcela que já foi
 * importada (mesmo cliente, vencimento, valor e descrição) não entra de novo.
 */
export async function importarCrediario(tx: Transacao, prontos: ParcelaPronta[], q: Quem): Promise<ResumoImportacaoCrediario> {
  const r: ResumoImportacaoCrediario = { parcelas: 0, total: 0, jaImportadas: 0, clientesNovos: 0, clientesExistentes: 0 };
  const clientes = new Map<string, string>();
  for (const p of prontos) {
    const chave = chaveCliente(p.cliente);
    let id = clientes.get(chave);
    if (!id) {
      const c = p.cliente;
      const achados = c.whatsapp
        ? await tx<{ id: string }[]>`select id from pessoa where eh_cliente and whatsapp = ${c.whatsapp} order by criado_em limit 2`
        : c.documento
          ? await tx<{ id: string }[]>`select id from pessoa where documento = ${c.documento} order by criado_em limit 2`
          : await tx<{ id: string }[]>`select id from pessoa where eh_cliente and lower(nome) = lower(${c.nome}) limit 2`;
      const unico = c.whatsapp || c.documento ? achados[0] : achados.length === 1 ? achados[0] : undefined;
      if (unico) {
        id = unico.id;
        await tx`update pessoa set eh_cliente = true where id = ${id} and not eh_cliente`;
        r.clientesExistentes++;
      } else {
        const [novo] = await tx<{ id: string }[]>`
          insert into pessoa (empresa_id, nome, tipo_pessoa, documento, whatsapp, eh_cliente)
          values (${q.empresaId}, ${c.nome}, ${c.tipoPessoa}, ${c.documento}, ${c.whatsapp}, true) returning id`;
        id = novo!.id;
        r.clientesNovos++;
      }
      clientes.set(chave, id);
    }
    const [repetida] = await tx`
      select 1 from lancamento
       where pessoa_id = ${id} and crediario and origem = 'migracao' and cancelado_em is null
         and vencimento = ${p.vencimento}::date and valor = ${p.valor} and descricao = ${p.descricao}
         and coalesce(parcela, 0) = ${p.parcela ?? 0} limit 1`;
    if (repetida) { r.jaImportadas++; continue; }
    await tx`insert into lancamento (empresa_id, tipo, descricao, pessoa_id, valor, vencimento, origem, crediario, parcela, parcelas, observacao)
             values (${q.empresaId}, 'receber', ${p.descricao}, ${id}, ${p.valor}, ${p.vencimento}::date, 'migracao', true,
                     ${p.parcela}, ${p.parcelas}, 'Importado do sistema anterior')`;
    r.parcelas++;
    r.total += p.valor;
  }
  await tx`insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
           values (${q.empresaId}, ${q.usuarioId}, 'importar_crediario', 'lancamento', null, ${tx.json({ ...r })})`;
  return r;
}
