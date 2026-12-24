'use client';

import { useActionState } from 'react';
import { Confirmar } from '@/components/Confirmar.tsx';
import { Formulario } from '@/components/Formulario.tsx';
import { baixarContaAcao, cancelarContaAcao, type EstadoConta } from '@/lib/financeiro/acoes.ts';

const reais = (c: number) => (c / 100).toFixed(2).replace('.', ',');

/** Baixa (total ou parcial) e cancelamento da conta escolhida na tabela; abre abaixo dela. */
export function BaixarConta({ id, descricao, falta, hoje, verbo, podeCancelar, contas, contaPadrao, voltar }: {
  id: string; descricao: string; falta: number; hoje: string; verbo: 'pagar' | 'receber'; podeCancelar: boolean;
  contas: { id: string; nome: string }[]; contaPadrao: string; voltar: string;
}) {
  const [b, baixar, baixando] = useActionState<EstadoConta, FormData>(baixarContaAcao, {});
  return (
    <section className="baixar-conta" id="baixar" aria-labelledby="t-baixar">
      <h3 id="t-baixar">{verbo === 'pagar' ? 'Pagar' : 'Receber'} · {descricao}</h3>
      <Formulario action={baixar} estado={b} className="formulario-acao sem-borda">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="voltar" value={voltar} />
        <div className="grade-campos">
          <div className="campo">
            <label htmlFor="baixa-valor">Valor {verbo === 'pagar' ? 'pago' : 'recebido'} (R$)</label>
            <input id="baixa-valor" name="valor" inputMode="decimal" defaultValue={reais(falta)} />
            <p className="ajuda">Menos que o total fica como baixa parcial.</p>
          </div>
          <div className="campo">
            <label htmlFor="baixa-conta">{verbo === 'pagar' ? 'Saiu de' : 'Entrou em'}</label>
            <select id="baixa-conta" name="conta" defaultValue={contaPadrao}>
              {contas.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
            </select>
          </div>
          <div className="campo">
            <label htmlFor="baixa-data">Data</label>
            <input id="baixa-data" name="data" type="date" max={hoje} defaultValue={hoje} />
          </div>
        </div>
        {b.erro ? <p className="erro" role="alert">{b.erro}</p> : null}
        {b.ok ? <p className="aviso-ok" role="status">{b.ok}</p> : null}
        <div className="linha-acao">
          <button type="submit" className="botao-principal botao-pequeno" disabled={baixando}>{baixando ? 'Registrando…' : verbo === 'pagar' ? 'Registrar pagamento' : 'Registrar recebimento'}</button>
          <a href={`${voltar}#contas`} className="botao-neutro botao-pequeno">Fechar</a>
        </div>
      </Formulario>
      {podeCancelar ? <CancelarConta id={id} voltar={voltar} /> : null}
    </section>
  );
}

/** Cancelar não volta: pede confirmação antes. */
export function CancelarConta({ id, voltar }: { id: string; voltar: string }) {
  const [c, cancelar, cancelando] = useActionState<EstadoConta, FormData>(cancelarContaAcao, {});
  return (
    <Formulario action={cancelar} estado={c} className="formulario-acao">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="voltar" value={voltar} />
      {c.erro ? <p className="erro" role="alert">{c.erro}</p> : null}
      <Confirmar rotulo="Cancelar esta conta" titulo="Cancelar esta conta?" confirmar="Cancelar conta" voltar="Voltar"
        classeBotao="link-botao link-perigo" enviando={cancelando} textoEnviando="Cancelando…">
        <p>Ela sai das contas em aberto e não dá para desfazer.</p>
      </Confirmar>
    </Formulario>
  );
}
