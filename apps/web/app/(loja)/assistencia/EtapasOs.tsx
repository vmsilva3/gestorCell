'use client';

import { useActionState, useId, useState } from 'react';
import Link from 'next/link';
import { etapaSeguinteOs, outrasEtapasOs, perguntaAntesDeMudarOs, ROTULO_STATUS_OS, type StatusOs } from '@gestorcell/core';
import { Confirmar } from '@/components/Confirmar.tsx';
import { Formulario } from '@/components/Formulario.tsx';
import type { EstadoOs } from '@/lib/os/acoes.ts';
import { mudarOsComAviso } from '@/lib/os/aviso.ts';

/** Uma mudança de etapa: na hora, ou com pergunta quando não dá para desfazer. */
function MudarPara({ id, de, para, rotulo, numero, classe }: { id: string; de: StatusOs; para: StatusOs; rotulo: string; numero: string; classe: string }) {
  const [estado, acao, enviando] = useActionState<EstadoOs, FormData>((a, d) => mudarOsComAviso(a, d, numero), {});
  const pergunta = perguntaAntesDeMudarOs(de, para, numero);
  return (
    <Formulario action={acao} estado={estado} className="mudar-etapa">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="de" value={de} />
      <input type="hidden" name="para" value={para} />
      {pergunta ? (
        <Confirmar rotulo={rotulo} titulo={pergunta.titulo} confirmar={pergunta.confirmar} classeConfirmar="botao-principal" enviando={enviando} textoEnviando="Salvando…" classeBotao={classe}><p>{pergunta.texto}</p></Confirmar>
      ) : <button type="submit" className={classe} disabled={enviando} aria-label={`${rotulo} (${numero})`}>{enviando ? 'Salvando…' : rotulo}</button>}
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
    </Formulario>
  );
}

/**
 * Próxima etapa num toque e "Outra etapa" com o resto, no cartão e no painel
 * do quadro. Verde muda na hora; branco abre a ficha, porque falta preencher
 * algo. No computador o cartão mostra só a próxima (as colunas são estreitas).
 * Use `key={status}`: depois de mudar, a lista volta fechada.
 */
export function EtapasOs({ id, status, numero, noCartao = false }: { id: string; status: StatusOs; numero: string; noCartao?: boolean }) {
  const [aberta, setAberta] = useState(false);
  const lista = useId();
  const proxima = etapaSeguinteOs(status);
  const outras = outrasEtapasOs(status);
  return (
    <div className={noCartao ? 'etapas-os etapas-cartao' : 'etapas-os'}>
      {proxima?.tipo === 'mover' ? <MudarPara id={id} de={status} para={proxima.para} rotulo={proxima.rotulo} numero={numero} classe="botao-principal botao-pequeno" /> : null}
      {proxima?.tipo === 'ficha' ? <Link href={`/assistencia/${id}#${proxima.ancora}`} className="botao-neutro botao-pequeno" aria-label={`${proxima.rotulo} (${numero})`}>{proxima.rotulo}</Link> : null}
      {outras.length > 0 ? (
        <button type="button" className="botao-neutro botao-pequeno abrir-etapas" aria-expanded={aberta} aria-controls={lista} aria-label={`Outra etapa (${numero})`} onClick={() => setAberta(!aberta)}>
          Outra etapa <span aria-hidden="true">{aberta ? '▴' : '▾'}</span>
        </button>
      ) : null}
      {outras.length > 0 ? (
        <ul id={lista} className="outras-etapas" hidden={!aberta}>
          {outras.map((para) => (
            <li key={para}><MudarPara id={id} de={status} para={para} rotulo={ROTULO_STATUS_OS[para]} numero={numero} classe={para === 'sem_conserto' ? 'opcao-etapa opcao-perigo' : 'opcao-etapa'} /></li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
