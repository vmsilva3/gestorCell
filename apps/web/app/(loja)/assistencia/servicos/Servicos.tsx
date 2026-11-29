'use client';

import { useActionState } from 'react';
import { Formulario } from '@/components/Formulario.tsx';
import { criarServicoAcao, editarServicoAcao, type EstadoOrcamento } from '@/lib/os/acoesOrcamento.ts';
import type { Servico } from '@/lib/os/orcamento.ts';

const reais = (c: number | null) => (c === null ? '' : (c / 100).toFixed(2).replace('.', ','));

export function NovoServico() {
  const [estado, acao, enviando] = useActionState<EstadoOrcamento, FormData>(criarServicoAcao, {});
  return (
    <Formulario action={acao} estado={estado} limparAoSalvar className="formulario-acao sem-borda">
      <div className="grade-campos">
        <div className="campo"><label htmlFor="servico-nome">Nome do serviço</label><input id="servico-nome" name="nome" maxLength={120} placeholder="Ex.: Troca de tela" required /></div>
        <div className="campo"><label htmlFor="servico-preco">Preço (R$)</label><input id="servico-preco" name="preco" inputMode="decimal" placeholder="0,00" /><p className="ajuda">Vazio: o preço é dado em cada orçamento.</p></div>
      </div>
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
      {estado.ok ? <p className="aviso-ok" role="status">{estado.ok}</p> : null}
      <div className="linha-acao"><button type="submit" className="botao-neutro botao-pequeno" disabled={enviando}>{enviando ? 'Salvando…' : 'Cadastrar serviço'}</button></div>
    </Formulario>
  );
}

export function EditarServico({ servico }: { servico: Servico }) {
  const [estado, acao, enviando] = useActionState<EstadoOrcamento, FormData>(editarServicoAcao, {});
  return (
    <Formulario action={acao} estado={estado} className="formulario-acao sem-borda">
      <input type="hidden" name="id" value={servico.id} />
      <div className="linha-acao">
        <label htmlFor={`nome-${servico.id}`} className="visualmente-oculto">Nome</label>
        <input id={`nome-${servico.id}`} name="nome" defaultValue={servico.nome} maxLength={120} />
        <label htmlFor={`preco-${servico.id}`} className="visualmente-oculto">Preço de {servico.nome} (R$)</label>
        <input id={`preco-${servico.id}`} name="preco" defaultValue={reais(servico.preco)} inputMode="decimal" placeholder="Sem preço" />
        <label htmlFor={`ativo-${servico.id}`} className="visualmente-oculto">Situação de {servico.nome}</label>
        <select id={`ativo-${servico.id}`} name="ativo" defaultValue={servico.ativo ? 'sim' : 'nao'}>
          <option value="sim">Ativo</option><option value="nao">Desativado</option>
        </select>
        <button type="submit" className="botao-neutro botao-pequeno" disabled={enviando} aria-label={`Salvar ${servico.nome}`}>Salvar</button>
      </div>
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
      {estado.ok ? <p className="aviso-ok" role="status">{estado.ok}</p> : null}
    </Formulario>
  );
}
