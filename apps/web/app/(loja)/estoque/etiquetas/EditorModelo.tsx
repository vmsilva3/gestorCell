'use client';

import Link from 'next/link';
import { useActionState, useState, type ReactNode } from 'react';
import {
  camposDoUso, formatarReais, MAX_NOME_MODELO_ETIQUETA, MEDIDA_ETIQUETA, parcelaDaEtiqueta, rotuloCampo, TAMANHOS_ETIQUETA,
  type CampoEtiqueta, type TabelaTaxas, type TamanhoEtiqueta, type UsoEtiqueta,
} from '@gestorcell/core';
import { Etiqueta, type ConteudoEtiqueta } from '@/components/Etiqueta.tsx';
import { Formulario } from '@/components/Formulario.tsx';
import { salvarModeloAcao, type EstadoEtiquetas } from '@/lib/etiquetas/acoes.ts';
import { enderecoTeste } from '@/lib/etiquetas/pedido.ts';

export interface ModeloNaTela {
  id: string | null;
  nome: string;
  uso: UsoEtiqueta;
  tamanho: TamanhoEtiqueta;
  campos: CampoEtiqueta[];
  parcelas: number;
  copias: number;
}

/** Largura da prévia na tela, em px (a etiqueta é desenhada em mm e reduzida). */
const LARGURA_PREVIA = 300;
const PX_POR_MM = 96 / 25.4;

interface Props {
  modelo: ModeloNaTela;
  exemplo: ConteudoEtiqueta;
  /** Preço do exemplo em centavos (para a parcela calculada na hora). */
  precoExemplo: number;
  tabela: TabelaTaxas | null;
  logo: string | null;
  podeEditar: boolean;
  salvo: boolean;
  /** Lista de modelos (servidor) e painel da logo, encaixados no layout. */
  tabelaModelos: ReactNode;
  painelLogo: ReactNode;
}

