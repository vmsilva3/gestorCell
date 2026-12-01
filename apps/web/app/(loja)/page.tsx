import Link from 'next/link';
import { cookies } from 'next/headers';
import { dataPorExtenso, formatarReaisCurto, hojeNoFuso, horaNoFuso, nomeDoMes, mesAteAgora, pode, saudacao } from '@gestorcell/core';
import { AbrirBusca } from '@/components/AbrirBusca.tsx';
import { AvisarOs } from '@/components/AvisarOs.tsx';
import { AvisoOrcamentos } from '@/components/AvisoOrcamentos.tsx';
import { ComecarAUsar } from '@/components/ComecarAUsar.tsx';
import { ApagarExemplos, AvisoExemplos } from '@/components/DadosExemplo.tsx';
import { PainelNumeros, type NumerosHoje, type NumerosMes } from '@/components/PainelNumeros.tsx';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { formatarPercentual } from '@/lib/formato.ts';
import { lerDadosInicio, lerPainel, lerPendencias, type PainelInicio } from '@/lib/inicio/dados.ts';
import { passosPrimeiroAcesso } from '@/lib/inicio/passos.ts';
import { linhasPendencias, vePendencias, type LinhaPendencia } from '@/lib/inicio/pendencias.ts';
import { contarAceitos } from '@/lib/orcamentos/dados.ts';

function numerosHoje(h: PainelInicio['hoje']): NumerosHoje | null {
  if (h.qtd === null && h.dinheiro === undefined) return null;
  return {
    total: h.total === null ? null : formatarReaisCurto(h.total),
    vendas: h.qtd === null ? null : String(h.qtd),
    lucro: h.lucro === null ? null : formatarReaisCurto(h.lucro),
    caixa: h.dinheiro === undefined ? null : h.dinheiro === null ? 'Fechado' : formatarReaisCurto(h.dinheiro),
  };
}

function numerosMes(m: PainelInicio['mes'], hoje: string, verLucro: boolean): NumerosMes | null {
  if (!m) return null;
  const mes = nomeDoMes(hoje);
  const anterior = nomeDoMes(mesAteAgora(hoje).anterior.de);
  return {
    titulo: `${mes.charAt(0).toUpperCase()}${mes.slice(1)} até agora`,
    variacao: m.variacao === null ? null : m.variacao === 0 ? `igual a ${anterior}` : `${m.variacao > 0 ? '+' : ''}${m.variacao}% sobre ${anterior}`,
    queda: (m.variacao ?? 0) < 0,
    rotuloGrafico: `Vendas por dia de 1 a ${m.dias.length} de ${mes}; hoje em destaque`,
    alturas: m.alturas,
    faturamento: formatarReaisCurto(m.total),
    margem: !verLucro ? null : m.margemBps === null ? '—' : formatarPercentual(m.margemBps),
  };
}

function AcaoPendencia({ acao }: { acao: LinhaPendencia['acao'] }) {
  if (acao.tipo === 'avisar_os') return <AvisarOs id={acao.osId} texto={acao.texto} />;
  if (acao.tipo === 'externo') return <a href={acao.href} target="_blank" rel="noreferrer" className="botao-pendencia">{acao.texto}</a>;
  return <Link href={acao.href} className="botao-pendencia">{acao.texto}</Link>;
}

export default async function Inicio({ searchParams }: { searchParams: Promise<{ exemplos?: string }> }) {
  const s = await exigirPermissaoTela('inicio.ver');
  const hoje = hojeNoFuso();
  const [dados, pendencias, painel, aceitos] = await comEmpresa(contexto(s), async (tx) => [
    await lerDadosInicio(tx), await lerPendencias(tx, s.permissoes, hoje), await lerPainel(tx, s.permissoes, hoje),
    pode(s.permissoes, 'venda.ver') ? await contarAceitos(tx) : 0,
  ] as const);
  const linhas = linhasPendencias(pendencias, s.permissoes, s.empresaNome);
  const daHoje = numerosHoje(painel.hoje);
  const doMes = numerosMes(painel.mes, hoje, pode(s.permissoes, 'dados.custo_lucro'));
  const ocultar = (await cookies()).get('ocultar_valores')?.value === '1';
  const { exemplos: avisoExemplos } = await searchParams;
  const vende = pode(s.permissoes, 'venda.criar');

  return (
    <div className="pagina pagina-inicio">
      <div className="topo-inicio">
        <header className="saudacao">
          <span>{dataPorExtenso(hoje)}</span>
          <h1>{saudacao(horaNoFuso())}, {s.usuarioNome.split(' ')[0]}</h1>
        </header>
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

      <ComecarAUsar passos={passosPrimeiroAcesso(dados)} dados={dados} permissoes={s.permissoes} />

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
