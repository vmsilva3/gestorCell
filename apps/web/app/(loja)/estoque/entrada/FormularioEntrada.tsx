'use client';

import { useActionState, useMemo, useState } from 'react';
import Link from 'next/link';
import { formatarReais, type ProblemaLinha } from '@gestorcell/core';
import { salvarEntradaAcao, type EstadoEntrada } from '@/lib/entrada/acoes.ts';
import { montarEntrada, separarImeis, type DadosFormulario, type LinhaFormulario } from '@/lib/entrada/formulario.ts';
import type { OpcoesFormulario, VendedorCliente as Vendedor } from '@/lib/entrada/salvar.ts';
import { nomeAparelho } from '@/lib/formato.ts';
import type { LinhaImportada, MapaSalvo } from '@/lib/importacao/aparelhos.ts';
import { ImportarPlanilha } from './ImportarPlanilha.tsx';
import { CadastrarModelo } from './CadastrarModelo.tsx';
import { VendedorCliente } from './VendedorCliente.tsx';

const linhaVazia = (imei = ''): LinhaFormulario => ({ modeloId: '', imei, serial: '', condicao: 'seminovo', bateria: '', custo: '', preco: '' });

interface Props {
  opcoes: Pick<OpcoesFormulario, 'fornecedores' | 'modelos' | 'marcas'>;
  hoje: string;
  mapaPlanilha: MapaSalvo | null;
  /** Veio pelo "Importar planilha" do Estoque: abre o importador. */
  abrirImportar?: boolean;
  /** Compra de cliente paga pelo caixa: sem caixa aberto, avisa antes de salvar. */
  caixaAberto?: boolean;
}

const ORIGENS = [['compra', 'Compra de fornecedor'], ['cliente', 'Compra de cliente (usado)'], ['ajuste', 'Estoque que já tenho']] as const;

