import type { Metadata } from 'next';
import Link from 'next/link';
import { formatarCnpj, pode, PERMISSOES, type Permissao } from '@gestorcell/core';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { lerConfiguracoes } from '@/lib/configuracoes/dados.ts';
import { NUMERACOES } from '@/lib/configuracoes/regras.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { FormularioDadosLoja, FormularioNumeracao } from './Formularios.tsx';

export const metadata: Metadata = { title: 'Configurações · GestorCell' };

export default async function Configuracoes() {
  const s = await exigirPermissaoTela('config.loja');
  const c = await comEmpresa(contexto(s), (tx) => lerConfiguracoes(tx));
  const verPerfis = pode(s.permissoes, 'config.usuarios');
  const todas = Object.keys(PERMISSOES) as Permissao[];

  return (
    <div className="pagina">
      <header className="cabecalho-pagina">
        <h1>Configurações</h1>
        <p className="discreto">Dados da loja, numeração e perfis de acesso.</p>
      </header>

      <section className="painel" aria-labelledby="t-dados">
        <h2 id="t-dados">Dados da loja</h2>
        <p className="discreto">Aparecem no recibo e nos termos.</p>
        <FormularioDadosLoja nome={c.empresa.nome} cnpj={c.empresa.cnpj ? formatarCnpj(c.empresa.cnpj) : ''} />
      </section>

      <section className="painel" aria-labelledby="t-numeracao">
        <h2 id="t-numeracao">Numeração</h2>
        <p className="discreto">Veio de outro sistema? Continue a sequência de onde parou.</p>
        <div className="grade-numeracao">
          {NUMERACOES.map((n) => (
            <FormularioNumeracao key={n.chave} chave={n.chave} rotulo={n.rotulo} prefixo={n.prefixo} proximo={c.numeracao[n.chave]} />
          ))}
        </div>
      </section>

      {verPerfis ? (
        <section className="painel" aria-labelledby="t-perfis">
          <h2 id="t-perfis">Perfis de acesso</h2>
          <p className="discreto">O que cada perfil pode fazer. O servidor confere a permissão em toda ação.</p>
          <div className="tabela-rolavel">
            <table className="tabela tabela-perfis">
              <thead>
                <tr>
                  <th scope="col">Permissão</th>
                  {c.perfis.map((p) => <th key={p.id} scope="col" className="centro-tabela">{p.nome}<br /><span className="discreto numero">{p.usuarios} {p.usuarios === 1 ? 'pessoa' : 'pessoas'}</span></th>)}
                </tr>
              </thead>
              <tbody>
                {todas.map((k) => (
                  <tr key={k}>
                    <th scope="row" className="rotulo-permissao">{PERMISSOES[k]}</th>
                    {c.perfis.map((p) => (
                      <td key={p.id} className="centro-tabela" data-rotulo={p.nome}>
                        {pode(p.permissoes, k) ? <span className="sim">Sim</span> : <span className="discreto">Não</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p><Link href="/configuracoes/equipe" className="botao-neutro botao-pequeno">Gerenciar equipe</Link></p>
        </section>
      ) : null}
    </div>
  );
}
