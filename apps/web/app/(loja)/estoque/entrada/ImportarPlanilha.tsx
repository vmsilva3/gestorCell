'use client';

import { useMemo, useState } from 'react';
import {
  CAMPOS_APARELHO, ROTULO_CAMPO, mapaParaSalvar, montarLinhas, prepararCatalogo, separarCabecalho, sugerirColunas,
  type CampoAparelho, type LinhaImportada, type Leitura, type MapaColunas, type MapaSalvo, type ModeloCatalogo,
} from '@/lib/importacao/aparelhos.ts';
import { salvarMapaAparelhosAcao } from '@/lib/importacao/acoes.ts';
import { lerArquivo, lerTexto, PlanilhaIlegivel } from '@/lib/importacao/tabela.ts';
import { nomeAparelho } from '@/lib/formato.ts';
import { CadastrarModelo } from './CadastrarModelo.tsx';

interface Props {
  modelos: ModeloCatalogo[];
  mapaSalvo: MapaSalvo | null;
  /** O id do <datalist> de modelos que o formulário já tem. */
  listaModelos: string;
  onAdicionar: (linhas: LinhaImportada[]) => void;
  /** Marcas para cadastrar o modelo que falta no catálogo. */
  marcas: string[];
  /** Modelo novo cadastrado aqui: entra na lista do formulário também. */
  onModeloNovo: (m: ModeloCatalogo) => void;
  abertoInicial?: boolean;
}

