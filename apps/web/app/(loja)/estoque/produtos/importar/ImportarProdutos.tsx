'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { formatarReais, ROTULO_CATEGORIA } from '@gestorcell/core';
import { importarProdutosAcao, type RespostaImportacaoProdutos } from '@/lib/importacao/acoes.ts';
import type { Leitura } from '@/lib/importacao/colunas.ts';
import {
  CAMPOS_PRODUTO, ROTULO_CAMPO_PRODUTO, mapaParaSalvarProdutos, montarProdutos, separarCabecalhoProdutos, sugerirColunasProdutos,
  type CampoProduto, type MapaColunasProduto,
} from '@/lib/importacao/produtos.ts';
import { lerArquivo, lerTexto, PlanilhaIlegivel } from '@/lib/importacao/tabela.ts';

export function ImportarProdutos({ colunasSalvas }: { colunasSalvas: Partial<Record<CampoProduto, string>> | null }) {
  const [leitura, setLeitura] = useState<Leitura | null>(null);
  const [mapa, setMapa] = useState<MapaColunasProduto | null>(null);
  const [colado, setColado] = useState('');
  const [erro, setErro] = useState('');
  const [lendo, setLendo] = useState(false);
  const [resposta, setResposta] = useState<RespostaImportacaoProdutos | null>(null);
  const [gravando, iniciar] = useTransition();

  const resultado = useMemo(() => (leitura && mapa ? montarProdutos(leitura, mapa) : null), [leitura, mapa]);

  function comecar(t: string[][]) {
    setResposta(null);
    if (t.length === 0) { setErro('A planilha está vazia.'); return; }
    const l = separarCabecalhoProdutos(t);
    if (l.dados.length === 0) { setErro('Achei só o cabeçalho, sem produtos embaixo.'); return; }
    setErro('');
    setLeitura(l);
    setMapa(sugerirColunasProdutos(l, colunasSalvas));
  }

  async function escolherArquivo(arquivo: File | undefined) {
    if (!arquivo) return;
    if (arquivo.size > 5 * 1024 * 1024) { setErro('Arquivo maior que 5 MB. Deixe só a aba dos produtos ou exporte como .csv.'); return; }
    setLendo(true);
    try {
      comecar(await lerArquivo(arquivo.name, new Uint8Array(await arquivo.arrayBuffer())));
    } catch (e) {
      setErro(e instanceof PlanilhaIlegivel && e.message.length > 30 ? e.message : 'Não consegui ler este arquivo. Salve como .xlsx ou .csv e tente de novo.');
    } finally {
      setLendo(false);
    }
  }

  function recomecar() {
    setLeitura(null); setMapa(null); setColado(''); setErro('');
  }

  function importar() {
    if (!leitura || !mapa || !resultado) return;
    const linhas = resultado.linhas;
    const colunas = mapaParaSalvarProdutos(leitura, mapa);
    iniciar(async () => {
      try {
        const r = await importarProdutosAcao(linhas, colunas);
        setResposta(r);
        if (r.ok) recomecar();
      } catch {
        setResposta({ ok: false, erro: 'Não foi possível importar agora. Tente de novo em instantes.' });
      }
    });
  }

  const semNome = mapa ? mapa.nome === null : false;
  const problemasServidor = resposta && !resposta.ok ? resposta.problemas ?? [] : [];
  const problemas = [...(resultado?.problemas ?? []), ...problemasServidor];

  return (
    <section className="painel" aria-labelledby="t-importar">
      <h2 id="t-importar">Planilha</h2>
      {resposta?.ok ? (
        <div className="aviso-ok" role="status">
          <p className="forte">Importação concluída.</p>
          <p>
            {resposta.criados} {resposta.criados === 1 ? 'produto novo cadastrado' : 'produtos novos cadastrados'}
            {resposta.comEntrada > 0 ? `, ${resposta.comEntrada} já ${resposta.comEntrada === 1 ? 'existia e recebeu' : 'existiam e receberam'} entrada` : ''}
            {resposta.semMudanca > 0 ? `, ${resposta.semMudanca} já ${resposta.semMudanca === 1 ? 'existia' : 'existiam'} sem quantidade (sem mudança)` : ''}.
          </p>
          <Link href="/estoque/produtos">Ver acessórios e peças</Link>
        </div>
      ) : null}

      {!leitura ? (
        <div className="painel-importar">
          <div className="campo">
            <label htmlFor="arquivo-planilha">Arquivo da planilha (.xlsx ou .csv)</label>
            <input id="arquivo-planilha" type="file" disabled={lendo}
              accept=".xlsx,.csv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
              onChange={(e) => { void escolherArquivo(e.target.files?.[0]); e.target.value = ''; }} />
            <p className="ajuda">Precisa de pelo menos o nome. Com quantidade, precisa também do custo de cada unidade.</p>
          </div>
          <div className="campo">
            <label htmlFor="planilha-colada">Ou cole as células copiadas da planilha</label>
            <textarea id="planilha-colada" rows={3} value={colado} onChange={(e) => setColado(e.target.value)}
              placeholder="Selecione as linhas no Excel ou no Google Planilhas, copie e cole aqui (com o cabeçalho)" />
            <button type="button" className="botao-neutro botao-pequeno" disabled={!colado.trim()} onClick={() => comecar(lerTexto(colado))}>
              Ler células coladas
            </button>
          </div>
          {lendo ? <p className="ajuda" role="status">Lendo a planilha…</p> : null}
        </div>
      ) : (
        <div className="painel-importar">
          <h3 className="titulo-secao">Qual coluna é o quê</h3>
          <p className="ajuda">
            {leitura.linhaCabecalho >= 0 ? `Cabeçalho na linha ${leitura.linhaCabecalho + 1}. ` : 'Planilha sem cabeçalho. '}
            {leitura.dados.length} {leitura.dados.length === 1 ? 'linha' : 'linhas'} com dados.
          </p>
          <div className="grade-campos grade-mapa">
            {CAMPOS_PRODUTO.map((campo) => (
              <div className="campo" key={campo}>
                <label htmlFor={`coluna-${campo}`}><span className="visualmente-oculto">Coluna da planilha: </span>{ROTULO_CAMPO_PRODUTO[campo]}</label>
                <select id={`coluna-${campo}`} value={mapa?.[campo] ?? ''}
                  onChange={(e) => { setResposta(null); setMapa((m) => (m ? { ...m, [campo]: e.target.value === '' ? null : Number(e.target.value) } : m)); }}>
                  <option value="">— não tem —</option>
                  {leitura.cabecalhos.map((c, i) => <option key={i} value={i}>{c}</option>)}
                </select>
              </div>
            ))}
          </div>
          {semNome ? <p className="erro" role="alert">Indique a coluna do nome do produto.</p> : null}

          {resultado && !semNome ? (
            <div className="previa-importacao">
              <p className="forte" role="status">
                {resultado.prontos.length} {resultado.prontos.length === 1 ? 'produto pronto' : 'produtos prontos'}
                {problemas.length > 0 ? `, ${problemas.length} ${problemas.length === 1 ? 'linha precisa' : 'linhas precisam'} de correção` : ''}.
              </p>
              {resultado.cortadas > 0 ? <p className="erro">Uma importação leva até 1.000 linhas: {resultado.cortadas} ficaram de fora. Importe o resto depois.</p> : null}
              {problemas.length > 0 ? (
                <div className="aviso-erro" role="alert">
                  <p>Corrija na planilha e escolha de novo (ou troque a coluna acima). Nada é gravado enquanto houver linha com problema.</p>
                  <ul>
                    {problemas.slice(0, 30).map((p, i) => <li key={i}>Linha {p.origem}: {p.mensagem}</li>)}
                  </ul>
                  {problemas.length > 30 ? <p>e mais {problemas.length - 30}.</p> : null}
                </div>
              ) : null}
              {resultado.prontos.length > 0 ? (
                <div className="tabela-rolavel">
                  <table className="tabela">
                    <thead><tr><th scope="col">Linha</th><th scope="col">Produto</th><th scope="col">Código</th><th scope="col" className="direita">Qtd.</th><th scope="col" className="direita">Custo</th><th scope="col" className="direita">Preço</th></tr></thead>
                    <tbody>
                      {resultado.prontos.slice(0, 8).map((p) => (
                        <tr key={p.origem}>
                          <td data-rotulo="Linha" className="numero discreto">{p.origem}</td>
                          <td data-rotulo="Produto" className="forte">{p.dados.nome} <span className="discreto">({ROTULO_CATEGORIA[p.dados.categoria]})</span></td>
                          <td data-rotulo="Código" className="numero">{p.dados.codigoBarras ?? '—'}</td>
                          <td data-rotulo="Qtd." className="direita numero">{p.entrada?.quantidade ?? '—'}</td>
                          <td data-rotulo="Custo" className="direita numero">{p.entrada ? formatarReais(p.entrada.custo) : '—'}</td>
                          <td data-rotulo="Preço" className="direita numero">{p.dados.preco !== null ? formatarReais(p.dados.preco) : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {resultado.prontos.length > 8 ? <p className="ajuda">e mais {resultado.prontos.length - 8}.</p> : null}
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="linha-acao">
            <button type="button" className="botao-principal botao-pequeno" onClick={importar}
              disabled={gravando || semNome || !resultado || resultado.prontos.length === 0 || problemas.length > 0}>
              {gravando ? 'Importando…' : `Importar ${resultado?.prontos.length ?? 0} ${resultado?.prontos.length === 1 ? 'produto' : 'produtos'}`}
            </button>
            <button type="button" className="link-botao" onClick={recomecar} disabled={gravando}>Escolher outra planilha</button>
          </div>
        </div>
      )}
      {erro ? <p className="erro" role="alert">{erro}</p> : null}
      {resposta && !resposta.ok && resposta.erro ? <p className="erro" role="alert">{resposta.erro}</p> : null}
    </section>
  );
}