export function EditorModelo({ modelo, exemplo, precoExemplo, tabela, logo, podeEditar, salvo, tabelaModelos, painelLogo }: Props) {
  const [estado, acao, enviando] = useActionState<EstadoEtiquetas, FormData>(salvarModeloAcao, salvo ? { ok: 'Modelo salvo.' } : {});
  const [nome, setNome] = useState(modelo.nome);
  const [tamanho, setTamanho] = useState<TamanhoEtiqueta>(modelo.tamanho);
  const [campos, setCampos] = useState<CampoEtiqueta[]>(modelo.campos);
  const [parcelas, setParcelas] = useState(modelo.parcelas);
  const [copias, setCopias] = useState(modelo.copias);

  const doUso = camposDoUso(modelo.uso);
  const alternar = (c: CampoEtiqueta) => setCampos((atual) => (atual.includes(c) ? atual.filter((x) => x !== c) : doUso.filter((x) => x === c || atual.includes(x))));
  const parcelasValidas = Number.isInteger(parcelas) && parcelas >= 2 && parcelas <= 24;
  const p = campos.includes('parcelado') && parcelasValidas ? parcelaDaEtiqueta(precoExemplo, tabela, parcelas) : null;
  const conteudo: ConteudoEtiqueta = { ...exemplo, parcela: p ? `ou ${p.parcelas}x de ${formatarReais(p.valorParcela)}` : null };
  const medida = MEDIDA_ETIQUETA[tamanho];
  const escala = LARGURA_PREVIA / (medida.largura * PX_POR_MM);
  const novo = modelo.id === null;

  return (
    <>
      <header className="cabecalho-pagina cabecalho-etiquetas">
        <div>
          <Link href="/estoque" className="voltar">‹ Estoque</Link>
          <h1>Etiquetas</h1>
          <p className="discreto">Monte o modelo e imprima na entrada do aparelho ou em lote pelo estoque.</p>
        </div>
        <div className="acoes-cabecalho">
          <Link href={enderecoTeste({ uso: modelo.uso, tamanho, campos, parcelas: parcelasValidas ? parcelas : 10 })} className="botao-neutro" target="_blank">Imprimir teste</Link>
          {podeEditar ? (
            <button type="submit" form="form-modelo" className="botao-principal" disabled={enviando}>{enviando ? 'Salvando…' : 'Salvar modelo'}</button>
          ) : null}
        </div>
      </header>

      <div className="colunas-etiquetas">
        <section className="painel editor-etiqueta" aria-labelledby="t-modelo">
          <h2 id="t-modelo">{novo ? `Novo modelo para ${modelo.uso === 'aparelho' ? 'aparelhos' : 'produtos'}` : `Modelo: ${modelo.nome}`}</h2>
          <Formulario id="form-modelo" action={acao} estado={estado} className="formulario-modelo" noValidate>
            <input type="hidden" name="id" value={modelo.id ?? ''} />
            <input type="hidden" name="uso" value={modelo.uso} />
            <fieldset disabled={!podeEditar} className="sem-borda">
              <div className="campo campo-nome-modelo">
                <label htmlFor="nome-modelo">Nome do modelo</label>
                <input id="nome-modelo" name="nome" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={MAX_NOME_MODELO_ETIQUETA} required />
              </div>
              <fieldset className="grupo-pilulas">
                <legend>O que sai na etiqueta</legend>
                <div className="pilulas">
                  {doUso.map((c) => (
                    <label key={c} className="pilula pilula-marcar">
                      <input type="checkbox" name="campos" value={c} checked={campos.includes(c)} onChange={() => alternar(c)} />
                      <span>{rotuloCampo(c, modelo.uso)}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <fieldset className="grupo-pilulas">
                <legend>Tamanho</legend>
                <div className="pilulas">
                  {TAMANHOS_ETIQUETA.map((t) => (
                    <label key={t} className="pilula pilula-marcar">
                      <input type="radio" name="tamanho" value={t} checked={tamanho === t} onChange={() => setTamanho(t)} />
                      <span>{MEDIDA_ETIQUETA[t].rotulo}</span>
                    </label>
                  ))}
                </div>
                <p className="ajuda">{medida.ajuda}</p>
              </fieldset>
              <div className="grade-campos">
                <div className="campo">
                  <span className="rotulo-campo">Impressora</span>
                  <p className="valor-fixo">A que estiver ligada ao computador ou celular: escolha na janela de impressão.</p>
                  <p className="ajuda">Ainda não há impressora testada com o GestorCell. Use “Imprimir teste” antes de imprimir em lote.</p>
                </div>
                <div className="campo">
                  <label htmlFor="copias-modelo">{modelo.uso === 'aparelho' ? 'Cópias por aparelho' : 'Cópias'}</label>
                  {modelo.uso === 'aparelho' ? (
                    <input id="copias-modelo" name="copias" type="number" inputMode="numeric" min={1} max={10} value={copias} onChange={(e) => setCopias(Number(e.target.value))} className="numero" />
                  ) : (
                    <>
                      <input type="hidden" name="copias" value="1" />
                      <p className="valor-fixo">A quantidade de cada produto é escolhida na hora de imprimir.</p>
                    </>
                  )}
                </div>
                {campos.includes('parcelado') ? (
                  <div className="campo">
                    <label htmlFor="parcelas-modelo">Parcelas do preço parcelado</label>
                    <input id="parcelas-modelo" name="parcelas" type="number" inputMode="numeric" min={2} max={24} value={parcelas} onChange={(e) => setParcelas(Number(e.target.value))} className="numero" />
                    <p className="ajuda">
                      {tabela === null
                        ? 'Cadastre a maquininha padrão (Configurações › Maquininhas e taxas) para a parcela sair na etiqueta.'
                        : p === null && parcelasValidas
                          ? `A maquininha padrão não tem taxa para ${parcelas}x: a parcela não sai.`
                          : 'Com a taxa da maquininha padrão: a loja recebe o preço da etiqueta.'}
                    </p>
                  </div>
                ) : (
                  <input type="hidden" name="parcelas" value={parcelasValidas ? parcelas : 10} />
                )}
              </div>
              {campos.includes('logo') && !logo ? <p className="aviso">A loja ainda não tem logo: envie abaixo para ela sair na etiqueta.</p> : null}
            </fieldset>
            {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
            {estado.ok ? <p className="aviso-ok" role="status">{estado.ok}</p> : null}
            {!podeEditar ? <p className="discreto">Só quem configura a loja muda os modelos. Você pode imprimir com eles.</p> : null}
          </Formulario>
          {painelLogo}
        </section>

        <section className="painel previa-etiqueta" aria-labelledby="t-previa">
          <h2 id="t-previa">Prévia</h2>
          <div className="fundo-previa">
            <div className="moldura-previa" style={{ width: `${LARGURA_PREVIA}px`, height: `${Math.round(medida.altura * PX_POR_MM * escala)}px` }} aria-label={`Prévia da etiqueta ${nome || 'sem nome'}, ${medida.rotulo}`} role="img">
              <div className="escala-previa" style={{ transform: `scale(${escala})` }}>
                <Etiqueta c={conteudo} campos={campos} tamanho={tamanho} logo={logo} />
              </div>
            </div>
          </div>
          {tabelaModelos}
        </section>
      </div>
    </>
  );
}
