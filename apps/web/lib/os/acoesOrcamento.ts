'use server';

import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { ErroDominio, formatarReais, lerItemOrcamento, lerServico } from '@gestorcell/core';
import { contexto, exigirPermissao } from '@/lib/auth/sessao.ts';
import { origemDoApp } from '@/lib/cadastro/regras.ts';
import { comEmpresa, ErroBancoInesperado } from '@/lib/db/index.ts';
import { linkWhatsapp } from '@/lib/recibo/regras.ts';
import { tokenDaOs } from './dados.ts';
import { buscarPecas, criarServico, decidirOrcamento, editarServico, enviarOrcamento, incluirItem, removerItem, type PecaParaOrcamento } from './orcamento.ts';

export interface EstadoOrcamento { ok?: string; erro?: string; link?: string; whatsapp?: string | null }

function mensagem(e: unknown): string {
  if (e instanceof ErroDominio) return e.message;
  if (e instanceof ErroBancoInesperado) { console.error(e.cause); return e.message; }
  throw e;
}

function revalidar(id?: string) {
  revalidatePath('/assistencia');
  if (id) revalidatePath(`/assistencia/${id}`);
}

const txt = (f: FormData, k: string) => String(f.get(k) ?? '');

// Cadastro de serviços: preço da loja, então fica com quem configura a loja.
export async function criarServicoAcao(_a: EstadoOrcamento, f: FormData): Promise<EstadoOrcamento> {
  const s = await exigirPermissao('config.loja');
  try {
    const d = lerServico({ nome: txt(f, 'nome'), preco: txt(f, 'preco') });
    await comEmpresa(contexto(s), (tx) => criarServico(tx, d, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
    revalidatePath('/assistencia/servicos');
    return { ok: `Serviço "${d.nome}" cadastrado.` };
  } catch (e) {
    return { erro: mensagem(e) };
  }
}

export async function editarServicoAcao(_a: EstadoOrcamento, f: FormData): Promise<EstadoOrcamento> {
  const s = await exigirPermissao('config.loja');
  try {
    const d = lerServico({ nome: txt(f, 'nome'), preco: txt(f, 'preco') });
    await comEmpresa(contexto(s), (tx) => editarServico(tx, txt(f, 'id'), { ...d, ativo: txt(f, 'ativo') !== 'nao' }));
    revalidatePath('/assistencia/servicos');
    return { ok: 'Serviço salvo.' };
  } catch (e) {
    return { erro: mensagem(e) };
  }
}

export async function buscarPecasAcao(texto: string): Promise<PecaParaOrcamento[]> {
  const s = await exigirPermissao('os.criar');
  return comEmpresa(contexto(s), (tx) => buscarPecas(tx, String(texto ?? '')));
}

export async function incluirItemAcao(_a: EstadoOrcamento, f: FormData): Promise<EstadoOrcamento> {
  const s = await exigirPermissao('os.criar');
  const id = txt(f, 'osId');
  try {
    const tipo = txt(f, 'tipo');
    const item = lerItemOrcamento({ tipo, quantidade: txt(f, 'quantidade'), preco: txt(f, 'preco') });
    const servico = txt(f, 'servicoId');
    await comEmpresa(contexto(s), (tx) => incluirItem(tx, id, item.tipo === 'peca'
      ? { tipo: 'peca', produtoId: txt(f, 'produtoId'), item }
      : { tipo: 'servico', servicoId: servico && servico !== 'avulso' ? servico : null, descricao: txt(f, 'descricao'), item },
    { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  } catch (e) {
    return { erro: mensagem(e) };
  }
  revalidar(id);
  return { ok: 'Item incluído.' };
}

export async function removerItemAcao(_a: EstadoOrcamento, f: FormData): Promise<EstadoOrcamento> {
  const s = await exigirPermissao('os.criar');
  const id = txt(f, 'osId');
  try {
    await comEmpresa(contexto(s), (tx) => removerItem(tx, id, txt(f, 'itemId')));
  } catch (e) {
    return { erro: mensagem(e) };
  }
  revalidar(id);
  return { ok: 'Item removido.' };
}

/** Envia para o cliente aprovar: link de acompanhamento e mensagem pronta do WhatsApp. */
export async function enviarOrcamentoAcao(_a: EstadoOrcamento, f: FormData): Promise<EstadoOrcamento> {
  const s = await exigirPermissao('os.criar');
  const id = txt(f, 'osId');
  try {
    const h = await headers();
    const origem = origemDoApp(process.env, h.get('x-forwarded-host') ?? h.get('host'), h.get('x-forwarded-proto'));
    const r = await comEmpresa(contexto(s), async (tx) => {
      const reenviar = txt(f, 'reenviar') === 'sim';
      const total = reenviar ? null : await enviarOrcamento(tx, id);
      const [o] = await tx<{ numero: number; cliente: string; whatsapp: string | null; loja: string; total: number | null }[]>`
        select o.numero::int as numero, c.nome as cliente, c.whatsapp, e.nome as loja, o.orcamento_total::int as total
          from os o join pessoa c on c.empresa_id = o.empresa_id and c.id = o.cliente_id join empresa e on e.id = o.empresa_id
         where o.id = ${id}`;
      if (!o) throw new ErroDominio('OS_NAO_ENCONTRADA', 'OS não encontrada.');
      return { ...o, total: total ?? o.total ?? 0, token: await tokenDaOs(tx, id) };
    });
    const link = `${origem}/acompanhar/${r.token}`;
    const primeiro = r.cliente.trim().split(/\s+/)[0];
    const texto = `Olá, ${primeiro}! O orçamento do seu aparelho na ${r.loja} (OS ${String(r.numero).padStart(6, '0')}) ficou em ${formatarReais(r.total)}. Veja os detalhes e aprove por aqui:\n${link}`;
    revalidar(id);
    return { ok: 'Orçamento enviado. Mande o link ao cliente.', link, whatsapp: linkWhatsapp(r.whatsapp, texto) };
  } catch (e) {
    return { erro: mensagem(e) };
  }
}

export async function decidirOrcamentoAcao(_a: EstadoOrcamento, f: FormData): Promise<EstadoOrcamento> {
  const s = await exigirPermissao('os.criar');
  const id = txt(f, 'osId');
  const decisao = txt(f, 'decisao');
  if (decisao !== 'aprovado' && decisao !== 'recusado') return { erro: 'Escolha aprovado ou recusado.' };
  try {
    await comEmpresa(contexto(s), (tx) => decidirOrcamento(tx, id, decisao));
  } catch (e) {
    return { erro: mensagem(e) };
  }
  revalidar(id);
  return { ok: decisao === 'aprovado' ? 'Aprovação registrada. A OS foi para Em reparo.' : 'Recusa registrada. A OS voltou para Orçamento.' };
}
