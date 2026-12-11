'use client';

import { useActionState, useState } from 'react';
import { CATEGORIAS_SUGERIDAS, type CampoConta, type TipoLancamento } from '@gestorcell/core';
import { Formulario } from '@/components/Formulario.tsx';
import { editarContaAcao, type EstadoConta } from '@/lib/financeiro/acoes.ts';
import type { OpcoesPessoa } from '@/lib/fornecedores/dados.ts';
import { CancelarConta } from './AcoesConta.tsx';

export interface ContaEmEdicao {
  id: string; tipo: TipoLancamento; descricao: string; valor: number; vencimento: string; pessoa: string; pessoaId: string;
  categoria: string; natureza: string; observacao: string;
}

/** Corrigir a conta escolhida na tabela; só aparecem os campos que ela deixa mudar. */
export function EditarConta({ conta, campos, travado, temProximas, podeCancelar, pessoas, voltar }: {
  conta: ContaEmEdicao; campos: CampoConta[]; travado: string | null; temProximas: boolean; podeCancelar: boolean;
  pessoas: OpcoesPessoa[TipoLancamento]; voltar: string;
}) {
  const [estado, editar, salvando] = useActionState<EstadoConta, FormData>(editarContaAcao, {});
  const [pessoa, setPessoa] = useState(conta.pessoa);
  const tem = (c: CampoConta) => campos.includes(c);
  // sem mexer no nome, segue o cadastro que a conta já tem
  const pessoaId = pessoa === conta.pessoa ? conta.pessoaId : pessoas.find((o) => o.rotulo === pessoa)?.id ?? '';
  return (
    <section className="baixar-conta" id="editar" aria-labelledby="t-editar">
      <h3 id="t-editar">Editar · {conta.descricao}</h3>
      {travado ? <p className="discreto">{travado}</p> : null}
      <Formulario action={editar} estado={estado} className="formulario-acao sem-borda" noValidate>
        <input type="hidden" name="id" value={conta.id} />
        <input type="hidden" name="voltar" value={voltar} />
        <div className="grade-campos">
          {tem('descricao') ? <div className="campo"><label htmlFor="editar-descricao">Descrição</label><input id="editar-descricao" name="descricao" maxLength={150} defaultValue={conta.descricao} /></div> : null}
          {tem('valor') ? <div className="campo"><label htmlFor="editar-valor">Valor (R$)</label><input id="editar-valor" name="valor" inputMode="decimal" defaultValue={(conta.valor / 100).toFixed(2).replace('.', ',')} /></div> : null}
          {tem('vencimento') ? <div className="campo"><label htmlFor="editar-vencimento">Vencimento</label><input id="editar-vencimento" name="vencimento" type="date" defaultValue={conta.vencimento} /></div> : null}
        </div>
        {tem('pessoa_id') ? (
          <div className="campo">
            <label htmlFor="editar-pessoa">{conta.tipo === 'pagar' ? 'Fornecedor (opcional)' : 'Cliente'}</label>
            <input type="hidden" name="pessoaId" value={pessoaId} />
            <input id="editar-pessoa" name="pessoa" list="pessoas-editar" maxLength={190} autoComplete="off" value={pessoa} onChange={(e) => setPessoa(e.target.value)} />
            <datalist id="pessoas-editar">{pessoas.map((o) => <option key={o.id} value={o.rotulo} />)}</datalist>
          </div>
        ) : null}
        <div className="grade-campos">
          {tem('categoria') ? (
            <div className="campo">
              <label htmlFor="editar-categoria">Categoria</label>
              <input id="editar-categoria" name="categoria" list="categorias-editar" maxLength={60} defaultValue={conta.categoria} />
              <datalist id="categorias-editar">{CATEGORIAS_SUGERIDAS.filter((c) => c.tipo === conta.tipo).map((c) => <option key={c.nome} value={c.nome} />)}</datalist>
            </div>
          ) : null}
          {tem('natureza') ? (
            <div className="campo">
              <label htmlFor="editar-natureza">Fixa ou variável</label>
              <select id="editar-natureza" name="natureza" defaultValue={conta.natureza}>
                <option value="">Não informar</option><option value="fixa">Fixa (todo mês)</option><option value="variavel">Variável</option>
              </select>
            </div>
          ) : null}
        </div>
        {tem('observacao') ? <div className="campo"><label htmlFor="editar-obs">Observação (opcional)</label><input id="editar-obs" name="observacao" maxLength={300} defaultValue={conta.observacao} /></div> : null}
        {temProximas ? (
          <fieldset className="campo">
            <legend>Mudar</legend>
            <label className="opcao-alcance"><input type="radio" name="alcance" value="esta" defaultChecked /> Só esta</label>
            <label className="opcao-alcance"><input type="radio" name="alcance" value="proximas" /> Esta e as próximas em aberto</label>
            <p className="ajuda">Só o que você mudar vai para as próximas; o vencimento anda um mês em cada uma.</p>
          </fieldset>
        ) : null}
        {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
        {estado.ok ? <p className="aviso-ok" role="status">{estado.ok}</p> : null}
        <div className="linha-acao">
          <button type="submit" className="botao-principal botao-pequeno" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar alterações'}</button>
          <a href={`${voltar}#contas`} className="botao-neutro botao-pequeno">Fechar</a>
        </div>
      </Formulario>
      {podeCancelar ? <CancelarConta id={conta.id} voltar={voltar} /> : null}
    </section>
  );
}
