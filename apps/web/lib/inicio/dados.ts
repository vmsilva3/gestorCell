import 'server-only';
import { comEmpresa, type ContextoBanco } from '@/lib/db/index.ts';
import type { SituacaoLoja } from './passos.ts';

export interface DadosInicio extends SituacaoLoja {
  modelosNoCatalogo: number;
  perfis: number;
  /** Aparelhos e acessórios de exemplo que ainda estão na loja. */
  exemplos: number;
}

export function lerDadosInicio(ctx: ContextoBanco): Promise<DadosInicio> {
  return comEmpresa(ctx, async (tx) => {
    const [d] = await tx<DadosInicio[]>`
      select
        (select cnpj is not null from empresa) as "temCnpj",
        (select count(*)::int from item_serializado where not exemplo) as aparelhos,
        (select count(*)::int from usuario where ativo) as "usuariosAtivos",
        (select count(*)::int from maquininha where ativa) as maquininhas,
        (select count(*)::int from pessoa where eh_cliente and not exemplo) as clientes,
        (select count(*)::int from venda) as vendas,
        (select count(*)::int from modelo where ativo) as "modelosNoCatalogo",
        (select count(*)::int from perfil) as perfis,
        (select count(*)::int from item_serializado where exemplo) + (select count(*)::int from produto where exemplo) as exemplos`;
    if (!d) throw new Error('dados do Início não vieram');
    return { ...d, temCnpj: Boolean(d.temCnpj) };
  });
}
