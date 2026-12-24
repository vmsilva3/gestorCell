'use client';

import { useState, useTransition } from 'react';
import { criarModeloAcao, type RespostaModelo } from '@/lib/modelos/acoes.ts';
import { ehFaltaDeConexao } from '@/lib/vendas/sem-internet.ts';
import { CATEGORIAS_MODELO, ROTULO_CATEGORIA_MODELO } from '@/lib/modelos/regras.ts';

type Modelo = Extract<RespostaModelo, { ok: true }>['modelo'];

/** Separa capacidade ("256 GB", "1 TB") do texto digitado para já vir preenchida. */
function sugerir(texto: string): { nome: string; capacidade: string } {
  const m = /^(.*?)\s*(\d{2,4})\s*(GB|TB)\b(.*)$/i.exec(texto.trim());
  return m ? { nome: `${m[1]}${m[4]}`.trim(), capacidade: `${m[2]} ${m[3]!.toUpperCase()}` } : { nome: texto.trim(), capacidade: '' };
}

/** Modelo que falta no catálogo: a loja cadastra em segundos, e só ela enxerga. */
export function CadastrarModelo({ texto, corInicial = '', marcas, aoCadastrar, aoCancelar }: {
  texto: string; corInicial?: string; marcas: string[]; aoCadastrar: (m: Modelo) => void; aoCancelar: () => void;
}) {
  const inicial = sugerir(texto);
  const [marca, setMarca] = useState(/apple|iphone|ipad|mac|airpods|watch/i.test(texto) ? 'Apple' : /galaxy|samsung/i.test(texto) ? 'Samsung' : /moto/i.test(texto) ? 'Motorola' : /redmi|xiaomi|poco/i.test(texto) ? 'Xiaomi' : '');
  const [categoria, setCategoria] = useState(/\bipad\b|galaxy tab/i.test(texto) ? 'tablet' : /macbook/i.test(texto) ? 'notebook' : /watch/i.test(texto) ? 'relogio' : /airpods/i.test(texto) ? 'outro' : 'celular');
  const [nome, setNome] = useState(inicial.nome);
  const [capacidade, setCapacidade] = useState(inicial.capacidade);
  const [cor, setCor] = useState(corInicial);
  const [erro, setErro] = useState('');
  const [salvando, iniciar] = useTransition();
  function salvar() {
    iniciar(async () => {
      try {
        const r = await criarModeloAcao({ marca, categoria, nome, capacidade, cor });
        if (r.ok) aoCadastrar(r.modelo); else setErro(r.erro);
      } catch (e) {
        if (!ehFaltaDeConexao(e)) throw e;
        setErro('Sem internet não dá para cadastrar o modelo. Tente de novo quando a conexão voltar.');
      }
    });
  }
  return (
    <div className="formulario-troca" role="group" aria-label="Cadastrar modelo novo">
      <p className="forte">Modelo novo da loja</p>
      <div className="grade-campos">
        <div className="campo">
          <label htmlFor="modelo-novo-marca">Marca</label>
          <select id="modelo-novo-marca" value={marca} onChange={(e) => setMarca(e.target.value)}>
            <option value="">Escolha</option>
            {marcas.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
        <div className="campo">
          <label htmlFor="modelo-novo-tipo">Tipo</label>
          <select id="modelo-novo-tipo" value={categoria} onChange={(e) => setCategoria(e.target.value)}>
            {CATEGORIAS_MODELO.map((c) => <option key={c} value={c}>{ROTULO_CATEGORIA_MODELO[c]}</option>)}
          </select>
        </div>
        <div className="campo">
          <label htmlFor="modelo-novo-nome">Nome do modelo</label>
          <input id="modelo-novo-nome" value={nome} maxLength={80} onChange={(e) => setNome(e.target.value)} placeholder="Galaxy S23" />
        </div>
        <div className="campo">
          <label htmlFor="modelo-novo-capacidade">Capacidade (opcional)</label>
          <input id="modelo-novo-capacidade" value={capacidade} onChange={(e) => setCapacidade(e.target.value)} placeholder="256 GB" />
        </div>
        <div className="campo">
          <label htmlFor="modelo-novo-cor">Cor (opcional)</label>
          <input id="modelo-novo-cor" value={cor} maxLength={40} onChange={(e) => setCor(e.target.value)} placeholder="Preto" />
        </div>
      </div>
      <p className="ajuda">Fica no catálogo só da sua loja. Se o modelo já existir, o sistema usa o que já está cadastrado.</p>
      {erro ? <p className="erro" role="alert">{erro}</p> : null}
      <div className="linha-acao">
        <button type="button" className="botao-principal botao-pequeno" disabled={salvando} onClick={salvar}>{salvando ? 'Cadastrando…' : 'Cadastrar modelo'}</button>
        <button type="button" className="botao-neutro botao-pequeno" onClick={aoCancelar}>Cancelar</button>
      </div>
    </div>
  );
}
