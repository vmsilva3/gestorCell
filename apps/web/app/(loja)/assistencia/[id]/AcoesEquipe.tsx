'use client';

import { useActionState } from 'react';
import { Formulario } from '@/components/Formulario.tsx';
import { anotarOsAcao, atualizarOsAcao, type EstadoOs } from '@/lib/os/acoes.ts';

export function Anotar({ id }: { id: string }) {
  const [estado, acao, enviando] = useActionState<EstadoOs, FormData>(anotarOsAcao, {});
  return (
    <Formulario action={acao} estado={estado} limparAoSalvar className="formulario-acao sem-borda">
      <input type="hidden" name="id" value={id} />
      <label htmlFor="nota-os">Anotação interna (o cliente não vê)</label>
      <textarea id="nota-os" name="nota" rows={2} maxLength={1000} />
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
      {estado.ok ? <p className="aviso-ok" role="status">{estado.ok}</p> : null}
      <div className="linha-acao"><button type="submit" className="botao-neutro botao-pequeno" disabled={enviando}>Guardar anotação</button></div>
    </Formulario>
  );
}

export function TecnicoPrevisao({ id, tecnicos, tecnicoId, previsao }: { id: string; tecnicos: { id: string; nome: string }[]; tecnicoId: string | null; previsao: string | null }) {
  const [estado, acao, enviando] = useActionState<EstadoOs, FormData>(atualizarOsAcao, {});
  return (
    <Formulario action={acao} estado={estado} className="formulario-acao sem-borda">
      <input type="hidden" name="id" value={id} />
      <div className="grade-campos">
        <div className="campo">
          <label htmlFor="os-tec-ficha">Técnico</label>
          <select id="os-tec-ficha" name="tecnicoId" defaultValue={tecnicoId ?? ''}>
            <option value="">A definir</option>{tecnicos.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
          </select>
        </div>
        <div className="campo">
          <label htmlFor="os-prev-ficha">Previsão</label>
          <input id="os-prev-ficha" name="previsao" type="date" defaultValue={previsao ?? ''} />
        </div>
      </div>
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
      {estado.ok ? <p className="aviso-ok" role="status">{estado.ok}</p> : null}
      <div className="linha-acao"><button type="submit" className="botao-neutro botao-pequeno" disabled={enviando}>Salvar técnico e previsão</button></div>
    </Formulario>
  );
}
