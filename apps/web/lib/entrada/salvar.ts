// Grava a entrada: fornecedor novo (se houver) e registrar_entrada na MESMA
// transação do comEmpresa. Erro em qualquer passo desfaz tudo.
import { ErroDominio, STATUS_EM_ESTOQUE } from '@gestorcell/core';
import { caixaAbertoId } from '../caixa/dados.ts';
import type { Transacao } from '../db/acesso.ts';
import { escaparLike } from '../estoque/filtros.ts';
import { paraCompraCliente, paraRegistrarEntrada, type EntradaPronta } from './formulario.ts';

export interface EntradaSalva {
  entradaId: string;
  numero: number;
  itens: number;
}

export interface OpcoesFormulario {
  lojaId: string;
  fornecedores: { id: string; nome: string }[];
  modelos: { id: string; nome: string; capacidadeGb: number | null; cor: string | null }[];
  marcas: string[];
}

/** Dados para montar a tela: loja, fornecedores, catálogo ativo (com os modelos da loja) e marcas. */
export async function opcoesDaEntrada(tx: Transacao): Promise<OpcoesFormulario> {
  const [loja] = await tx<{ id: string }[]>`select id from loja where ativa order by criado_em limit 1`;
  if (!loja) throw new Error('empresa sem loja ativa');
  const fornecedores = await tx<{ id: string; nome: string }[]>`
    select id, nome from pessoa where eh_fornecedor order by lower(nome) limit 500`;
  const modelos = await tx<OpcoesFormulario['modelos']>`
    select m.id, m.nome, m.capacidade_gb as "capacidadeGb", m.cor
      from modelo m join marca ma on ma.id = m.marca_id
     where m.ativo
     order by ma.nome, m.nome, m.capacidade_gb nulls first, m.cor nulls first`;
  const marcas = await tx<{ nome: string }[]>`select nome from marca order by (nome = 'Outra'), (nome <> 'Apple'), nome`;
  return { lojaId: loja.id, fornecedores: [...fornecedores], modelos: [...modelos], marcas: marcas.map((m) => m.nome) };
}

export async function salvarEntrada(tx: Transacao, e: EntradaPronta, lojaId: string, empresaId: string): Promise<EntradaSalva> {
  if (e.tipo === 'cliente') return salvarCompraCliente(tx, e, lojaId);
  let fornecedorId: string | null = null;
  if (e.fornecedor && 'id' in e.fornecedor) {
    fornecedorId = e.fornecedor.id;
  } else if (e.fornecedor) {
    // mesmo nome já cadastrado como fornecedor: reaproveita em vez de duplicar
    const [existente] = await tx<{ id: string }[]>`
      select id from pessoa where eh_fornecedor and lower(nome) = lower(${e.fornecedor.novo}) limit 1`;
    if (existente) {
      fornecedorId = existente.id;
    } else {
      const [criado] = await tx<{ id: string }[]>`
        insert into pessoa (empresa_id, nome, eh_fornecedor) values (${empresaId}, ${e.fornecedor.novo}, true) returning id`;
      fornecedorId = criado?.id ?? null;
    }
  }
  const corpo = paraRegistrarEntrada(e, lojaId, fornecedorId);
  const [r] = await tx<{ r: { entrada_id: string; numero: number; itens: number } }[]>`
    select registrar_entrada(${tx.json(corpo)}) as r`;
  if (!r) throw new Error('registrar_entrada não devolveu resultado');
  return { entradaId: r.r.entrada_id, numero: Number(r.r.numero), itens: Number(r.r.itens) };
}

/**
 * IMEIs e séries que já estão em estoque nesta empresa, apontados por linha.
 * O banco também barra (IMEI_DUPLICADO), mas sem dizer qual linha.
 */
export async function conferirDuplicados(tx: Transacao, e: EntradaPronta) {
  const ids = e.calculada.itens.flatMap((i, n) => [
    ...(i.imei1 ? [{ valor: i.imei1, linha: n + 1, campo: 'imei1' }] : []),
    ...(i.imei2 ? [{ valor: i.imei2, linha: n + 1, campo: 'imei2' }] : []),
    ...(i.serial ? [{ valor: i.serial, linha: n + 1, campo: 'serial' }] : []),
  ]);
  if (ids.length === 0) return [];
  const valores = ids.map((i) => i.valor);
  const achados = await tx<{ valor: string }[]>`
    select v.valor from unnest(${valores}::text[]) as v(valor)
     where exists (select 1 from item_serializado i
                    where i.status = any(${[...STATUS_EM_ESTOQUE]})
                      and v.valor in (i.imei1, i.imei2, i.serial))`;
  const repetidos = new Set(achados.map((a) => a.valor));
  return ids
    .filter((i) => repetidos.has(i.valor))
    .map((i) => ({ linha: i.linha, campo: i.campo, codigo: 'JA_EM_ESTOQUE', mensagem: 'Este aparelho já está no estoque.' }));
}

/**
 * Compra de aparelho usado de um cliente: o CPF fica no cadastro dele (vai no
 * termo) e registrar_compra_cliente grava a entrada e a saída do caixa.
 */
async function salvarCompraCliente(tx: Transacao, e: EntradaPronta, lojaId: string): Promise<EntradaSalva> {
  if (!e.cliente) throw new ErroDominio('SEM_CLIENTE', 'Escolha ou cadastre quem está vendendo o aparelho.');
  const caixa = await caixaAbertoId(tx);
  if (!caixa) throw new ErroDominio('CAIXA_FECHADO', 'Abra o caixa antes de comprar: o pagamento ao cliente sai dele.');
  const [outro] = await tx<{ nome: string }[]>`
    select nome from pessoa where documento = ${e.cliente.cpf} and id <> ${e.cliente.id} limit 1`;
  if (outro) throw new ErroDominio('CPF_DE_OUTRO_CLIENTE', `Este CPF já está no cadastro de ${outro.nome}. Escolha esse cliente ou confira o número.`);
  await tx`update pessoa set documento = ${e.cliente.cpf} where id = ${e.cliente.id} and eh_cliente and documento is distinct from ${e.cliente.cpf}`;
  const [r] = await tx<{ r: { entrada_id: string; numero: number; itens: number } }[]>`
    select registrar_compra_cliente(${tx.json(paraCompraCliente(e, lojaId, caixa))}) as r`;
  if (!r) throw new Error('registrar_compra_cliente não devolveu resultado');
  return { entradaId: r.r.entrada_id, numero: Number(r.r.numero), itens: Number(r.r.itens) };
}

/** Quem vende o aparelho na compra de cliente: busca por nome, WhatsApp ou CPF (com o CPF para o termo). */
export interface VendedorCliente { id: string; nome: string; whatsapp: string | null; documento: string | null }

export async function buscarVendedores(tx: Transacao, texto: string): Promise<VendedorCliente[]> {
  const t = texto.trim().slice(0, 80);
  if (t.length < 2) return [];
  const digitos = t.replace(/\D/g, '');
  const linhas = await tx<VendedorCliente[]>`
    select id, nome, whatsapp, documento from pessoa
     where eh_cliente and (nome ilike ${`%${escaparLike(t)}%`}
       or (length(${digitos}) >= 4 and (whatsapp like ${`%${digitos}%`} or documento like ${`%${digitos}%`})))
     order by lower(nome) limit 10`;
  return [...linhas];
}
