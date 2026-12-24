import { formatarPercentualBps } from '@gestorcell/core';
import { ativaMaquininhaAcao, padraoMaquininhaAcao } from '@/lib/maquininhas/acoes.ts';
import type { listarMaquininhas } from '@/lib/maquininhas/dados.ts';
import { FormularioMaquininha } from './FormularioMaquininha.tsx';

type Maquininha = Awaited<ReturnType<typeof listarMaquininhas>>[number];

/** Lista das maquininhas com edição e o cadastro de uma nova. Usada na página
 * /configuracoes/maquininhas e na aba "Maquininhas e taxas" das Configurações. */
export function PainelMaquininhas({ lista }: { lista: readonly Maquininha[] }) {
  return (
    <>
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
                  <button type="submit" className={m.ativa ? 'link-botao link-perigo' : 'link-botao'}>{m.ativa ? 'Desativar' : 'Reativar'}</button>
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
        <h2 id="t-nova-maq">{lista.length ? '+ Outra maquininha' : 'Nova maquininha'}</h2>
        <FormularioMaquininha prefixo="nova" />
      </section>
    </>
  );
}
