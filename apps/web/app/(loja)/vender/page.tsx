import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { itensAtivos, pode } from '@gestorcell/core';
import { checklistDaLoja, lerMargensAlvo } from '@/lib/checklist/dados.ts';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { avisoDoCaixa, caixaAbertoId } from '@/lib/caixa/dados.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { opcoesAtivas } from '@/lib/listas/dados.ts';
import { listarMaquininhas } from '@/lib/maquininhas/dados.ts';
import { configVenda } from '@/lib/vendas/dados.ts';
import { listarEsperas, prepararVenda, retomarEspera } from '@/lib/vendas/espera.ts';
import { AvisoOrcamentos } from '@/components/AvisoOrcamentos.tsx';
import { contarAceitos, retomarOrcamento } from '@/lib/orcamentos/dados.ts';
import { numeroOv } from '@/lib/orcamentos/regras.ts';
import { descartarEsperaAcao } from '@/lib/vendas/acoes.ts';
import { formatarReais } from '@gestorcell/core';
import { opcoesDaEntrada } from '@/lib/entrada/salvar.ts';
import { nomeAparelho } from '@/lib/formato.ts';
import { VenderComEnvio } from './VenderComEnvio.tsx';

export const metadata: Metadata = { title: 'Vender · Givtec' };

