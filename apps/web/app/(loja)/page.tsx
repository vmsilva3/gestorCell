import Link from 'next/link';
import { pode } from '@gestorcell/core';
import { ApagarExemplos, AvisoExemplos } from '@/components/DadosExemplo.tsx';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { AvisoOrcamentos } from '@/components/AvisoOrcamentos.tsx';
import { comEmpresa } from '@/lib/db/index.ts';
import { contarAceitos } from '@/lib/orcamentos/dados.ts';
import { lerDadosInicio } from '@/lib/inicio/dados.ts';
import { passosPrimeiroAcesso, resumoPassos } from '@/lib/inicio/passos.ts';

export default async function Inicio({ searchParams }: { searchParams: Promise<{ exemplos?: string }> }) {
  const s = await exigirPermissaoTela('inicio.ver');
  const dados = await lerDadosInicio(contexto(s));
  const aceitos = pode(s.permissoes, 'venda.ver') ? await comEmpresa(contexto(s), contarAceitos) : 0;
  const passos = passosPrimeiroAcesso(dados);
  const resumo = resumoPassos(passos);
  const primeiroNome = s.usuarioNome.split(' ')[0];
  const { exemplos: avisoExemplos } = await searchParams;

  return (
    <div className="pagina">
      <header className="cabecalho-pagina">
        <h1>Bem-vindo, {primeiroNome}</h1>
        <p className="discreto">
          {resumo.completo
            ? 'Sua loja está pronta para usar.'
            : `Faltam ${resumo.total - resumo.feitos} ${resumo.total - resumo.feitos === 1 ? 'passo' : 'passos'} para começar de verdade.`}
        </p>
      </header>
      <AvisoOrcamentos aceitos={aceitos} />
      <AvisoExemplos aviso={avisoExemplos} />
      {dados.exemplos > 0 ? (
        <section className="painel aviso-exemplo" aria-labelledby="t-exemplo">
          <h2 id="t-exemplo">Sua loja está com dados de exemplo</h2>
          <p className="discreto">
            Aparelhos, acessórios e um fornecedor fictícios, marcados como "Exemplo", para você ver o sistema funcionando.
            Quando quiser começar de verdade, apague tudo de uma vez.
          </p>
          {pode(s.permissoes, 'config.loja')
            ? <ApagarExemplos idPrefixo="inicio-exemplos" voltar="inicio" />
            : <p className="discreto">Peça ao dono da loja para apagar os dados de exemplo.</p>}
        </section>
      ) : null}
      <div className="colunas">
        <section className="painel painel-largo" aria-labelledby="titulo-passos">
          <h2 id="titulo-passos">Começar a usar · {resumo.feitos} de {resumo.total}</h2>
          <ol className="passos">
            {passos.map((p, n) => (
              <li key={p.chave} className="passo">
                <span className={p.feito ? 'marcador feito' : 'marcador'} aria-hidden="true">{p.feito ? '✓' : n + 1}</span>
                <span className="passo-textos">
                  <strong>{p.titulo}</strong>
                  <span className="discreto">{p.descricao}</span>
                </span>
                {p.feito ? (
                  <span className="selo-feito">Feito</span>
                ) : p.href ? (
                  <Link href={p.href} className="botao-principal botao-pequeno">Fazer agora</Link>
                ) : (
                  <span className="discreto">Em breve</span>
                )}
              </li>
            ))}
          </ol>
        </section>
        {pode(s.permissoes, 'venda.criar') ? (
          <section className="painel" aria-labelledby="titulo-atalhos">
            <h2 id="titulo-atalhos">Atalhos</h2>
            <p><Link href="/calculadora" className="botao-neutro botao-pequeno">Calculadora de cobrança</Link></p>
            <p className="discreto">Quanto cobrar no cartão para receber o valor que você quer.</p>
          </section>
        ) : null}
        <section className="painel" aria-labelledby="titulo-pronto">
          <h2 id="titulo-pronto">O que já vem pronto</h2>
          <dl className="lista-dados">
            <dt>Catálogo</dt>
            <dd className="numero">{dados.modelosNoCatalogo} modelos</dd>
            <dt>Perfis de acesso</dt>
            <dd className="numero">{dados.perfis} perfis: dono, gerente, vendedor e técnico</dd>
            <dt>Numeração</dt>
            <dd>Vendas, OS e entradas</dd>
          </dl>
        </section>
      </div>
    </div>
  );
}