export function FormularioEntrada({ opcoes, hoje, mapaPlanilha, abrirImportar = false, caixaAberto = true }: Props) {
  const [estado, acao, enviando] = useActionState<EstadoEntrada, FormData>(salvarEntradaAcao, {});
  const [d, setD] = useState<Omit<DadosFormulario, 'itens'>>({
    tipo: 'compra', fornecedorId: '', fornecedorNovo: '', data: hoje, moeda: 'BRL', cotacao: '', custosExtras: '',
    margem: '20', statusInicial: 'disponivel', pagamento: 'agora', vencimento: '', observacao: '', imeiPendente: '',
    clienteId: '', clienteCpf: '', contaDesvinculada: '', formaCompra: 'dinheiro', etiquetas: '',
  });
  const [vendedor, setVendedor] = useState<Vendedor | null>(null);
  const [itens, setItens] = useState<LinhaFormulario[]>([linhaVazia()]);
  const [colados, setColados] = useState('');
  const [nomeFornecedor, setNomeFornecedor] = useState('');
  // catálogo + modelos da loja; o cadastrado agora entra na lista na hora
  const [modelos, setModelos] = useState(opcoes.modelos);
  const [cadastrando, setCadastrando] = useState<number | null>(null);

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
            {ORIGENS.map(([v, r]) => (
              <button key={v} type="button" role="radio" aria-checked={d.tipo === v} className="pilula"
                // usado comprado de cliente entra em revisão (testar antes de vender)
                onClick={() => setD((x) => ({ ...x, tipo: v, ...(v === 'cliente' ? { statusInicial: 'em_revisao', moeda: 'BRL' } : {}) }))}>{r}</button>
            ))}
          </div>
          {d.tipo === 'cliente' ? (
            <>
              <VendedorCliente vendedor={vendedor} cpf={d.clienteCpf ?? ''}
                aoEscolher={(v) => { setVendedor(v); muda('clienteId', v?.id ?? ''); }}
                aoMudarCpf={(c) => muda('clienteCpf', c)}
                erroCliente={geral('cliente')} erroCpf={geral('clienteCpf')} />
              <label className="opcao">
                <input type="checkbox" checked={d.contaDesvinculada === 'sim'} onChange={(e) => muda('contaDesvinculada', e.target.checked ? 'sim' : '')} />
                O aparelho está desvinculado do iCloud ou da conta Google (conferido na frente do cliente)
              </label>
              {geral('contaDesvinculada') ? <p className="erro">{geral('contaDesvinculada')}</p> : null}
            </>
          ) : null}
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
            {d.tipo !== 'cliente' ? (<>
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
            </>) : null}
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
          <ol className="linhas-entrada">
            {itens.map((l, i) => {
              const n = i + 1;
              const calc = calculada?.itens[i];
              const erroId = problema(n, 'imei1', 'serial');
              const erroModelo = problema(n, 'modeloId');
              const erroCusto = problema(n, 'custo');
              const erroPreco = problema(n, 'precoVenda');
              const erroBateria = problema(n, 'bateria');
              return (
                <li key={i} className="linha-entrada">
                  <div className="cabeca-linha">
                    <strong>Aparelho {n}</strong>
                    <button type="button" className="link-botao" onClick={() => removerLinha(i)} aria-label={`Remover aparelho ${n}`}>Remover</button>
                  </div>
                  <div className="grade-linha">
                    <div className="campo campo-largo">
                      <label htmlFor={`modelo-${i}`}>Modelo (catálogo)</label>
                      <input id={`modelo-${i}`} list="lista-modelos" autoComplete="off" value={textoModelo[i] ?? ''}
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
                    </div>
                    <div className="campo">
                      <label htmlFor={`imei-${i}`}>IMEI</label>
                      <input id={`imei-${i}`} inputMode="numeric" autoComplete="off" value={l.imei} onChange={(e) => mudaLinha(i, 'imei', e.target.value)}
                        aria-invalid={erroId ? true : undefined} className="numero" />
                      {erroId ? <p className="erro">{erroId.mensagem}</p> : null}
                    </div>
                    <div className="campo">
                      <label htmlFor={`serial-${i}`}>Nº de série (sem IMEI)</label>
                      <input id={`serial-${i}`} autoComplete="off" value={l.serial} onChange={(e) => mudaLinha(i, 'serial', e.target.value)} />
                    </div>
                    <div className="campo">
                      <label htmlFor={`condicao-${i}`}>Condição</label>
                      <select id={`condicao-${i}`} value={l.condicao} onChange={(e) => mudaLinha(i, 'condicao', e.target.value)}>
                        <option value="lacrado">Lacrado</option>
                        <option value="seminovo">Seminovo</option>
                        <option value="usado">Usado</option>
                      </select>
                    </div>
                    <div className="campo">
                      <label htmlFor={`bateria-${i}`}>Bateria (%)</label>
                      <input id={`bateria-${i}`} inputMode="numeric" value={l.bateria} onChange={(e) => mudaLinha(i, 'bateria', e.target.value)}
                        aria-invalid={erroBateria ? true : undefined} />
                      {erroBateria ? <p className="erro">{erroBateria.mensagem}</p> : null}
                    </div>
                    <div className="campo">
                      <label htmlFor={`custo-${i}`}>Custo ({moedaCusto})</label>
                      <input id={`custo-${i}`} inputMode="decimal" value={l.custo} onChange={(e) => mudaLinha(i, 'custo', e.target.value)}
                        aria-invalid={erroCusto ? true : undefined} className="numero" />
                      {erroCusto ? <p className="erro">{erroCusto.mensagem}</p> : null}
                    </div>
                    <div className="campo">
                      <label htmlFor={`preco-${i}`}>Preço de venda (R$)</label>
                      <input id={`preco-${i}`} inputMode="decimal" value={l.preco} onChange={(e) => mudaLinha(i, 'preco', e.target.value)}
                        placeholder={calc?.precoVenda && !l.preco ? formatarReais(calc.precoVenda).replace('R$ ', '') : ''}
                        aria-describedby={`preco-ajuda-${i}`} aria-invalid={erroPreco ? true : undefined} className="numero" />
                      <p id={`preco-ajuda-${i}`} className="ajuda numero">
                        {calc ? `${calc.custoExtra > 0 ? `Frete rateado ${formatarReais(calc.custoExtra)} · ` : ''}Custo total ${formatarReais(calc.custoTotal)}${!l.preco && calc.precoVenda ? ` · sugerido ${formatarReais(calc.precoVenda)}` : ''}` : 'Vazio usa o preço sugerido.'}
                      </p>
                      {erroPreco ? <p className="erro">{erroPreco.mensagem}</p> : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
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
          <fieldset className="campo">
            <legend>Pagamento ao fornecedor</legend>
            <div role="radiogroup" aria-label="Pagamento ao fornecedor" className="pilulas-pagamento">
              <button type="button" role="radio" aria-checked={d.pagamento === 'agora'} className="pilula" onClick={() => muda('pagamento', 'agora')}>Pago agora</button>
              <button type="button" role="radio" aria-checked={d.pagamento === 'prazo'} className="pilula" onClick={() => muda('pagamento', 'prazo')}>A prazo</button>
            </div>
            <p className="ajuda">{d.pagamento === 'prazo' ? 'Entra em contas a pagar, com o vencimento abaixo.' : 'Lançado como pago na data da entrada.'}</p>
            {d.pagamento === 'prazo' ? (
              <>
                <label htmlFor="vencimento">Vencimento</label>
                <input id="vencimento" type="date" value={d.vencimento} min={d.data} onChange={(e) => muda('vencimento', e.target.value)}
                  aria-invalid={geral('vencimento') ? true : undefined} />
                {geral('vencimento') ? <p className="erro">{geral('vencimento')}</p> : null}
              </>
            ) : null}
          </fieldset>
        ) : null}

        {d.tipo === 'cliente' ? (
          <fieldset className="campo">
            <legend>Pagamento ao cliente (sai do caixa)</legend>
            <div role="radiogroup" aria-label="Pagamento ao cliente" className="pilulas-pagamento">
              <button type="button" role="radio" aria-checked={d.formaCompra === 'dinheiro'} className="pilula" onClick={() => muda('formaCompra', 'dinheiro')}>Dinheiro</button>
              <button type="button" role="radio" aria-checked={d.formaCompra === 'pix'} className="pilula" onClick={() => muda('formaCompra', 'pix')}>Pix</button>
            </div>
            {!caixaAberto ? <p className="aviso">O caixa está fechado. <Link href="/caixa">Abra o caixa</Link> antes de salvar: o pagamento ao cliente sai dele.</p> : null}
          </fieldset>
        ) : null}

        <label className="opcao">
          <input type="checkbox" checked={d.etiquetas === 'sim'} onChange={(e) => muda('etiquetas', e.target.checked ? 'sim' : '')} />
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
          {`Cria: ${itens.length} ${itens.length === 1 ? 'aparelho' : 'aparelhos'} no estoque · `}
          {d.tipo === 'compra'
            ? (d.pagamento === 'prazo' ? `conta a pagar${d.vencimento ? ` em ${d.vencimento.split('-').reverse().slice(0, 2).join('/')}` : ''}` : 'pagamento lançado')
            : d.tipo === 'cliente' ? `saída do caixa em ${d.formaCompra === 'pix' ? 'Pix' : 'dinheiro'} e o termo para o cliente assinar` : 'sem conta a pagar'}
        </p>
        <Link href="/estoque" className="centro">Cancelar</Link>
      </aside>
    </form>
  );
}
