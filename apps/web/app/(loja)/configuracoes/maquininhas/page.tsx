import type { Metadata } from 'next';
import Link from 'next/link';
import { formatarPercentualBps } from '@gestorcell/core';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { ativaMaquininhaAcao, padraoMaquininhaAcao } from '@/lib/maquininhas/acoes.ts';
import { listarMaquininhas } from '@/lib/maquininhas/dados.ts';
import { FormularioMaquininha } from './FormularioMaquininha.tsx';

export const metadata: Metadata = { title: 'Maquininhas · GestorCell' };

export default async function Maquininhas() {
  const s = await exigirPermissaoTela('config.loja');
  const lista = await comEmpresa(contexto(s), (tx) => listarMaquininhas(tx));
  return (
    <div className="pagina">
      <header className="cabecalho-pagina">
        <Link href="/configuracoes" className="voltar">‹ Configurações</Link>
        <h1>Maquininhas</h1>
        <p className="discreto">Taxas do débito e de cada parcela do crédito. A calculadora de cobrança e o PDV usam estas taxas.</p>
      </header>

      {lista.length === 0 ? <p className="estado-vazio painel">Nenhuma maquininha ainda. Cadastre a primeira abaixo; ela vira a padrão.</p> : (
        lista.map((m, n) => (
          <section key={m.id} className="painel" aria-labelledby={`t-maq-${n}`}>
            <div className="cabecalho-com-acoes">
              <h2 id={`t-maq-${n}`}>{m.nome} {m.padrao ? <span className="selo-feito">Padrão</span> : null}{m.ativa ? null : <span className="discreto"> (desativada)</span>}</h2>
              <div className="acoes-cabecalho">
                {m.ativa && !m.padrao ? (
                  <form action={padraoMaquininhaAcao}><input type="hidden" name="id" value={m.id} /><button type="submit" className="botao-neutro botao-pequeno">Usar como padrão</button></form>
                ) : null}
                <form action={ativaMaquininhaAcao}>
                  <input type="hidden" name="id" value={m.id} />
                  <input type="hidden" name="ativa" value={m.ativa ? 'nao' : 'sim'} />
                  <button type="submit" className="link-botao">{m.ativa ? 'Desativar' : 'Reativar'}</button>
                </form>
              </div>
            </div>
            <p className="discreto numero">
              Débito {formatarPercentualBps(m.debitoBps)}% · crédito à vista {formatarPercentualBps(m.creditoBps[0] ?? 0)}%
              {m.creditoBps.length > 1 ? ` · até ${m.creditoBps.length}x (${formatarPercentualBps(m.creditoBps.at(-1)!)}%)` : ''}
            </p>
            <details>
              <summary>Editar taxas e prazos</summary>
              <FormularioMaquininha prefixo={`maq-${n}`} inicial={m} />
            </details>
          </section>
        ))
      )}

      <section className="painel" aria-labelledby="t-nova-maq">
        <h2 id="t-nova-maq">Nova maquininha</h2>
        <FormularioMaquininha prefixo="nova" />
      </section>
    </div>
  );
}
