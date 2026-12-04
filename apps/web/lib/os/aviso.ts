'use client';

import { podeMudarOs, ROTULO_STATUS_OS, STATUS_OS, type StatusOs } from '@gestorcell/core';
import { startTransition } from 'react';
import { mostrarAviso } from '@/components/AvisoFeito.tsx';
import { mudarStatusOsAcao, type EstadoOs } from './acoes.ts';

function status(v: FormDataEntryValue | null): StatusOs | null {
  const s = String(v ?? '');
  return (STATUS_OS as readonly string[]).includes(s) ? (s as StatusOs) : null;
}

/**
 * Muda a situação da OS e mostra o aviso embaixo, com Desfazer quando o
 * quadro deixa voltar (ex.: Pronto volta para Em reparo; Em reparo não volta
 * para Orçamento). O formulário manda `de` (situação antes) e `para`.
 */
export async function mudarOsComAviso(anterior: EstadoOs, dados: FormData, numero: string): Promise<EstadoOs> {
  const r = await mudarStatusOsAcao(anterior, dados);
  const de = status(dados.get('de'));
  const para = status(dados.get('para'));
  if (r.ok && para) {
    const id = String(dados.get('id') ?? '');
    const volta = de && podeMudarOs(para, de) ? de : null;
    mostrarAviso({
      mensagem: `${numero} agora está em ${ROTULO_STATUS_OS[para]}.`,
      desfazer: volta ? () => {
        const d = new FormData();
        d.set('id', id);
        d.set('para', volta);
        startTransition(async () => {
          const v = await mudarStatusOsAcao({}, d);
          mostrarAviso({ mensagem: v.erro ?? `${numero} voltou para ${ROTULO_STATUS_OS[volta]}.` });
        });
      } : undefined,
    });
  }
  return r;
}
