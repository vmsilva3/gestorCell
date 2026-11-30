'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { formatarAniversario, formatarWhatsapp } from '@gestorcell/core';
import { importarClientesAcao, type RespostaImportacaoClientes } from '@/lib/importacao/acoes.ts';
import type { Leitura } from '@/lib/importacao/colunas.ts';
import { CAMPOS_CLIENTE, ROTULO_CAMPO_CLIENTE, montarClientes, separarCabecalhoClientes, sugerirColunasClientes, type MapaColunasCliente } from '@/lib/importacao/clientes.ts';
import { lerArquivo, lerTexto, PlanilhaIlegivel } from '@/lib/importacao/tabela.ts';

export function ImportarClientes({ hoje }: { hoje: string }) {
  const [leitura, setLeitura] = useState<Leitura | null>(null);
  const [mapa, setMapa] = useState<MapaColunasCliente | null>(null);
  const [colado, setColado] = useState('');
  const [erro, setErro] = useState('');
  const [lendo, setLendo] = useState(false);
  const [resposta, setResposta] = useState<RespostaImportacaoClientes | null>(null);
  const [gravando, iniciar] = useTransition();
  const resultado = useMemo(() => (leitura && mapa ? montarClientes(leitura, mapa, hoje) : null), [leitura, mapa, hoje]);

  function comecar(t: string[][]) {
    setResposta(null);
    if (t.length === 0) { setErro('A planilha está vazia.'); return; }
    const l = separarCabecalhoClientes(t);
    if (l.dados.length === 0) { setErro('Achei só o cabeçalho, sem clientes embaixo.'); return; }
    setErro(''); setLeitura(l); setMapa(sugerirColunasClientes(l));
  }
  async function escolherArquivo(arquivo: File | undefined) {
    if (!arquivo) return;
    if (arquivo.size > 5 * 1024 * 1024) { setErro('Arquivo maior que 5 MB. Deixe só a aba dos clientes ou exporte como .csv.'); return; }
    setLendo(true);
    try { comecar(await lerArquivo(arquivo.name, new Uint8Array(await arquivo.arrayBuffer()))); }
    catch (e) { setErro(e instanceof PlanilhaIlegivel && e.message.length > 30 ? e.message : 'Não consegui ler este arquivo. Salve como .xlsx ou .csv e tente de novo.'); }
    finally { setLendo(false); }
  }
  function recomecar() { setLeitura(null); setMapa(null); setColado(''); setErro(''); }
  function importar() {
    if (!resultado) return;
    iniciar(async () => {
      try { const r = await importarClientesAcao(resultado.linhas); setResposta(r); if (r.ok) recomecar(); }
      catch { setResposta({ ok: false, erro: 'Não foi possível importar agora. Tente de novo em instantes.' }); }
    });
  }
  const semNome = mapa ? mapa.nome === null : false;
  const problemas = [...(resultado?.problemas ?? []), ...(resposta && !resposta.ok ? resposta.problemas ?? [] : [])];

  return (
    <section className="painel" aria-labelledby="t-importar-clientes">
      <h2 id="t-importar-clientes">Planilha</h2>
      {resposta?.ok ? (
        <div className="aviso-ok" role="status">
          <p className="forte">Importação concluída.</p>
          <p>{resposta.criados} {resposta.criados === 1 ? 'cliente cadastrado' : 'clientes cadastrados'}{resposta.jaExistiam ? `, ${resposta.jaExistiam} já ${resposta.jaExistiam === 1 ? 'existia' : 'existiam'} (sem mudança)` : ''}.</p>
          <Link href="/clientes">Ver clientes</Link>
        </div>
      ) : null}
      {!leitura ? (
        <div className="painel-importar">
          <div className="campo">
            <label htmlFor="arquivo-clientes">Arquivo da planilha (.xlsx ou .csv)</label>
            <input id="arquivo-clientes" type="file" disabled={lendo} accept=".xlsx,.csv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
              onChange={(e) => { void escolherArquivo(e.target.files?.[0]); e.target.value = ''; }} />
            <p className="ajuda">Só o nome é obrigatório. WhatsApp, CPF, e-mail, aniversário, endereço e observação entram se a planilha tiver.</p>
          </div>
          <div className="campo">
            <label htmlFor="clientes-colados">Ou cole as células copiadas da planilha</label>
            <textarea id="clientes-colados" rows={3} value={colado} onChange={(e) => setColado(e.target.value)} placeholder="Copie as linhas com o cabeçalho e cole aqui" />
            <button type="button" className="botao-neutro botao-pequeno" disabled={!colado.trim()} onClick={() => comecar(lerTexto(colado))}>Ler células coladas</button>
          </div>
          {lendo ? <p className="ajuda" role="status">Lendo a planilha…</p> : null}
        </div>
      ) : (
        <div className="painel-importar">
          <h3 className="titulo-secao">Qual coluna é o quê</h3>
          <p className="ajuda">{leitura.dados.length} {leitura.dados.length === 1 ? 'linha' : 'linhas'} com dados.</p>
          <div className="grade-campos grade-mapa">
            {CAMPOS_CLIENTE.map((campo) => (
              <div className="campo" key={campo}>
                <label htmlFor={`coluna-cli-${campo}`}><span className="visualmente-oculto">Coluna da planilha: </span>{ROTULO_CAMPO_CLIENTE[campo]}</label>
                <select id={`coluna-cli-${campo}`} value={mapa?.[campo] ?? ''}
                  onChange={(e) => { setResposta(null); setMapa((m) => (m ? { ...m, [campo]: e.target.value === '' ? null : Number(e.target.value) } : m)); }}>
                  <option value="">— não tem —</option>
                  {leitura.cabecalhos.map((c, i) => <option key={i} value={i}>{c}</option>)}
                </select>
              </div>
            ))}
          </div>
          {semNome ? <p className="erro" role="alert">Indique a coluna do nome do cliente.</p> : null}
          {resultado && !semNome ? (
            <div className="previa-importacao">
              <p className="forte" role="status">{resultado.prontos.length} {resultado.prontos.length === 1 ? 'cliente pronto' : 'clientes prontos'}{problemas.length ? `, ${problemas.length} ${problemas.length === 1 ? 'linha precisa' : 'linhas precisam'} de correção` : ''}.</p>
              {resultado.cortadas > 0 ? <p className="erro">Uma importação leva até 2.000 clientes: {resultado.cortadas} ficaram de fora. Importe o resto depois.</p> : null}
              {problemas.length ? (
                <div className="aviso-erro" role="alert">
                  <p>Corrija na planilha e escolha de novo. Nada é gravado enquanto houver linha com problema.</p>
                  <ul>{problemas.slice(0, 30).map((p, i) => <li key={i}>Linha {p.origem}: {p.mensagem}</li>)}</ul>
                </div>
              ) : null}
              {resultado.prontos.length ? (
                <div className="tabela-rolavel"><table className="tabela"><thead><tr><th scope="col">Linha</th><th scope="col">Nome</th><th scope="col">WhatsApp</th><th scope="col">Aniversário</th></tr></thead>
                  <tbody>{resultado.prontos.slice(0, 8).map((p) => <tr key={p.origem}><td data-rotulo="Linha" className="numero discreto">{p.origem}</td><td data-rotulo="Nome" className="forte">{p.dados.nome}</td><td data-rotulo="WhatsApp">{p.dados.whatsapp ? formatarWhatsapp(p.dados.whatsapp) : '—'}</td><td data-rotulo="Aniversário">{p.dados.aniversario ? formatarAniversario(p.dados.aniversario) : '—'}</td></tr>)}</tbody></table>
                  {resultado.prontos.length > 8 ? <p className="ajuda">e mais {resultado.prontos.length - 8}.</p> : null}
                </div>
              ) : null}
            </div>
          ) : null}
          <div className="linha-acao">
            <button type="button" className="botao-principal botao-pequeno" onClick={importar} disabled={gravando || semNome || !resultado || resultado.prontos.length === 0 || problemas.length > 0}>
              {gravando ? 'Importando…' : `Importar ${resultado?.prontos.length ?? 0} ${resultado?.prontos.length === 1 ? 'cliente' : 'clientes'}`}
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
