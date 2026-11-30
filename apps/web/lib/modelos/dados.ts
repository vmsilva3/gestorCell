// Marcas e modelo da loja, na transação do comEmpresa.
import type { Transacao } from '../db/acesso.ts';
import type { DadosModelo } from './regras.ts';

export async function listarMarcas(tx: Transacao): Promise<string[]> {
  const linhas = await tx<{ nome: string }[]>`select nome from marca order by (nome = 'Outra'), (nome <> 'Apple'), nome`;
  return linhas.map((l) => l.nome);
}

/** Cadastra (ou acha o que já existe) e devolve o id do modelo. */
export async function criarModelo(tx: Transacao, d: DadosModelo): Promise<string> {
  const [r] = await tx<{ id: string }[]>`
    select criar_modelo_loja(${tx.json({ marca: d.marca, categoria: d.categoria, nome: d.nome, capacidade_gb: d.capacidadeGb === null ? '' : String(d.capacidadeGb), cor: d.cor ?? '' })}) as id`;
  return r!.id;
}