export default async function Vender({ searchParams }: { searchParams: Promise<{ espera?: string; guardada?: string; orcamento?: string; orcado?: string; aparelho?: string; cliente?: string }> }) {
  const s = await exigirPermissaoTela('venda.criar');
  const { espera, guardada, orcamento, orcado, aparelho, cliente } = await searchParams;
  const verCusto = pode(s.permissoes, 'dados.custo_lucro');
  // protótipo: o lucro abre escondido; quem escolheu "Mostrar" (aqui ou no Início) vê aberto
  const lucroOculto = (await cookies()).get('ocultar_valores')?.value !== '0';
  const dados = await comEmpresa(contexto(s), async (tx) => ({
    caixa: await caixaAbertoId(tx),
    avisoCaixa: await avisoDoCaixa(tx),
    maquininhas: await listarMaquininhas(tx, true),
    origens: await opcoesAtivas(tx, 'origem_cliente'),
    config: await configVenda(tx),
    checklistTroca: itensAtivos(await checklistDaLoja(tx, 'troca')),
    margens: await lerMargensAlvo(tx),
    modelos: (await opcoesDaEntrada(tx)).modelos,
    esperas: await listarEsperas(tx),
    retomada: orcamento ? null : espera ? await retomarEspera(tx, espera, verCusto) : null,
    // atalhos da ficha do aparelho e do cliente: venda nova já preenchida
    preparada: orcamento || espera ? null : await prepararVenda(tx, { aparelho, cliente }, verCusto),
    doOrcamento: orcamento ? await retomarOrcamento(tx, orcamento, verCusto, pode(s.permissoes, 'venda.editar_preco')) : null,
    aceitos: pode(s.permissoes, 'venda.ver') ? await contarAceitos(tx) : 0,
  }));
  return (
    <div className="pagina pagina-larga pagina-vender">
      <header className="cabecalho-vender">
        <h1>Nova venda</h1>
        <span className="discreto">
          {dados.caixa ? `Caixa aberto · ${s.usuarioNome}` : 'Caixa fechado'}
          {pode(s.permissoes, 'venda.ver') ? <> · <Link href="/vendas">Vendas de hoje</Link></> : null}
        </span>
      </header>
      {dados.avisoCaixa.esquecido ? (
        <p className="aviso-atencao" role="status">
          <b>Caixa aberto há mais de 24 horas</b> (desde {dados.avisoCaixa.desde}). <Link href="/caixa">Feche o caixa</Link> e abra outro para não misturar dias diferentes.
        </p>
      ) : null}
      {guardada ? <p className="aviso-ok" role="status">Venda guardada. Retome quando o cliente voltar.</p> : null}
      {orcado && /^\d{1,9}$/.test(orcado) ? <p className="aviso-ok" role="status">Orçamento {numeroOv(Number(orcado))} salvo.</p> : null}
      {orcamento && !dados.doOrcamento ? <p className="aviso" role="status">Este orçamento não existe mais ou já foi vendido ou cancelado.</p> : null}
      {dados.doOrcamento ? (
        <p className="aviso" role="status">
          Vendendo pelo orçamento {numeroOv(dados.doOrcamento.orcamento.numero)}.
          {dados.doOrcamento.orcamento.vencido ? ' Ele já venceu: confira os preços com o cliente.' : ''}
          {dados.doOrcamento.orcamento.precoMudou ? ' O preço de algum item mudou desde o orçamento: o carrinho está com o preço de hoje.' : ''}
        </p>
      ) : <AvisoOrcamentos aceitos={dados.aceitos} />}
      {dados.preparada && dados.preparada.indisponiveis > 0 ? <p className="aviso" role="status">Este aparelho não está à venda agora (vendido, reservado em outra venda ou baixado). Confira a situação na ficha.</p> : null}
      {dados.esperas.length > 0 && !dados.retomada && !dados.doOrcamento && !dados.preparada ? (
        <section className="painel" aria-labelledby="t-espera">
          <h2 id="t-espera">Vendas em espera</h2>
          <ul className="lista-escolha">
            {dados.esperas.map((e) => (
              <li key={e.id} className="linha-historico">
                <span className="forte">{e.descricao}</span>
                <span className="numero">{formatarReais(e.total)} · {e.itens} {e.itens === 1 ? 'item' : 'itens'}</span>
                <span className="discreto">{e.quem ?? ''}</span>
                <Link href={`/vender?espera=${e.id}`} className="botao-neutro botao-pequeno" aria-label={`Retomar ${e.descricao}`}>Retomar</Link>
                <form action={descartarEsperaAcao}>
                  <input type="hidden" name="id" value={e.id} />
                  <button type="submit" className="link-botao link-perigo" aria-label={`Descartar ${e.descricao}`}>Descartar</button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {!dados.caixa ? (
        <section className="painel">
          <p className="estado-vazio">O caixa está fechado. Abra o caixa para começar a vender.</p>
          <Link href="/caixa" className="botao-principal botao-pequeno">Abrir caixa</Link>
        </section>
      ) : (
        <VenderComEnvio
          key={dados.doOrcamento?.id ?? dados.retomada?.id ?? (dados.preparada ? `preparada:${aparelho ?? ''}:${cliente ?? ''}` : 'nova')}
          chavePdv={dados.doOrcamento?.id ?? dados.retomada?.id ?? 'nova'}
          empresaId={s.empresaId}
          usuarioId={s.usuarioId}
          caixaId={dados.caixa}
          inicial={dados.doOrcamento ?? dados.retomada ?? dados.preparada}
          orcamentoId={dados.doOrcamento?.id ?? null}
          maquininhas={dados.maquininhas.map((m) => ({ id: m.id, nome: m.nome, debitoBps: m.debitoBps, creditoBps: m.creditoBps, padrao: m.padrao, prazoDebitoDias: m.prazoDebitoDias, prazoCreditoDias: m.prazoCreditoDias }))}
          origens={dados.origens}
          modelos={dados.modelos.map((m) => ({ id: m.id, rotulo: nomeAparelho({ nome: m.nome, capacidade_gb: m.capacidadeGb, cor: m.cor }) }))}
          descontoMaximoBps={dados.config.descontoMaximoBps}
          checklistTroca={dados.checklistTroca}
          margensTroca={{ seminovo: dados.margens.seminovo, usado: dados.margens.usado }}
          loja={s.empresaNome}
          lucroOculto={lucroOculto}
          pode={{
            editarPreco: pode(s.permissoes, 'venda.editar_preco'),
            descontoAcima: pode(s.permissoes, 'venda.desconto_acima_limite'),
            verLucro: verCusto,
            cadastrarProduto: pode(s.permissoes, 'estoque.entrada'),
            definirLimite: pode(s.permissoes, 'financeiro.editar'),
            lancarContas: pode(s.permissoes, 'financeiro.editar'),
          }}
        />
      )}
    </div>
  );
}
