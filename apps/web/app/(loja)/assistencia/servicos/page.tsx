import type { Metadata } from 'next';
import Link from 'next/link';
import { formatarReais, pode } from '@gestorcell/core';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { listarServicos } from '@/lib/os/orcamento.ts';
import { EditarServico, NovoServico } from './Servicos.tsx';

export const metadata: Metadata = { title: 'Serviços e preços · GestorCell' };

export default async function Servicos() {
  const s = await exigirPermissaoTela('os.ver');
  const podeEditar = pode(s.permissoes, 'config.loja');
  const servicos = await comEmpresa(contexto(s), (tx) => listarServicos(tx, false));
  return (
    <div className="pagina">
      <header className="cabecalho-pagina">
        <Link href="/assistencia" className="voltar">‹ Assistência</Link>
        <h1>Serviços e preços</h1>
        <p className="discreto">Os serviços mais comuns da assistência, com o preço de tabela. No orçamento o preço pode ser ajustado.</p>
      </header>
      {podeEditar ? (
        <section className="painel" aria-labelledby="t-novo-servico">
          <h2 id="t-novo-servico">Novo serviço</h2>
          <NovoServico />
        </section>
      ) : null}
      <section className="painel" aria-labelledby="t-servicos">
        <h2 id="t-servicos">Serviços cadastrados</h2>
        {servicos.length === 0 ? <p className="estado-vazio">Nenhum serviço ainda.</p> : (
          <ul className="itens-lista lista-servicos">
            {servicos.map((sv) => (
              <li key={sv.id} className={sv.ativo ? 'item-servico' : 'item-servico inativo'}>
                {podeEditar ? <EditarServico servico={sv} /> : (
                  <span className="linha-acao"><span className="forte">{sv.nome}</span><span className="numero">{sv.preco === null ? 'Sem preço' : formatarReais(sv.preco)}</span></span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
