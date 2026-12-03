'use client';

import { useActionState, useState } from 'react';
import { Campo } from '@/components/Campo.tsx';
import {
  ajusteProdutoAcao, baixaProdutoAcao, criarProdutoAcao, editarProdutoAcao, entradaProdutoAcao, type EstadoProduto,
} from '@/lib/produtos/acoes.ts';
import { Formulario } from '@/components/Formulario.tsx';

function Retorno({ estado }: { estado: EstadoProduto }) {
  if (estado.erro) return <p className="erro" role="alert">{estado.erro}</p>;
  if (estado.ok) return <p className="aviso-ok" role="status">{estado.ok}</p>;
  return null;
}

interface Inicial { nome: string; categoria: string; grupo: string; codigoBarras: string; preco: string; estoqueMinimo: string; ativo?: boolean }

function CamposProduto({ e, inicial, categorias }: { e: EstadoProduto['erros']; inicial: Inicial; categorias: string[] }) {
  return (
    <div className="grade-campos">
      <Campo nome="nome" rotulo="Nome" defaultValue={inicial.nome} maxLength={120} required autoComplete="off" erro={e?.nome} />
      <div className="campo">
        <label htmlFor="categoria-produto">Tipo</label>
        <select id="categoria-produto" name="categoria" defaultValue={inicial.categoria} aria-describedby="categoria-produto-ajuda">
          <option value="acessorio">Acessório</option>
          <option value="peca">Peça (usada na assistência)</option>
          <option value="outro">Outro produto</option>
        </select>
        <p id="categoria-produto-ajuda" className="ajuda">Outro produto: caixa de som, bicicleta elétrica, o que a loja vender. Com número de série, cadastre na entrada de aparelhos.</p>
      </div>
      <div className="campo">
        <label htmlFor="grupo-produto">Categoria (opcional)</label>
        <input id="grupo-produto" name="grupo" list="lista-categorias-produto" defaultValue={inicial.grupo} maxLength={40} autoComplete="off"
          aria-describedby="grupo-produto-ajuda" aria-invalid={e?.grupo ? true : undefined} />
        <datalist id="lista-categorias-produto">{categorias.map((c) => <option key={c} value={c} />)}</datalist>
        <p id="grupo-produto-ajuda" className="ajuda">Escolha da lista ou digite uma nova. A lista fica em Configurações › Listas.</p>
        {e?.grupo ? <p className="erro">{e.grupo}</p> : null}
      </div>
      <Campo nome="codigoBarras" rotulo="Código de barras" defaultValue={inicial.codigoBarras} maxLength={32} autoComplete="off"
        ajuda="Bipe o código da embalagem ou crie um seu." erro={e?.codigoBarras} />
      <Campo nome="preco" rotulo="Preço de venda (R$)" defaultValue={inicial.preco} inputMode="decimal" className="numero" erro={e?.preco} />
      <Campo nome="estoqueMinimo" rotulo="Estoque mínimo" defaultValue={inicial.estoqueMinimo} inputMode="numeric"
        ajuda="Abaixo disso o produto aparece em alerta." erro={e?.estoqueMinimo} />
    </div>
  );
}

export function FormularioNovoProduto({ categorias, nome = '' }: { categorias: string[]; nome?: string }) {
  const [estado, acao, enviando] = useActionState<EstadoProduto, FormData>(criarProdutoAcao, {});
  const e = estado.erros;
  return (
    <Formulario action={acao} estado={estado} className="formulario-acao sem-borda" noValidate>
      <CamposProduto e={e} categorias={categorias} inicial={{ nome, categoria: 'acessorio', grupo: '', codigoBarras: '', preco: '', estoqueMinimo: '' }} />
      <h3 className="subtitulo">Quantidade inicial (opcional)</h3>
      <div className="grade-campos">
        <Campo nome="quantidade" rotulo="Quantidade" inputMode="numeric" erro={e?.quantidade} />
        <Campo nome="custo" rotulo="Custo de cada unidade (R$)" inputMode="decimal" className="numero" erro={e?.custo}
          ajuda="Obrigatório se informar quantidade." />
      </div>
      <Retorno estado={estado} />
      <div className="linha-acao">
        <button type="submit" className="botao-principal botao-pequeno" disabled={enviando}>{enviando ? 'Salvando…' : 'Cadastrar produto'}</button>
      </div>
    </Formulario>
  );
}

