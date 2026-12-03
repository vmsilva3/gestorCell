'use client';

import { useActionState, useMemo, useState } from 'react';
import Link from 'next/link';
import { formatarReais, type ProblemaLinha } from '@gestorcell/core';
import { salvarEntradaAcao, type EstadoEntrada } from '@/lib/entrada/acoes.ts';
import { montarEntrada, separarImeis, type DadosFormulario, type LinhaFormulario } from '@/lib/entrada/formulario.ts';
import type { OpcoesFormulario } from '@/lib/entrada/salvar.ts';
import { nomeAparelho } from '@/lib/formato.ts';
import type { LinhaImportada, MapaSalvo } from '@/lib/importacao/aparelhos.ts';
import { ImportarPlanilha } from './ImportarPlanilha.tsx';
import { CadastrarModelo } from './CadastrarModelo.tsx';

/** 2026-12-05 → 05/12 */
const dataCurta = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

const linhaVazia = (imei = ''): LinhaFormulario => ({ modeloId: '', imei, serial: '', condicao: 'seminovo', bateria: '', custo: '', preco: '' });

interface Props {
  opcoes: Pick<OpcoesFormulario, 'fornecedores' | 'modelos' | 'marcas'>;
  hoje: string;
  mapaPlanilha: MapaSalvo | null;
  /** Veio pelo "Importar planilha" do Estoque: abre o importador. */
  abrirImportar?: boolean;
}

