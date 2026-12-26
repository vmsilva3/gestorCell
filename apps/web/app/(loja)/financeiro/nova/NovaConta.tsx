'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { CATEGORIAS_SUGERIDAS, type Natureza, type TipoLancamento } from '@gestorcell/core';
import { Formulario } from '@/components/Formulario.tsx';
import { criarContaAcao, type EstadoConta } from '@/lib/financeiro/acoes.ts';
import type { OpcoesPessoa } from '@/lib/fornecedores/dados.ts';

export function NovaConta({ tipoInicial, hoje, pessoas }: { tipoInicial: TipoLancamento; hoje: string; pessoas: OpcoesPessoa }) {
  const [estado, acao, enviando] = useActionState<EstadoConta, FormData>(criarContaAcao, {});
  const [tipo, setTipo] = useState<TipoLancamento>(tipoInicial);
  const [repeticao, setRepeticao] = useState<'unica' | 'parcelas' | 'mensal'>('unica');
  const [natureza, setNatureza] = useState<Natureza | ''>('');
  // um nome para cada tipo: trocar de aba não leva o fornecedor para o cliente
  const [nomes, setNomes] = useState({ pagar: '', receber: '' });
  const opcoes = pessoas[tipo];
  const escolhida = opcoes.find((o) => o.rotulo === nomes[tipo]);
  const sugestoes = CATEGORIAS_SUGERIDAS.filter((c) => c.tipo === tipo);
  return (
    <Formulario action={acao} estado={estado} className="formulario-acao sem-borda" noValidate>
      <input type="hidden" name="tipo" value={tipo} />
      <input type="hidden" name="repeticao" value={repeticao} />
      <div className="filtros-situacao" role="radiogroup" aria-label="Tipo da conta">
        <button type="button" role="radio" aria-checked={tipo === 'pagar'} className="pilula" onClick={() => setTipo('pagar')}>A pagar</button>
        <button type="button" role="radio" aria-checked={tipo === 'receber'} className="pilula" onClick={() => setTipo('receber')}>A receber</button>
      </div>
      {tipo === 'receber' ? (
        <p className="aviso-info">
          Vendeu no cartão pelo Givtec? Não lance de novo: a venda já está em <Link href="/financeiro?tipo=receber">Contas a receber</Link>. Quando o dinheiro cair, toque em Receber nela.
        </p>
      ) : null}
      <div className="grade-campos">
        <div className="campo"><label htmlFor="conta-descricao">Descrição</label><input id="conta-descricao" name="descricao" maxLength={150} placeholder={tipo === 'pagar' ? 'Ex.: Aluguel da loja' : 'Ex.: Conserto para empresa'} /></div>
        <div className="campo"><label htmlFor="conta-valor">Valor (R$)</label><input id="conta-valor" name="valor" inputMode="decimal" placeholder="0,00" /></div>
        <div className="campo"><label htmlFor="conta-vencimento">{repeticao === 'unica' ? 'Vencimento' : 'Primeiro vencimento'}</label><input id="conta-vencimento" name="vencimento" type="date" defaultValue={hoje} /></div>
      </div>
      <input type="hidden" name="pessoaId" value={escolhida?.id ?? ''} />
      <div className="campo">
        <label htmlFor="conta-pessoa">{tipo === 'pagar' ? 'Fornecedor (opcional)' : 'Cliente (opcional)'}</label>
        <input id="conta-pessoa" name="pessoa" list="pessoas-conta" maxLength={190} autoComplete="off" placeholder="Escolha ou digite o nome"
          value={nomes[tipo]} onChange={(e) => setNomes({ ...nomes, [tipo]: e.target.value })} />
        <datalist id="pessoas-conta">{opcoes.map((o) => <option key={o.id} value={o.rotulo} />)}</datalist>
        <p className="ajuda">Nome novo entra no cadastro {tipo === 'pagar' ? 'de fornecedores de contas' : 'de clientes'}.</p>
      </div>
      <div className="grade-campos">
        <div className="campo">
          <label htmlFor="conta-categoria">Categoria</label>
          <input id="conta-categoria" name="categoria" list="categorias-conta" maxLength={60} placeholder="Escolha ou digite"
            onChange={(e) => { const c = sugestoes.find((x) => x.nome === e.target.value); if (c) setNatureza(c.natureza); }} />
          <datalist id="categorias-conta">{sugestoes.map((c) => <option key={c.nome} value={c.nome} />)}</datalist>
        </div>
        <div className="campo">
          <label htmlFor="conta-natureza">Fixa ou variável</label>
          <select id="conta-natureza" name="natureza" value={natureza} onChange={(e) => setNatureza(e.target.value as Natureza | '')}>
            <option value="">Não informar</option><option value="fixa">Fixa (todo mês)</option><option value="variavel">Variável</option>
          </select>
        </div>
      </div>
      <fieldset className="campo">
        <legend>Repetição</legend>
        <div className="filtros-situacao">
          {([['unica', 'Uma vez'], ['parcelas', 'Parcelada'], ['mensal', 'Todo mês']] as const).map(([v, r]) => (
            <button key={v} type="button" role="radio" aria-checked={repeticao === v} className="pilula" onClick={() => setRepeticao(v)}>{r}</button>
          ))}
        </div>
      </fieldset>
      {repeticao !== 'unica' ? (
        <div className="grade-campos">
          <div className="campo">
            <label htmlFor="conta-vezes">{repeticao === 'parcelas' ? 'Número de parcelas' : 'Quantos meses'}</label>
            <input id="conta-vezes" name="vezes" inputMode="numeric" defaultValue={repeticao === 'parcelas' ? '2' : '12'} />
            <p className="ajuda">{repeticao === 'parcelas' ? 'O valor é dividido entre as parcelas, uma por mês.' : 'O mesmo valor todo mês, no mesmo dia.'}</p>
          </div>
        </div>
      ) : null}
      <div className="campo"><label htmlFor="conta-obs">Observação (opcional)</label><input id="conta-obs" name="observacao" maxLength={300} /></div>
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
      <div className="linha-acao"><button type="submit" className="botao-principal botao-pequeno" disabled={enviando}>{enviando ? 'Lançando…' : 'Lançar conta'}</button></div>
    </Formulario>
  );
}