export function FormularioEditarProduto({ id, inicial, categorias }: { id: string; inicial: Inicial; categorias: string[] }) {
  const [estado, acao, enviando] = useActionState<EstadoProduto, FormData>(editarProdutoAcao, {});
  return (
    <Formulario action={acao} estado={estado} className="formulario-acao" noValidate>
      <input type="hidden" name="id" value={id} />
      <CamposProduto e={estado.erros} inicial={inicial} categorias={categorias} />
      <label className="opcao"><input type="checkbox" name="ativo" value="nao" defaultChecked={inicial.ativo === false} /> Inativo (some das listas e da venda)</label>
      <Retorno estado={estado} />
      <div className="linha-acao">
        <button type="submit" className="botao-neutro botao-pequeno" disabled={enviando}>{enviando ? 'Salvando…' : 'Salvar produto'}</button>
      </div>
    </Formulario>
  );
}

export function FormularioEntradaProduto({ id }: { id: string }) {
  const [estado, acao, enviando] = useActionState<EstadoProduto, FormData>(entradaProdutoAcao, {});
  return (
    <Formulario action={acao} estado={estado} limparAoSalvar className="formulario-acao">
      <h3 className="subtitulo">Entrada</h3>
      <input type="hidden" name="id" value={id} />
      <div className="grade-campos">
        <Campo nome="quantidade" id="entrada-quantidade" rotulo="Quantidade que chegou" inputMode="numeric" />
        <Campo nome="custo" id="entrada-custo" rotulo="Custo de cada unidade (R$)" inputMode="decimal" className="numero" />
      </div>
      <Retorno estado={estado} />
      <div className="linha-acao"><button type="submit" className="botao-neutro botao-pequeno" disabled={enviando}>Registrar entrada</button></div>
    </Formulario>
  );
}

export function FormularioAjusteProduto({ id, saldo }: { id: string; saldo: number }) {
  const [estado, acao, enviando] = useActionState<EstadoProduto, FormData>(ajusteProdutoAcao, {});
  return (
    <Formulario action={acao} estado={estado} limparAoSalvar className="formulario-acao">
      <h3 className="subtitulo">Ajustar pela contagem</h3>
      <input type="hidden" name="id" value={id} />
      <Campo nome="contagem" rotulo="Quantos há de fato" inputMode="numeric" defaultValue={String(saldo)} ajuda={`No sistema: ${saldo}.`} />
      <Retorno estado={estado} />
      <div className="linha-acao"><button type="submit" className="botao-neutro botao-pequeno" disabled={enviando}>Ajustar saldo</button></div>
    </Formulario>
  );
}

export function FormularioBaixaProduto({ id, motivos }: { id: string; motivos: string[] }) {
  const [estado, acao, enviando] = useActionState<EstadoProduto, FormData>(baixaProdutoAcao, {});
  const [aberto, setAberto] = useState(false);
  if (!aberto) return <button type="button" className="botao-neutro botao-pequeno" onClick={() => setAberto(true)}>Dar baixa (saiu sem venda)</button>;
  return (
    <Formulario action={acao} estado={estado} limparAoSalvar className="formulario-acao">
      <h3 className="subtitulo">Baixa</h3>
      <input type="hidden" name="id" value={id} />
      <Campo nome="quantidade" id="baixa-quantidade" rotulo="Quantidade para baixar" inputMode="numeric" />
      <fieldset className="campo">
        <legend>Motivo</legend>
        {motivos.map((m) => <label key={m} className="opcao"><input type="radio" name="motivo" value={m} required /> {m}</label>)}
      </fieldset>
      <Campo nome="observacao" id="baixa-observacao" rotulo="Observação" maxLength={300} />
      <Retorno estado={estado} />
      <div className="linha-acao">
        <button type="submit" className="botao-perigo botao-pequeno" disabled={enviando}>Registrar baixa</button>
        <button type="button" className="botao-neutro botao-pequeno" onClick={() => setAberto(false)}>Cancelar</button>
      </div>
    </Formulario>
  );
}