export function FormularioEntrada({ opcoes, hoje, mapaPlanilha, abrirImportar = false }: Props) {
  const [estado, acao, enviando] = useActionState<EstadoEntrada, FormData>(salvarEntradaAcao, {});
  const [d, setD] = useState<Omit<DadosFormulario, 'itens'>>({
    tipo: 'compra', fornecedorId: '', fornecedorNovo: '', data: hoje, moeda: 'BRL', cotacao: '', custosExtras: '',
    margem: '20', statusInicial: 'disponivel', pagamento: 'agora', vencimento: '', observacao: '', imeiPendente: '',
  });
  const [itens, setItens] = useState<LinhaFormulario[]>([linhaVazia()]);
  const [colados, setColados] = useState('');
  const [nomeFornecedor, setNomeFornecedor] = useState('');
  // catálogo + modelos da loja; o cadastrado agora entra na lista na hora
  const [modelos, setModelos] = useState(opcoes.modelos);
  const [cadastrando, setCadastrando] = useState<number | null>(null);
  // linhas em que a pessoa pediu o campo do nº de série (aparelho sem IMEI)
  const [comSerial, setComSerial] = useState<Set<number>>(new Set());
  const [imprimirEtiquetas, setImprimirEtiquetas] = useState(false);

  // Rótulo do catálogo ↔ id (a lista de sugestões mostra o nome, o banco quer o id)
  const rotulos = useMemo(() => {
    const porId = new Map<string, string>();
    const porRotulo = new Map<string, string>();
    for (const m of modelos) {
      const r = nomeAparelho({ nome: m.nome, capacidade_gb: m.capacidadeGb, cor: m.cor });
      porId.set(m.id, r);
      porRotulo.set(r.toLowerCase(), m.id);
    }
    return { porId, porRotulo };
  }, [modelos]);
  const [textoModelo, setTextoModelo] = useState<string[]>(['']);

  const dados: DadosFormulario = { ...d, itens };
  const previa = useMemo(() => montarEntrada(dados, hoje), [JSON.stringify(dados), hoje]); // eslint-disable-line react-hooks/exhaustive-deps

  const calculada = previa.ok ? previa.entrada.calculada : null;

  // Problemas do servidor valem para o formulário como foi enviado; ao mudar
  // qualquer campo eles somem (as linhas podem ter mudado de posição).
  const [enviadoComo, setEnviadoComo] = useState('');
  const formularioAtual = JSON.stringify(dados);
  const valeRespostaServidor = enviadoComo === formularioAtual;
  const problemasServidor = valeRespostaServidor ? (estado.problemas ?? []) : [];
  const erroGeralServidor = valeRespostaServidor ? estado.erroGeral : undefined;
  const problema = (linha: number, ...campos: string[]): ProblemaLinha | undefined =>
    problemasServidor.find((p) => p.linha === linha && campos.includes(p.campo));

  const muda = <K extends keyof typeof d>(k: K, v: (typeof d)[K]) => setD((x) => ({ ...x, [k]: v }));
  const mudaLinha = (i: number, k: keyof LinhaFormulario, v: string) =>
    setItens((xs) => xs.map((x, n) => (n === i ? { ...x, [k]: v } : x)));

  function escolherFornecedor(nome: string) {
    setNomeFornecedor(nome);
    const achado = opcoes.fornecedores.find((f) => f.nome.toLowerCase() === nome.trim().toLowerCase());
    setD((x) => ({ ...x, fornecedorId: achado?.id ?? '', fornecedorNovo: achado ? '' : nome }));
  }

  function escolherModelo(i: number, texto: string) {
    setTextoModelo((xs) => { const c = [...xs]; c[i] = texto; return c; });
    mudaLinha(i, 'modeloId', rotulos.porRotulo.get(texto.trim().toLowerCase()) ?? '');
  }

  function adicionarColados() {
    const lista = separarImeis(colados);
    if (lista.length === 0) return;
    const ultimo = itens[itens.length - 1];
    const modeloBase = ultimo?.modeloId ?? '';
    // Linha só com modelo e condição é "molde": os IMEIs colados a substituem.
    const base = itens.filter((x) => x.imei.trim() || x.serial.trim() || x.custo.trim() || x.preco.trim() || x.bateria.trim());
    const novas = lista.map((imei) => ({ ...linhaVazia(imei), modeloId: modeloBase, condicao: ultimo?.condicao ?? 'seminovo' }));
    setItens([...base, ...novas]);
    setTextoModelo([...textoModelo.slice(0, base.length), ...novas.map(() => (modeloBase ? rotulos.porId.get(modeloBase) ?? '' : ''))]);
    setColados('');
  }

  // Linhas vindas da planilha entram depois das que já têm algo preenchido.
  function adicionarImportados(novas: LinhaImportada[]) {
    const preenchida = (x: LinhaFormulario) => Boolean(x.modeloId || x.imei.trim() || x.serial.trim() || x.custo.trim() || x.preco.trim() || x.bateria.trim());
    const manter = itens.map((x, i) => [x, textoModelo[i] ?? ''] as const).filter(([x]) => preenchida(x));
    setItens([...manter.map(([x]) => x), ...novas.map((n) => n.linha)]);
    setTextoModelo([...manter.map(([, t]) => t), ...novas.map((n) => (n.linha.modeloId ? rotulos.porId.get(n.linha.modeloId) ?? '' : n.textoModelo))]);
    // veio aparelho sem IMEI da planilha: já marca o "IMEI pendente"
    if (novas.some((n) => !n.linha.imei.trim() && !n.linha.serial.trim())) muda('imeiPendente', 'sim');
  }

  function removerLinha(i: number) {
    setItens((xs) => (xs.length === 1 ? [linhaVazia()] : xs.filter((_, n) => n !== i)));
    setComSerial((s) => new Set([...s].filter((n) => n !== i).map((n) => (n > i ? n - 1 : n))));
    setTextoModelo((xs) => (xs.length === 1 ? [''] : xs.filter((_, n) => n !== i)));
  }

  const geral = (campo: string) => problemasServidor.find((p) => p.linha === 0 && p.campo === campo)?.mensagem;
  const moedaCusto = d.moeda === 'USD' ? 'US$' : 'R$';

  return (
    <form action={acao} className="entrada" noValidate onSubmit={() => setEnviadoComo(formularioAtual)}>
      <input type="hidden" name="dados" value={formularioAtual} />
      <div className="entrada-principal">
        <section className="painel" aria-labelledby="t-origem">
          <h2 id="t-origem">De onde vêm os aparelhos</h2>
          <div role="radiogroup" aria-label="Tipo de entrada" className="filtros-situacao">
            {([['compra', 'Compra de fornecedor'], ['ajuste', 'Estoque que já tenho']] as const).map(([v, r]) => (
              <button key={v} type="button" role="radio" aria-checked={d.tipo === v} className="pilula"
                onClick={() => muda('tipo', v)}>{r}</button>
            ))}
          </div>
          <div className="grade-campos">
            {d.tipo === 'compra' ? (
              <div className="campo">
                <label htmlFor="fornecedor">Fornecedor</label>
                <input id="fornecedor" list="lista-fornecedores" value={nomeFornecedor} autoComplete="off" maxLength={160}
                  onChange={(e) => escolherFornecedor(e.target.value)} aria-describedby="fornecedor-ajuda"
                  aria-invalid={geral('fornecedor') ? true : undefined} />
                <datalist id="lista-fornecedores">{opcoes.fornecedores.map((f) => <option key={f.id} value={f.nome} />)}</datalist>
                <p id="fornecedor-ajuda" className="ajuda">{d.fornecedorId ? 'Fornecedor já cadastrado.' : nomeFornecedor.trim() ? 'Novo: será cadastrado ao salvar.' : 'Escolha da lista ou digite um novo.'}</p>
                {geral('fornecedor') ? <p className="erro">{geral('fornecedor')}</p> : null}
              </div>
            ) : null}
            <div className="campo">
              <label htmlFor="data">Data</label>
              <input id="data" type="date" value={d.data} max={hoje} onChange={(e) => muda('data', e.target.value)} aria-invalid={geral('data') ? true : undefined} />
              {geral('data') ? <p className="erro">{geral('data')}</p> : null}
            </div>
            <div className="campo">
              <label htmlFor="moeda">Moeda do custo</label>
              <select id="moeda" value={d.moeda} onChange={(e) => muda('moeda', e.target.value)}>
                <option value="BRL">Real (R$)</option>
                <option value="USD">Dólar (US$) × cotação</option>
              </select>
            </div>
            {d.moeda === 'USD' ? (
              <div className="campo">
                <label htmlFor="cotacao">Cotação do dólar (R$)</label>
                <input id="cotacao" inputMode="decimal" placeholder="5,4321" value={d.cotacao} onChange={(e) => muda('cotacao', e.target.value)}
                  aria-invalid={geral('cotacao') ? true : undefined} />
                {geral('cotacao') ? <p className="erro">{geral('cotacao')}</p> : null}
              </div>
            ) : null}
            <div className="campo">
              <label htmlFor="extras">Frete e outros custos (R$)</label>
              <input id="extras" inputMode="decimal" placeholder="0,00" value={d.custosExtras} onChange={(e) => muda('custosExtras', e.target.value)} aria-describedby="extras-ajuda" />
              <p id="extras-ajuda" className="ajuda">Dividido entre os aparelhos pelo custo.</p>
            </div>
            <div className="campo">
              <label htmlFor="margem">Margem para sugerir preço (%)</label>
              <input id="margem" inputMode="decimal" value={d.margem} onChange={(e) => muda('margem', e.target.value)} aria-invalid={geral('margem') ? true : undefined} />
              {geral('margem') ? <p className="erro">{geral('margem')}</p> : null}
            </div>
          </div>
        </section>

        <section className="painel" aria-labelledby="t-aparelhos">
          <h2 id="t-aparelhos">Aparelhos</h2>
          <ImportarPlanilha modelos={modelos} mapaSalvo={mapaPlanilha} listaModelos="lista-modelos" onAdicionar={adicionarImportados} abertoInicial={abrirImportar}
            marcas={opcoes.marcas} onModeloNovo={(m) => setModelos((xs) => (xs.some((x) => x.id === m.id) ? xs : [...xs, m]))} />
          <div className="campo">
            <label htmlFor="colados">Bipe, digite ou cole vários IMEIs</label>
            <div className="linha-colados">
              <textarea id="colados" rows={2} value={colados} onChange={(e) => setColados(e.target.value)}
                placeholder="Um por linha, ou separados por vírgula" />
              <button type="button" className="botao-neutro botao-pequeno" onClick={adicionarColados}>Adicionar</button>
            </div>
            <p className="ajuda">Cada IMEI vira uma linha com o modelo e a condição da última linha.</p>
          </div>
          <datalist id="lista-modelos">{modelos.map((m) => <option key={m.id} value={rotulos.porId.get(m.id)} />)}</datalist>
          <div className="tabela-rolavel">
            <table className="tabela tabela-entrada">
              <thead>
                <tr>
                  <th scope="col"><span className="visualmente-oculto">Aparelho</span></th>
                  <th scope="col">Modelo (catálogo)</th>
                  <th scope="col">IMEI</th>
                  <th scope="col">Condição</th>
                  <th scope="col">Bateria</th>
                  <th scope="col" className="direita">Custo</th>
                  <th scope="col" className="direita">Frete rateado</th>
                  <th scope="col" className="direita">Preço de venda</th>
                  <th scope="col"><span className="visualmente-oculto">Remover</span></th>
                </tr>
              </thead>
              <tbody>
                {itens.map((l, i) => {
                  const n = i + 1;
                  const calc = calculada?.itens[i];
                  const erroId = problema(n, 'imei1', 'serial');
                  const erroModelo = problema(n, 'modeloId');
                  const erroCusto = problema(n, 'custo');
                  const erroPreco = problema(n, 'precoVenda');
                  const erroBateria = problema(n, 'bateria');
                  const verSerial = comSerial.has(i) || Boolean(l.serial);
                  return (
                    <tr key={i}>
                      <td data-rotulo="Aparelho" className="numero discreto cel-num">{n}</td>
                      <td data-rotulo="Modelo (catálogo)" className="cel-modelo">
                        <input id={`modelo-${i}`} list="lista-modelos" autoComplete="off" value={textoModelo[i] ?? ''}
                          aria-label={`Modelo (catálogo) do aparelho ${n}`}
                          onChange={(e) => escolherModelo(i, e.target.value)} aria-invalid={erroModelo ? true : undefined}
                          placeholder="Comece a digitar: iPhone 13…" />
                        {erroModelo ? <p className="erro">{erroModelo.mensagem}</p> : (textoModelo[i] && !l.modeloId ? (
                          <p className="ajuda">Escolha um modelo da lista ou <button type="button" className="link-botao link-acao" onClick={() => setCadastrando(i)}>cadastre “{textoModelo[i]}” como modelo novo</button>.</p>
                        ) : null)}
                        {cadastrando === i ? (
                          <CadastrarModelo texto={textoModelo[i] ?? ''} marcas={opcoes.marcas} aoCancelar={() => setCadastrando(null)}
                            aoCadastrar={(m) => {
                              setModelos((xs) => (xs.some((x) => x.id === m.id) ? xs : [...xs, m]));
                              const r = nomeAparelho({ nome: m.nome, capacidade_gb: m.capacidadeGb, cor: m.cor });
                              setTextoModelo((xs) => { const c = [...xs]; c[i] = r; return c; });
                              mudaLinha(i, 'modeloId', m.id);
                              setCadastrando(null);
                            }} />
                        ) : null}
                      </td>
                      <td data-rotulo="IMEI" className="cel-imei">
                        <input id={`imei-${i}`} inputMode="numeric" autoComplete="off" value={l.imei} onChange={(e) => mudaLinha(i, 'imei', e.target.value)}
                          aria-label={`IMEI do aparelho ${n}`} aria-invalid={erroId ? true : undefined} className="numero" />
                        {verSerial ? (
                          <input id={`serial-${i}`} autoComplete="off" value={l.serial} onChange={(e) => mudaLinha(i, 'serial', e.target.value)}
                            aria-label={`Nº de série do aparelho ${n} (sem IMEI)`} placeholder="Nº de série" className="campo-serial" />
                        ) : (
                          <button type="button" className="link-botao link-acao link-serial" onClick={() => setComSerial((s) => new Set(s).add(i))}>
                            Sem IMEI? Nº de série
                          </button>
                        )}
                        {erroId ? <p className="erro">{erroId.mensagem}</p> : null}
                      </td>
                      <td data-rotulo="Condição">
                        <select id={`condicao-${i}`} aria-label={`Condição do aparelho ${n}`} value={l.condicao} onChange={(e) => mudaLinha(i, 'condicao', e.target.value)}>
                          <option value="lacrado">Lacrado</option>
                          <option value="seminovo">Seminovo</option>
                          <option value="usado">Usado</option>
                        </select>
                      </td>
                      <td data-rotulo="Bateria (%)" className="cel-curta">
                        <input id={`bateria-${i}`} inputMode="numeric" value={l.bateria} onChange={(e) => mudaLinha(i, 'bateria', e.target.value)}
                          aria-label={`Bateria (%) do aparelho ${n}`} placeholder="%" aria-invalid={erroBateria ? true : undefined} />
                        {erroBateria ? <p className="erro">{erroBateria.mensagem}</p> : null}
                      </td>
                      <td data-rotulo={`Custo (${moedaCusto})`} className="cel-valor">
                        <input id={`custo-${i}`} inputMode="decimal" value={l.custo} onChange={(e) => mudaLinha(i, 'custo', e.target.value)}
                          aria-label={`Custo (${moedaCusto}) do aparelho ${n}`} aria-invalid={erroCusto ? true : undefined} className="numero" />
                        {erroCusto ? <p className="erro">{erroCusto.mensagem}</p> : null}
                      </td>
                      <td data-rotulo="Frete rateado" className="direita numero discreto">{calc ? formatarReais(calc.custoExtra) : '—'}</td>
                      <td data-rotulo="Preço de venda (R$)" className="cel-valor">
                        <input id={`preco-${i}`} inputMode="decimal" value={l.preco} onChange={(e) => mudaLinha(i, 'preco', e.target.value)}
                          placeholder={calc?.precoVenda && !l.preco ? formatarReais(calc.precoVenda).replace('R$ ', '') : ''}
                          aria-label={`Preço de venda (R$) do aparelho ${n}`} aria-describedby={`preco-ajuda-${i}`} aria-invalid={erroPreco ? true : undefined} className="numero preco-entrada" />
                        <p id={`preco-ajuda-${i}`} className="ajuda numero">{!l.preco && calc?.precoVenda ? 'sugerido' : ''}</p>
                        {erroPreco ? <p className="erro">{erroPreco.mensagem}</p> : null}
                      </td>
                      <td className="cel-remover">
                        <button type="button" className="botao-remover" onClick={() => removerLinha(i)} aria-label={`Remover aparelho ${n}`} title="Remover">×</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="ajuda">
            Preço sugerido = custo + frete rateado com a margem de {d.margem || '—'}%. Deixe o preço vazio para usar o sugerido, ou digite outro em cada linha.
          </p>
          <label className="opcao">
            <input type="checkbox" checked={d.imeiPendente === 'sim'} onChange={(e) => muda('imeiPendente', e.target.checked ? 'sim' : '')} />
            Aceitar aparelho sem IMEI: fica com "IMEI pendente" no estoque e o sistema pede o IMEI na hora de vender
          </label>
          <button type="button" className="botao-neutro botao-pequeno" onClick={() => { setItens((xs) => [...xs, linhaVazia()]); setTextoModelo((xs) => [...xs, '']); }}>
            Adicionar aparelho
          </button>
        </section>
      </div>

      <aside className="painel entrada-resumo" aria-labelledby="t-resumo">
        <h2 id="t-resumo">Resumo da entrada</h2>
        <dl className="linhas-resumo numero">
          <div><dt>{itens.length} {itens.length === 1 ? 'aparelho' : 'aparelhos'}</dt><dd>{calculada ? formatarReais(calculada.totalItens) : '—'}</dd></div>
          <div><dt>Frete e outros</dt><dd>{calculada ? formatarReais(calculada.custosExtras) : '—'}</dd></div>
          <div className="total"><dt>Total</dt><dd>{calculada ? formatarReais(calculada.total) : '—'}</dd></div>
        </dl>
        {!previa.ok && previa.problemas.length > 0 && problemasServidor.length === 0 ? (
          <p className="ajuda">Falta: {[...new Set(previa.problemas.map((p) => p.mensagem))].slice(0, 3).join(' ')}</p>
        ) : null}

        <fieldset className="campo">
          <legend>Situação ao entrar</legend>
          <label className="opcao"><input type="radio" name="_st" checked={d.statusInicial === 'disponivel'} onChange={() => muda('statusInicial', 'disponivel')} /> Disponível para venda</label>
          <label className="opcao"><input type="radio" name="_st" checked={d.statusInicial === 'em_revisao'} onChange={() => muda('statusInicial', 'em_revisao')} /> Em revisão (testar antes)</label>
        </fieldset>

        {d.tipo === 'compra' ? (
          <div className="campo">
            <span className="rotulo-campo">Pagamento ao fornecedor</span>
            <div role="radiogroup" aria-label="Como pagar" className="botoes-pagamento-entrada">
              {([['agora', 'Pago agora'], ['prazo', 'A prazo']] as const).map(([v, r]) => (
                <button key={v} type="button" role="radio" aria-checked={d.pagamento === v} className="pilula"
                  onClick={() => muda('pagamento', v)}>{r}</button>
              ))}
            </div>
            {d.pagamento === 'prazo' ? (
              <>
                <label htmlFor="vencimento">Vencimento</label>
                <input id="vencimento" type="date" value={d.vencimento} min={d.data} onChange={(e) => muda('vencimento', e.target.value)}
                  aria-invalid={geral('vencimento') ? true : undefined} aria-describedby="pagamento-ajuda" />
                {geral('vencimento') ? <p className="erro">{geral('vencimento')}</p> : null}
              </>
            ) : null}
            <p id="pagamento-ajuda" className="ajuda">
              {d.pagamento === 'prazo' ? 'Entra em Contas a pagar, para pagar no vencimento.' : 'Fica lançado como pago na data da entrada.'}
            </p>
          </div>
        ) : null}

        <label className="opcao">
          <input type="checkbox" name="etiquetas" value="1" checked={imprimirEtiquetas} onChange={(e) => setImprimirEtiquetas(e.target.checked)} />
          Imprimir etiquetas ao salvar
        </label>

        <div className="campo">
          <label htmlFor="observacao">Observação</label>
          <input id="observacao" maxLength={500} value={d.observacao} onChange={(e) => muda('observacao', e.target.value)} />
        </div>

        {problemasServidor.length > 0 ? (
          <p className="erro" role="alert">Corrija {problemasServidor.length === 1 ? 'o campo marcado' : `os ${problemasServidor.length} campos marcados`} e salve de novo.</p>
        ) : null}
        {erroGeralServidor ? <p className="erro" role="alert">{erroGeralServidor}</p> : null}

        <button type="submit" className="botao-principal" disabled={enviando}>{enviando ? 'Salvando…' : 'Salvar entrada'}</button>
        <p className="ajuda centro">
          {d.tipo === 'compra'
            ? `Cria ${itens.length} ${itens.length === 1 ? 'aparelho' : 'aparelhos'} no estoque e ${d.pagamento === 'prazo' ? `a conta a pagar${d.vencimento ? ` em ${dataCurta(d.vencimento)}` : ''}` : 'o pagamento ao fornecedor'}.`
            : `Cria ${itens.length} ${itens.length === 1 ? 'aparelho' : 'aparelhos'} no estoque, sem conta a pagar.`}
        </p>
        <Link href="/estoque" className="centro">Cancelar</Link>
      </aside>
    </form>
  );
}
