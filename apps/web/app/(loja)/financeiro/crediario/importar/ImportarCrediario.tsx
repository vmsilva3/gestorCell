'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { formatarReais, formatarWhatsapp } from '@gestorcell/core';
import { importarCrediarioAcao, type RespostaImportacaoCrediario } from '@/lib/importacao/acoes.ts';
import type { Leitura } from '@/lib/importacao/colunas.ts';
import {
  CAMPOS_CREDIARIO, ROTULO_CAMPO_CREDIARIO, montarCrediario, resumoCrediario, separarCabecalhoCrediario, sugerirColunasCrediario, type MapaColunasCrediario,
} from '@/lib/importacao/crediario.ts';
import { lerArquivo, lerTexto, PlanilhaIlegivel } from '@/lib/importacao/tabela.ts';

const data = (iso: string) => iso.split('-').reverse().join('/');

export function ImportarCrediario({ hoje }: { hoje: string }) {
  const [leitura, setLeitura] = useState<Leitura | null>(null);
  const [mapa, setMapa] = useState<MapaColunasCrediario | null>(null);
  const [colado, setColado] = useState('');
  const [erro, setErro] = useState('');
  const [lendo, setLendo] = useState(false);
  const [resposta, setResposta] = useState<RespostaImportacaoCrediario | null>(null);
  const [gravando, iniciar] = useTransition();
  const resultado = useMemo(() => (leitura && mapa ? montarCrediario(leitura, mapa, hoje) : null), [leitura, mapa, hoje]);
  const resumo = resultado ? resumoCrediario(resultado.prontos) : null;

  function comecar(t: string[][]) {
    setResposta(null);
    if (t.length === 0) { setErro('A planilha está vazia.'); return; }
    const l = separarCabecalhoCrediario(t);
    if (l.dados.length === 0) { setErro('Achei só o cabeçalho, sem parcelas embaixo.'); return; }
    setErro(''); setLeitura(l); setMapa(sugerirColunasCrediario(l));
  }
  async function escolherArquivo(arquivo: File | undefined) {
    if (!arquivo) return;
    if (arquivo.size > 5 * 1024 * 1024) { setErro('Arquivo maior que 5 MB. Deixe só a aba do crediário ou exporte como .csv.'); return; }
    setLendo(true);
    try { comecar(await lerArquivo(arquivo.name, new Uint8Array(await arquivo.arrayBuffer()))); }
    catch (e) { setErro(e instanceof PlanilhaIlegivel && e.message.length > 30 ? e.message : 'Não consegui ler este arquivo. Salve como .xlsx ou .csv e tente de novo.'); }
    finally { setLendo(false); }
  }
  function recomecar() { setLeitura(null); setMapa(null); setColado(''); setErro(''); }
  function importar() {
    if (!resultado) return;
    iniciar(async () => {
      try { const r = await importarCrediarioAcao(resultado.linhas); setResposta(r); if (r.ok) recomecar(); }
      catch { setResposta({ ok: false, erro: 'Não foi possível importar agora. Tente de novo em instantes.' }); }
    });
  }
  const faltando = mapa ? (['nome', 'vencimento', 'valor'] as const).filter((c) => mapa[c] === null) : [];
  const problemas = [...(resultado?.problemas ?? []), ...(resposta && !resposta.ok ? resposta.problemas ?? [] : [])];

  return (
    <section className="painel" aria-labelledby="t-importar-crediario">
      <h2 id="t-importar-crediario">Planilha</h2>
      {resposta?.ok ? (
        <div className="aviso-ok" role="status">
          <p className="forte">Importação concluída.</p>
          <p>{resposta.parcelas} {resposta.parcelas === 1 ? 'parcela' : 'parcelas'} no crediário, somando {formatarReais(resposta.total)}. {resposta.clientesNovos} {resposta.clientesNovos === 1 ? 'cliente novo cadastrado' : 'clientes novos cadastrados'}, {resposta.clientesExistentes} já {resposta.clientesExistentes === 1 ? 'existia' : 'existiam'}.{resposta.jaImportadas ? ` ${resposta.jaImportadas} ${resposta.jaImportadas === 1 ? 'parcela já tinha sido importada' : 'parcelas já tinham sido importadas'} e ficaram como estavam.` : ''}</p>
          <p>Confira o limite de crédito de cada cliente no Crediário: a importação não mexe no limite.</p>
          <Link href="/financeiro/crediario">Ver o crediário</Link>
        </div>
      ) : null}
      {!leitura ? (
        <div className="painel-importar">
          <div className="campo">
            <label htmlFor="arquivo-crediario">Arquivo da planilha (.xlsx ou .csv)</label>
            <input id="arquivo-crediario" type="file" disabled={lendo} accept=".xlsx,.csv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
              onChange={(e) => { void escolherArquivo(e.target.files?.[0]); e.target.value = ''; }} />
            <p className="ajuda">Obrigatórios: nome do cliente, vencimento e valor de cada parcela em aberto. Ajudam: WhatsApp (para cobrar e não repetir cliente), CPF, o que comprou e o número da parcela (2/5). Parcela já vencida também entra.</p>
          </div>
          <div className="campo">
            <label htmlFor="crediario-colado">Ou cole as células copiadas da planilha</label>
            <textarea id="crediario-colado" rows={3} value={colado} onChange={(e) => setColado(e.target.value)} placeholder="Copie as linhas com o cabeçalho e cole aqui" />
            <button type="button" className="botao-neutro botao-pequeno" disabled={!colado.trim()} onClick={() => comecar(lerTexto(colado))}>Ler células coladas</button>
          </div>
          {lendo ? <p className="ajuda" role="status">Lendo a planilha…</p> : null}
        </div>
      ) : (
        <div className="painel-importar">
          <h3 className="titulo-secao">Qual coluna é o quê</h3>
          <p className="ajuda">{leitura.dados.length} {leitura.dados.length === 1 ? 'linha' : 'linhas'} com dados.</p>
          <div className="grade-campos grade-mapa">
            {CAMPOS_CREDIARIO.map((campo) => (
              <div className="campo" key={campo}>
                <label htmlFor={`coluna-cred-${campo}`}><span className="visualmente-oculto">Coluna da planilha: </span>{ROTULO_CAMPO_CREDIARIO[campo]}</label>
                <select id={`coluna-cred-${campo}`} value={mapa?.[campo] ?? ''}
                  onChange={(e) => { setResposta(null); setMapa((m) => (m ? { ...m, [campo]: e.target.value === '' ? null : Number(e.target.value) } : m)); }}>
                  <option value="">— não tem —</option>
                  {leitura.cabecalhos.map((c, i) => <option key={i} value={i}>{c}</option>)}
                </select>
              </div>
            ))}
          </div>
          {faltando.length ? <p className="erro" role="alert">Indique a coluna de: {faltando.map((c) => ROTULO_CAMPO_CREDIARIO[c].toLowerCase()).join(', ')}.</p> : null}
          {resultado && resumo && !faltando.length ? (
            <div className="previa-importacao">
              <p className="forte" role="status">{resumo.parcelas} {resumo.parcelas === 1 ? 'parcela pronta' : 'parcelas prontas'} de {resumo.clientes} {resumo.clientes === 1 ? 'cliente' : 'clientes'}, somando {formatarReais(resumo.total)}{problemas.length ? `; ${problemas.length} ${problemas.length === 1 ? 'linha precisa' : 'linhas precisam'} de correção` : ''}.</p>
              {resultado.cortadas > 0 ? <p className="erro">Uma importação leva até 3.000 parcelas: {resultado.cortadas} ficaram de fora. Importe o resto depois.</p> : null}
              {problemas.length ? (
                <div className="aviso-erro" role="alert">
                  <p>Corrija na planilha e escolha de novo. Nada é gravado enquanto houver linha com problema.</p>
                  <ul>{problemas.slice(0, 30).map((p, i) => <li key={i}>Linha {p.origem}: {p.mensagem}</li>)}</ul>
                </div>
              ) : null}
              {resultado.prontos.length ? (
                <div className="tabela-rolavel"><table className="tabela"><thead><tr><th scope="col">Linha</th><th scope="col">Cliente</th><th scope="col">Parcela</th><th scope="col">Vencimento</th><th scope="col" className="direita">Valor</th></tr></thead>
                  <tbody>{resultado.prontos.slice(0, 8).map((p) => (
                    <tr key={p.origem}>
                      <td data-rotulo="Linha" className="numero discreto">{p.origem}</td>
                      <td data-rotulo="Cliente"><span className="forte">{p.cliente.nome}</span>{p.cliente.whatsapp ? <span className="discreto"> · {formatarWhatsapp(p.cliente.whatsapp)}</span> : null}</td>
                      <td data-rotulo="Parcela">{p.descricao}{p.parcela ? ` (${p.parcela}${p.parcelas ? `/${p.parcelas}` : ''})` : ''}</td>
                      <td data-rotulo="Vencimento" className={p.vencimento < hoje ? 'numero texto-alerta' : 'numero'}>{data(p.vencimento)}</td>
                      <td data-rotulo="Valor" className="direita numero">{formatarReais(p.valor)}</td>
                    </tr>
                  ))}</tbody></table>
                  {resultado.prontos.length > 8 ? <p className="ajuda">e mais {resultado.prontos.length - 8}.</p> : null}
                </div>
              ) : null}
            </div>
          ) : null}
          <div className="linha-acao">
            <button type="button" className="botao-principal botao-pequeno" onClick={importar} disabled={gravando || faltando.length > 0 || !resultado || resultado.prontos.length === 0 || problemas.length > 0}>
              {gravando ? 'Importando…' : `Importar ${resultado?.prontos.length ?? 0} ${resultado?.prontos.length === 1 ? 'parcela' : 'parcelas'}`}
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