/** Planilha do fornecedor → linhas da entrada. Ninguém grava nada aqui: as linhas vão para o formulário, que confere e salva. */
export function ImportarPlanilha({ modelos, mapaSalvo, listaModelos, onAdicionar, marcas, onModeloNovo, abertoInicial = false }: Props) {
  const [cadastrando, setCadastrando] = useState<string | null>(null);
  const [aberto, setAberto] = useState(abertoInicial);
  const [leitura, setLeitura] = useState<Leitura | null>(null);
  const [mapa, setMapa] = useState<MapaColunas | null>(null);
  const [escolhas, setEscolhas] = useState<Record<string, string>>({});
  const [digitado, setDigitado] = useState<Record<string, string>>({});
  const [colado, setColado] = useState('');
  const [erro, setErro] = useState('');
  const [lendo, setLendo] = useState(false);

  const catalogo = useMemo(() => prepararCatalogo(modelos), [modelos]);
  const porRotulo = useMemo(() => {
    const m = new Map<string, string>();
    for (const x of modelos) m.set(nomeAparelho({ nome: x.nome, capacidade_gb: x.capacidadeGb, cor: x.cor }).toLowerCase(), x.id);
    return m;
  }, [modelos]);
  const rotuloDe = useMemo(() => new Map(modelos.map((x) => [x.id, nomeAparelho({ nome: x.nome, capacidade_gb: x.capacidadeGb, cor: x.cor })])), [modelos]);

  const memoria = useMemo(() => ({ ...(mapaSalvo?.modelos ?? {}), ...escolhas }), [mapaSalvo, escolhas]);
  const resultado = useMemo(() => (leitura && mapa ? montarLinhas(leitura, mapa, catalogo, memoria) : null), [leitura, mapa, catalogo, memoria]);
  // Textos a perguntar: os que nem o catálogo nem o mapa salvo resolvem (continuam na tela depois de escolhidos).
  const perguntar = useMemo(
    () => (leitura && mapa ? montarLinhas(leitura, mapa, catalogo, mapaSalvo?.modelos ?? {}).semModelo : []),
    [leitura, mapa, catalogo, mapaSalvo]);

  function comecar(t: string[][]) {
    if (t.length === 0) { setErro('A planilha está vazia.'); return; }
    const l = separarCabecalho(t);
    if (l.dados.length === 0) { setErro('Achei só o cabeçalho, sem aparelhos embaixo.'); return; }
    setErro('');
    setLeitura(l);
    setMapa(sugerirColunas(l, mapaSalvo));
    setEscolhas({});
    setDigitado({});
  }

  async function escolherArquivo(arquivo: File | undefined) {
    if (!arquivo) return;
    if (arquivo.size > 5 * 1024 * 1024) { setErro('Arquivo maior que 5 MB. Deixe só a aba dos aparelhos ou exporte como .csv.'); return; }
    setLendo(true);
    try {
      comecar(await lerArquivo(arquivo.name, new Uint8Array(await arquivo.arrayBuffer())));
    } catch (e) {
      setErro(e instanceof PlanilhaIlegivel && e.message.length > 30 ? e.message : 'Não consegui ler este arquivo. Salve como .xlsx ou .csv e tente de novo.');
    } finally {
      setLendo(false);
    }
  }

  function escolherModelo(chave: string, texto: string) {
    setDigitado((x) => ({ ...x, [chave]: texto }));
    const id = porRotulo.get(texto.trim().toLowerCase());
    setEscolhas((x) => {
      const c = { ...x };
      if (id) c[chave] = id; else delete c[chave];
      return c;
    });
  }

  function recomecar() {
    setLeitura(null); setMapa(null); setColado(''); setErro('');
  }

  function adicionar() {
    if (!leitura || !mapa || !resultado || resultado.linhas.length === 0) return;
    onAdicionar(resultado.linhas);
    // lembra as colunas e os modelos escolhidos para a próxima planilha (falhar aqui não atrapalha a entrada)
    void salvarMapaAparelhosAcao({ colunas: mapaParaSalvar(leitura, mapa), modelos: escolhas }).catch(() => undefined);
    recomecar();
    setAberto(false);
  }

  // sem coluna de IMEI nem de série, todas entram com IMEI pendente: só precisa do modelo
  const semId = mapa ? mapa.imei === null && mapa.serial === null && mapa.modelo === null : false;

  return (
    <div className="importar-planilha">
      <button type="button" className="botao-neutro botao-pequeno" aria-expanded={aberto} aria-controls="painel-importar"
        onClick={() => setAberto((x) => !x)}>
        {aberto ? 'Fechar importação' : 'Importar de uma planilha (Excel ou CSV)'}
      </button>
      {aberto ? (
        <div id="painel-importar" className="painel-importar">
          {!leitura ? (
            <>
              <div className="campo">
                <label htmlFor="arquivo-planilha">Arquivo da planilha (.xlsx ou .csv)</label>
                <input id="arquivo-planilha" type="file" disabled={lendo}
                  accept=".xlsx,.csv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                  onChange={(e) => { void escolherArquivo(e.target.files?.[0]); e.target.value = ''; }} />
                <p className="ajuda">Use a planilha do fornecedor como veio: você indica qual coluna é o quê e o sistema lembra na próxima.</p>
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
            </>
          ) : (
            <>
              <h3 className="titulo-secao">Qual coluna é o quê</h3>
              <p className="ajuda">
                {leitura.linhaCabecalho >= 0 ? `Cabeçalho na linha ${leitura.linhaCabecalho + 1}. ` : 'Planilha sem cabeçalho. '}
                {leitura.dados.length} {leitura.dados.length === 1 ? 'linha' : 'linhas'} com dados.
              </p>
              <div className="grade-campos grade-mapa">
                {CAMPOS_APARELHO.map((campo: CampoAparelho) => (
                  <div className="campo" key={campo}>
                    <label htmlFor={`coluna-${campo}`}><span className="visualmente-oculto">Coluna da planilha: </span>{ROTULO_CAMPO[campo]}</label>
                    <select id={`coluna-${campo}`} value={mapa?.[campo] ?? ''}
                      onChange={(e) => setMapa((m) => (m ? { ...m, [campo]: e.target.value === '' ? null : Number(e.target.value) } : m))}>
                      <option value="">— não tem —</option>
                      {leitura.cabecalhos.map((c, i) => <option key={i} value={i}>{c}</option>)}
                    </select>
                  </div>
                ))}
              </div>
              {semId ? <p className="erro" role="alert">Indique a coluna do IMEI, do número de série ou do modelo.</p> : null}
              {mapa?.custo === null ? <p className="ajuda">Sem coluna de custo: preencha o custo de cada aparelho no formulário.</p> : null}

              {perguntar.length > 0 ? (
                <fieldset className="campo modelos-planilha">
                  <legend>Modelos que não achei no catálogo</legend>
                  <p className="ajuda">Escolha uma vez: na próxima planilha com o mesmo texto, o sistema já sabe.</p>
                  {perguntar.map((s, i) => (
                    <div className="campo" key={s.chave}>
                      <label htmlFor={`modelo-planilha-${i}`}>“{s.texto}” ({s.linhas} {s.linhas === 1 ? 'aparelho' : 'aparelhos'})</label>
                      <input id={`modelo-planilha-${i}`} list={listaModelos} autoComplete="off" value={digitado[s.chave] ?? ''}
                        onChange={(e) => escolherModelo(s.chave, e.target.value)} placeholder="Comece a digitar: iPhone 13…"
                        aria-describedby={`modelo-planilha-ajuda-${i}`} />
                      <p id={`modelo-planilha-ajuda-${i}`} className="ajuda">
                        {escolhas[s.chave] ? 'Escolhido.' : (
                          <>Escolha um modelo da lista ou <button type="button" className="link-botao link-acao" onClick={() => setCadastrando(s.chave)}>cadastre “{s.texto}” como modelo novo</button>.</>
                        )}
                      </p>
                      {cadastrando === s.chave ? (
                        <CadastrarModelo texto={s.texto} marcas={marcas} aoCancelar={() => setCadastrando(null)}
                          aoCadastrar={(m) => {
                            onModeloNovo(m);
                            setEscolhas((x) => ({ ...x, [s.chave]: m.id }));
                            setDigitado((x) => ({ ...x, [s.chave]: nomeAparelho({ nome: m.nome, capacidade_gb: m.capacidadeGb, cor: m.cor }) }));
                            setCadastrando(null);
                          }} />
                      ) : null}
                    </div>
                  ))}
                </fieldset>
              ) : null}

              {resultado ? (
                <div className="previa-importacao">
                  <p className="forte" role="status">
                    {resultado.linhas.length} {resultado.linhas.length === 1 ? 'aparelho pronto' : 'aparelhos prontos'} para a entrada
                    {resultado.semModelo.length > 0 ? `, ${resultado.semModelo.reduce((n, s) => n + s.linhas, 0)} ainda sem modelo` : ''}.
                  </p>
                  {resultado.repetidas.length > 0 ? <p className="ajuda">IMEI repetido na planilha (fica só o primeiro): linha {resultado.repetidas.join(', ')}.</p> : null}
                  {resultado.pendentes.length > 0 ? <p className="aviso">{resultado.pendentes.length} {resultado.pendentes.length === 1 ? 'aparelho está' : 'aparelhos estão'} sem IMEI na planilha: {resultado.pendentes.length === 1 ? 'entra' : 'entram'} com <strong>IMEI pendente</strong>, e o sistema pede o IMEI na hora de vender.</p> : null}
                  {resultado.semIdentificacao.length > 0 ? <p className="ajuda">Sem IMEI e sem modelo reconhecido, ficam de fora: linha {resultado.semIdentificacao.slice(0, 10).join(', ')}{resultado.semIdentificacao.length > 10 ? '…' : ''}.</p> : null}
                  {resultado.cortadas > 0 ? <p className="erro">Uma entrada leva até 500 aparelhos: {resultado.cortadas} ficaram de fora. Importe o resto numa segunda entrada.</p> : null}
                  {resultado.linhas.length > 0 ? (
                    <div className="tabela-rolavel">
                      <table className="tabela">
                        <thead><tr><th scope="col">Linha</th><th scope="col">Modelo</th><th scope="col">IMEI ou série</th><th scope="col" className="direita">Custo</th></tr></thead>
                        <tbody>
                          {resultado.linhas.slice(0, 5).map((l) => (
                            <tr key={l.origem}>
                              <td data-rotulo="Linha" className="numero discreto">{l.origem}</td>
                              <td data-rotulo="Modelo">{l.linha.modeloId ? rotuloDe.get(l.linha.modeloId) : <span className="texto-alerta">{l.textoModelo || 'sem modelo'}</span>}</td>
                              <td data-rotulo="IMEI ou série" className="numero">{l.linha.imei || l.linha.serial || <span className="selo-pendente">IMEI pendente</span>}</td>
                              <td data-rotulo="Custo" className="direita numero">{l.linha.custo || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {resultado.linhas.length > 5 ? <p className="ajuda">e mais {resultado.linhas.length - 5}.</p> : null}
                    </div>
                  ) : null}
                </div>
              ) : null}

              <div className="linha-acao">
                <button type="button" className="botao-principal botao-pequeno" disabled={semId || !resultado || resultado.linhas.length === 0} onClick={adicionar}>
                  Adicionar {resultado?.linhas.length ?? 0} {resultado?.linhas.length === 1 ? 'aparelho' : 'aparelhos'} à entrada
                </button>
                <button type="button" className="link-botao" onClick={recomecar}>Escolher outra planilha</button>
              </div>
            </>
          )}
          {erro ? <p className="erro" role="alert">{erro}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
