'use client';

import { useActionState } from 'react';
import { formatarAniversario, formatarCpf, formatarWhatsapp } from '@gestorcell/core';
import { Formulario } from '@/components/Formulario.tsx';
import { salvarClienteAcao, type EstadoCliente } from '@/lib/clientes/acoes.ts';
import type { DadosCliente } from '@/lib/clientes/dados.ts';

/** Cadastro do cliente: só nome e WhatsApp são obrigatórios. */
export function FormCliente({ id, dados, origens, indicadoPor }: { id?: string; dados?: DadosCliente; origens: string[]; indicadoPor?: string | null }) {
  const [estado, acao, enviando] = useActionState<EstadoCliente, FormData>(salvarClienteAcao, {});
  const doc = dados?.documento ? (dados.documento.length === 11 ? formatarCpf(dados.documento) : dados.documento) : '';
  return (
    <Formulario action={acao} estado={estado} className="formulario-acao sem-borda" noValidate>
      {id ? <input type="hidden" name="id" value={id} /> : null}
      {indicadoPor ? <input type="hidden" name="indicadoPorAtual" value={indicadoPor} /> : null}
      <div className="grade-campos">
        <div className="campo"><label htmlFor="cli-nome">Nome</label><input id="cli-nome" name="nome" maxLength={160} defaultValue={dados?.nome ?? ''} /></div>
        <div className="campo"><label htmlFor="cli-zap">WhatsApp</label><input id="cli-zap" name="whatsapp" inputMode="tel" defaultValue={dados?.whatsapp ? formatarWhatsapp(dados.whatsapp) : ''} placeholder="(11) 98765-4321" /></div>
        <div className="campo"><label htmlFor="cli-aniv">Aniversário</label><input id="cli-aniv" name="aniversario" defaultValue={dados?.aniversario ? formatarAniversario(dados.aniversario) : ''} placeholder="15/03 ou 15/03/1990" /></div>
      </div>
      <div className="grade-campos">
        <div className="campo"><label htmlFor="cli-tipo">Pessoa</label>
          <select id="cli-tipo" name="tipoPessoa" defaultValue={dados?.tipoPessoa ?? 'PF'}><option value="PF">Física (CPF)</option><option value="PJ">Jurídica (CNPJ)</option></select></div>
        <div className="campo"><label htmlFor="cli-doc">CPF ou CNPJ (opcional)</label><input id="cli-doc" name="documento" defaultValue={doc} /></div>
        <div className="campo"><label htmlFor="cli-email">E-mail (opcional)</label><input id="cli-email" name="email" type="email" maxLength={120} defaultValue={dados?.email ?? ''} /></div>
      </div>
      <div className="grade-campos">
        <div className="campo"><label htmlFor="cli-end">Endereço (opcional)</label><input id="cli-end" name="endereco" maxLength={200} defaultValue={dados?.endereco ?? ''} /></div>
        <div className="campo"><label htmlFor="cli-origem">Como conheceu a loja</label>
          <select id="cli-origem" name="origem" defaultValue={dados?.origem ?? ''}><option value="">Não informado</option>{[...new Set([...origens, ...(dados?.origem ? [dados.origem] : [])])].map((o) => <option key={o} value={o}>{o}</option>)}</select></div>
        <div className="campo"><label htmlFor="cli-indicado">Indicado por (opcional)</label>
          <input id="cli-indicado" name="indicadoPor" maxLength={160} defaultValue={indicadoPor ?? ''} placeholder="WhatsApp ou nome do cliente" aria-describedby="cli-indicado-ajuda" />
          <p className="ajuda" id="cli-indicado-ajuda">Quem indicou a loja. Precisa já ser cliente.</p></div>
      </div>
      <div className="campo"><label htmlFor="cli-obs">Observação (opcional)</label><textarea id="cli-obs" name="observacao" rows={2} maxLength={500} defaultValue={dados?.observacao ?? ''} /></div>
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
      {estado.ok ? <p className="aviso-ok" role="status">{estado.ok}</p> : null}
      <div className="linha-acao"><button type="submit" className="botao-principal botao-pequeno" disabled={enviando}>{enviando ? 'Salvando…' : id ? 'Salvar cliente' : 'Cadastrar cliente'}</button></div>
    </Formulario>
  );
}
