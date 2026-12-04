import Link from 'next/link';
import { pode, STATUS_OS } from '@gestorcell/core';
import { ApagarExemplos } from './DadosExemplo.tsx';
import { DispensarPasso } from './DispensarPasso.tsx';
import { listaComE } from '@/lib/exemplos/regras.ts';
import type { DadosInicio } from '@/lib/inicio/dados.ts';
import { fazerAgora, resumoPassos, type Passo } from '@/lib/inicio/passos.ts';

/**
 * "Começar a usar" e "O que já vem pronto" (protótipo: Primeiro acesso). Só
 * enquanto falta passo. Os dados de exemplo se apagam aqui mesmo (quem tem
 * config.loja); `suporte` é o link do WhatsApp do suporte, ou null.
 */
export function ComecarAUsar({ passos, dados, permissoes, vendasDeTeste, suporte }: {
  passos: Passo[]; dados: DadosInicio; permissoes: readonly string[]; vendasDeTeste: number; suporte: string | null;
}) {
  const resumo = resumoPassos(passos);
  if (resumo.completo) return null;
  const podeDispensar = pode(permissoes, 'config.loja');
  // o próximo passo ganha o marcador escuro; todo pendente que a pessoa pode abrir ganha "Fazer agora"
  const proximo = passos.find((p) => !p.feito && !p.dispensado);
  return (
    <div className="colunas colunas-comecar">
      <section className="painel painel-comecar" aria-labelledby="titulo-passos">
        <h2 id="titulo-passos">Começar a usar · {resumo.feitos} de {resumo.total}</h2>
        <ol className="passos passos-comecar">
          {passos.map((p, n) => {
            const resolvido = p.feito || p.dispensado;
            return (
              <li key={p.chave} className="passo">
                <span className={p.feito ? 'marcador feito' : p === proximo ? 'marcador proximo' : 'marcador'} aria-hidden="true">
                  {p.feito ? '✓' : p.dispensado ? '–' : n + 1}
                </span>
                <span className="passo-textos">
                  <strong>{fazerAgora(p, permissoes) ? <Link href={p.href}>{p.titulo}</Link> : p.titulo}</strong>
                  <span className="discreto">{p.descricao}</span>
                </span>
                <span className="passo-acoes">
                  {p.feito ? <span className="visualmente-oculto">Feito</span> : null}
                  {p.dispensado ? <span className="discreto">{p.dispensar}</span> : null}
                  {p.dispensado && podeDispensar ? <DispensarPasso passo={p.chave} dispensar={false} texto="Desfazer" rotulo={`Desfazer: ${p.titulo}`} /> : null}
                  {!resolvido && p.dispensar && podeDispensar ? <DispensarPasso passo={p.chave} dispensar texto={p.dispensar} rotulo={`${p.dispensar} (${p.titulo})`} /> : null}
                  {fazerAgora(p, permissoes) ? <Link href={p.href} className="botao-principal botao-pequeno" aria-label={`Fazer agora: ${p.titulo}`}>Fazer agora</Link> : null}
                </span>
              </li>
            );
          })}
        </ol>
      </section>
      <section className="painel painel-pronto" aria-labelledby="titulo-pronto">
        <h2 id="titulo-pronto">O que já vem pronto</h2>
        {dados.exemplos > 0 ? (
          <>
            <p className="nota-exemplos">{dados.exemplos === 1 ? 'O exemplo aparece' : `Os ${dados.exemplos} exemplos aparecem`} com a marca “Exemplo” e {dados.exemplos === 1 ? 'some' : 'somem'} quando você apagar, aqui ou em Configurações.</p>
            {podeDispensar
              ? <ApagarExemplos idPrefixo="inicio-exemplos" voltar="inicio" vendasDeTeste={vendasDeTeste} />
              : <p className="discreto">Peça ao dono da loja para apagar os dados de exemplo.</p>}
          </>
        ) : null}
        <dl className="lista-dados">
          <dt>Catálogo</dt>
          <dd className="numero">{dados.modelosNoCatalogo} modelos{dados.marcas.length > 0 ? ` ${listaComE(dados.marcas)}` : ''}</dd>
          <dt>Perfis de acesso</dt>
          <dd className="numero">{dados.perfis} perfis prontos</dd>
          <dt>Termos</dt>
          <dd>Garantia, troca e OS prontos</dd>
          <dt>Status de OS</dt>
          <dd className="numero">{STATUS_OS.length} status padrão</dd>
        </dl>
        {suporte ? (
          <div className="acoes-pronto">
            <a href={suporte} target="_blank" rel="noreferrer" className="botao-neutro">Falar com o suporte</a>
          </div>
        ) : null}
      </section>
    </div>
  );
}
