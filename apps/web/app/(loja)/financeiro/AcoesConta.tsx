'use client';

import { useActionState } from 'react';
import { Formulario } from '@/components/Formulario.tsx';
import { baixarContaAcao, cancelarContaAcao, type EstadoConta } from '@/lib/financeiro/acoes.ts';

const reais = (c: number) => (c / 100).toFixed(2).replace('.', ',');

/** Baixa (total ou parcial) e cancelamento de uma conta da lista. */
export function AcoesConta({ id, descricao, falta, hoje, verbo, podeCancelar, contas, contaPadrao }: {
  id: string; descricao: string; falta: number; hoje: string; verbo: 'pagar' | 'receber'; podeCancelar: boolean;
  contas: { id: string; nome: string }[]; contaPadrao: string;
}) {
  const [b, baixar, baixando] = useActionState<EstadoConta, FormData>(baixarContaAcao, {});
  const [c, cancelar, cancelando] = useActionState<EstadoConta, FormData>(cancelarContaAcao, {});
  return (
    <details className="conta-acoes">
      <summary>{verbo === 'pagar' ? 'Pagar' : 'Receber'}<span className="visualmente-oculto"> {descricao}</span></summary>
      <Formulario action={baixar} estado={b} className="formulario-acao sem-borda">
        <input type="hidden" name="id" value={id} />
        <div className="grade-campos">
          <div className="campo">
            <label htmlFor={`baixa-valor-${id}`}>Valor {verbo === 'pagar' ? 'pago' : 'recebido'} (R$)</label>
            <input id={`baixa-valor-${id}`} name="valor" inputMode="decimal" defaultValue={reais(falta)} />
            <p className="ajuda">Menos que o total fica como baixa parcial.</p>
          </div>
          <div className="campo">
            <label htmlFor={`baixa-conta-${id}`}>{verbo === 'pagar' ? 'Saiu de' : 'Entrou em'}</label>
            <select id={`baixa-conta-${id}`} name="conta" defaultValue={contaPadrao}>
              {contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </div>
          <div className="campo">
            <label htmlFor={`baixa-data-${id}`}>Data</label>
            <input id={`baixa-data-${id}`} name="data" type="date" max={hoje} defaultValue={hoje} />
          </div>
        </div>
        {b.erro ? <p className="erro" role="alert">{b.erro}</p> : null}
        {b.ok ? <p className="aviso-ok" role="status">{b.ok}</p> : null}
        <div className="linha-acao"><button type="submit" className="botao-principal botao-pequeno" disabled={baixando}>{baixando ? 'Registrando…' : verbo === 'pagar' ? 'Registrar pagamento' : 'Registrar recebimento'}</button></div>
      </Formulario>
      {podeCancelar ? (
        <Formulario action={cancelar} estado={c} className="formulario-acao">
          <input type="hidden" name="id" value={id} />
          {c.erro ? <p className="erro" role="alert">{c.erro}</p> : null}
          <button type="submit" className="link-botao" disabled={cancelando}>Cancelar esta conta</button>
        </Formulario>
      ) : null}
    </details>
  );
}
