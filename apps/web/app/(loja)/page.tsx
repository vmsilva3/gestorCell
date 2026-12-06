import Link from 'next/link';
import { cookies } from 'next/headers';
import { dataPorExtenso, hojeNoFuso, horaNoFuso, pode, saudacao } from '@gestorcell/core';
import { AbrirBusca } from '@/components/AbrirBusca.tsx';
import { AvisarOs } from '@/components/AvisarOs.tsx';
import { AvisoOrcamentos } from '@/components/AvisoOrcamentos.tsx';
import { ComecarAUsar } from '@/components/ComecarAUsar.tsx';
import { ApagarExemplos, AvisoExemplos } from '@/components/DadosExemplo.tsx';
import { PainelNumeros } from '@/components/PainelNumeros.tsx';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { contarExemplos } from '@/lib/exemplos/dados.ts';
import { lerDadosInicio, lerPainel, lerPendencias } from '@/lib/inicio/dados.ts';
import { numerosHoje, numerosMes } from '@/lib/inicio/numeros.ts';
import { passosPrimeiroAcesso, resumoPassos, subtituloBoasVindas } from '@/lib/inicio/passos.ts';
import { linkSuporte } from '@/lib/suporte/regras.ts';
import { linhasPendencias, vePendencias, type LinhaPendencia } from '@/lib/inicio/pendencias.ts';
import { contarAceitos } from '@/lib/orcamentos/dados.ts';

function AcaoPendencia({ acao }: { acao: LinhaPendencia['acao'] }) {
  if (acao.tipo === 'avisar_os') return <AvisarOs id={acao.osId} texto={acao.texto} />;
  if (acao.tipo === 'externo') return <a href={acao.href} target="_blank" rel="noreferrer" className="botao-pendencia">{acao.texto}</a>;
  return <Link href={acao.href} className="botao-pendencia">{acao.texto}</Link>;
}

export default async function Inicio({ searchParams }: { searchParams: Promise<{ exemplos?: string }> }) {
  const s = await exigirPermissaoTela('inicio.ver');
  const hoje = hojeNoFuso();
  const [dados, pendencias, painel, aceitos, vendasDeTeste] = await comEmpresa(contexto(s), async (tx) => {
    const d = await lerDadosInicio(tx);
    return [
      d, await lerPendencias(tx, s.permissoes, hoje), await lerPainel(tx, s.permissoes, hoje),
      pode(s.permissoes, 'venda.ver') ? await contarAceitos(tx) : 0,
      // o aviso das vendas de teste só aparece para quem apaga os exemplos
      d.exemplos > 0 && pode(s.permissoes, 'config.loja') ? (await contarExemplos(tx)).vendasDeTeste : 0,
    ] as const;
  });
  const passos = passosPrimeiroAcesso(dados);
  const resumo = resumoPassos(passos);
  const linhas = linhasPendencias(pendencias, s.permissoes, s.empresaNome);
  const daHoje = numerosHoje(painel.hoje);
  const doMes = numerosMes(painel.mes, hoje, pode(s.permissoes, 'dados.custo_lucro'), pode(s.permissoes, 'relatorios.ver') ? '/relatorios/painel' : undefined);
  const ocultar = (await cookies()).get('ocultar_valores')?.value === '1';
  const { exemplos: avisoExemplos } = await searchParams;
  const vende = pode(s.permissoes, 'venda.criar');

  return (
    <div className="pagina pagina-inicio">
      <div className="topo-inicio">
        {resumo.completo ? (
          <header className="saudacao">
            <span>{dataPorExtenso(hoje)}</span>
            <h1>{saudacao(horaNoFuso())}, {s.usuarioNome.split(' ')[0]}</h1>
          </header>
        ) : (
          // primeiro acesso (protótipo, tela 10): boas-vindas até a loja fazer os passos
          <header className="saudacao boas-vindas">
            <h1>Bem-vindo, {s.usuarioNome.split(' ')[0]}</h1>
            <p>{subtituloBoasVindas(resumo.total - resumo.feitos, dados.exemplos > 0)}</p>
          </header>
        )}
        <AbrirBusca onde="inicio" />
      </div>

      <div className="atalhos-inicio">
        {vende ? <Link href="/vender" className="atalho-vender">Vender</Link> : null}
        {pode(s.permissoes, 'estoque.entrada') ? <Link href="/estoque/entrada" className="atalho">Entrada de aparelhos</Link> : null}
        {pode(s.permissoes, 'os.criar') ? <Link href="/assistencia/nova" className="atalho">Nova OS</Link> : null}
        {vende ? <Link href="/calculadora" className="atalho">Calculadora</Link> : null}
      </div>

      <AvisoOrcamentos aceitos={aceitos} />
      <AvisoExemplos aviso={avisoExemplos} />
      {/* com a lista aberta, os exemplos ficam no "O que já vem pronto" */}
      {dados.exemplos > 0 && resumo.completo ? (
        <section className="painel aviso-exemplo" aria-labelledby="t-exemplo">
          <h2 id="t-exemplo">Sua loja está com dados de exemplo</h2>
          <p className="discreto">
            Aparelhos, acessórios, clientes e um fornecedor fictícios, marcados como "Exemplo", para você ver o sistema funcionando.
            Quando quiser começar de verdade, apague tudo de uma vez.
          </p>
          {pode(s.permissoes, 'config.loja')
            ? <ApagarExemplos idPrefixo="inicio-exemplos" voltar="inicio" vendasDeTeste={vendasDeTeste} />
            : <p className="discreto">Peça ao dono da loja para apagar os dados de exemplo.</p>}
        </section>
      ) : null}

      <ComecarAUsar passos={passos} dados={dados} permissoes={s.permissoes} vendasDeTeste={vendasDeTeste}
        suporte={linkSuporte(process.env.SUPORTE_WHATSAPP, { loja: s.empresaNome, usuario: s.usuarioNome })} />

      <div className="painel-inicio">
        {vePendencias(s.permissoes) ? (
          <section className="pendencias" aria-labelledby="t-pendencias">
            <h2 id="t-pendencias">Precisa de você hoje</h2>
            {linhas.length === 0 ? <p className="pendencias-vazio">Nada pendente por agora.</p> : (
              <ul>
                {linhas.map((l) => (
                  <li key={l.chave} className="pendencia">
                    <span aria-hidden="true" className={`ponto ponto-${l.cor}`} />
                    <div className="pendencia-textos"><strong>{l.titulo}</strong><span>{l.detalhe}</span></div>
                    <AcaoPendencia acao={l.acao} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : null}
        {daHoje || doMes ? <aside className="numeros-inicio" aria-label="Números da loja"><PainelNumeros hoje={daHoje} mes={doMes} ocultoInicial={ocultar} /></aside> : null}
      </div>
    </div>
  );
}
