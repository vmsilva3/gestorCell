import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { abaixoDaMargemAlvo, baixaDoSistema, ehCategoriaMargem, formatarImei, formatarReais, hojeNoFuso, lucroDoItem, margemBps, markupBps, pode, progressoGarantia, ROTULO_STATUS } from '@gestorcell/core';
import { EtiquetaImei } from '@/components/EtiquetaImei.tsx';
import { Sensivel, ValoresSensiveis } from '@/components/ValoresSensiveis.tsx';
import { lerFicha, marcadoresDaLoja } from '@/lib/aparelho/ficha.ts';
import { juntarSugestoes, podeDarBaixa, transicoesManuais } from '@/lib/aparelho/regras.ts';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { lerMargensAlvo } from '@/lib/checklist/dados.ts';
import { armazemSupabase } from '@/lib/fotos/armazem.ts';
import { assinarFotos, listarFotos } from '@/lib/fotos/dados.ts';
import { opcoesAtivas } from '@/lib/listas/dados.ts';
import { formatarPercentual, nomeAparelho, ROTULO_CONDICAO } from '@/lib/formato.ts';
import { AlterarPreco, DarBaixa, EstornarBaixa, InformarImei, Marcadores, MudarSituacao } from './AcoesAparelho.tsx';
import { Fotos } from '@/components/Fotos.tsx';

export const metadata: Metadata = { title: 'Ficha do aparelho · Givtec' };

/** "2026-11-26 14:23:11" → "26/11/2026 14:23"; "2026-11-20" → "20/11/2026". */
function dataHora(t: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(t);
  if (!m) return t;
  return `${m[3]}/${m[2]}/${m[1]}${m[4] ? ` ${m[4]}:${m[5]}` : ''}`;
}

export default async function FichaAparelho({ params }: { params: Promise<{ id: string }> }) {
  const s = await exigirPermissaoTela('estoque.ver');
  const { id } = await params;
  const verCusto = pode(s.permissoes, 'dados.custo_lucro');
  const podeBaixaPerfil = pode(s.permissoes, 'estoque.baixa');
  const podeEditar = pode(s.permissoes, 'estoque.editar');
  const [f, motivos, guardadas, sugestoes, margens] = await comEmpresa(contexto(s), async (tx) =>
    [await lerFicha(tx, id, verCusto), podeBaixaPerfil ? await opcoesAtivas(tx, 'motivo_baixa') : [], await listarFotos(tx, id),
      podeEditar ? juntarSugestoes(await opcoesAtivas(tx, 'marcador'), await marcadoresDaLoja(tx)) : [],
      verCusto ? await lerMargensAlvo(tx) : null] as const);
  if (!f) notFound();
  const fotos = await assinarFotos(armazemSupabase, guardadas);

  const nome = nomeAparelho({ nome: f.modelo, capacidade_gb: f.capacidadeGb, cor: f.cor });
  const custoTotal = f.custo === null ? null : f.custo + (f.custoExtra ?? 0);
  const alvo = margens && ehCategoriaMargem(f.condicao) ? margens[f.condicao] : null;
  const hoje = hojeNoFuso();
  const opcoesSituacao = podeEditar ? transicoesManuais(f.status) : [];
  const podeBaixa = podeBaixaPerfil && podeDarBaixa(f.status);
  const precoAberto = podeEditar && f.status !== 'vendido' && f.status !== 'baixado';
  const detalhes = [
    f.imei2 ? `IMEI 2: ${formatarImei(f.imei2)}` : null,
    f.serial && f.imei1 ? `Série ${f.serial}` : null,
    f.bateria !== null ? `Bateria ${f.bateria}%` : null,
    ROTULO_CONDICAO[f.condicao] ?? f.condicao,
  ].filter(Boolean).join(' · ');

  const emGarantia = f.garantiaFim !== null && f.garantiaFim >= hoje;
  const garantia = f.venda && f.garantiaFim ? progressoGarantia(f.venda.data, f.garantiaFim, hoje) : null;
  const v = f.venda;
  const lucro = v && v.custo !== null && v.taxa !== null ? lucroDoItem(v.valor, v.custo, v.taxa) : null;
  const naVenda = f.status === 'disponivel' || f.status === 'reservado';
  const podeVender = naVenda && pode(s.permissoes, 'venda.criar') && Boolean(f.imei1 || f.serial);
  const podeOs = f.status === 'vendido' && emGarantia && pode(s.permissoes, 'os.criar');
  const imprimivel = f.status !== 'vendido' && f.status !== 'baixado';
  const temEdicao = precoAberto || opcoesSituacao.length > 0;

  // a lista curta do celular não mostra fornecedor nem markup: aqui eles ficam à vista
  const fornecedor = f.entrada?.tipo === 'compra' && f.entrada.fornecedor
    ? <><dt className="so-celular">Fornecedor</dt><dd className="so-celular">{f.entrada.fornecedor}</dd></> : null;
  const markupVenda = v && v.custo !== null ? markupBps(v.valor, v.custo) : null;

  const resultado = v ? (
    <dl className="lista-resumo">
      {verCusto ? <><dt>Custo total</dt><dd className="numero"><Sensivel>{v.custo === null ? '—' : formatarReais(v.custo)}</Sensivel></dd></> : null}
      <dt>Vendido por</dt><dd className="numero">{formatarReais(v.valor)}</dd>
      {fornecedor}
      {verCusto ? (
        <>
          <dt>Taxa da maquininha</dt><dd className="numero"><Sensivel>{v.taxa ? `− ${formatarReais(v.taxa)}` : formatarReais(0)}</Sensivel></dd>
          <dt>Lucro</dt><dd className="numero"><Sensivel><b className="texto-lucro">{lucro ? formatarReais(lucro.lucro) : '—'}</b></Sensivel></dd>
          <dt className="so-celular">Markup</dt><dd className="numero so-celular"><Sensivel>{markupVenda === null ? '—' : formatarPercentual(markupVenda)}</Sensivel></dd>
          <dt>Margem</dt><dd className="numero"><Sensivel>{lucro ? formatarPercentual(lucro.margem) : '—'}</Sensivel></dd>
        </>
      ) : null}
    </dl>
  ) : (
    <dl className="lista-resumo">
      <dt>Preço de venda</dt><dd className="numero">{f.preco === null ? 'Sem preço' : formatarReais(f.preco)}</dd>
      {fornecedor}
      {verCusto ? (
        <>
          <dt>Custo total</dt><dd className="numero"><Sensivel>{custoTotal === null ? '—' : formatarReais(custoTotal)}</Sensivel></dd>
          <dt>Markup</dt><dd className="numero"><Sensivel>{f.preco === null || custoTotal === null ? '—' : (() => { const m = markupBps(f.preco, custoTotal); return m === null ? '—' : formatarPercentual(m); })()}</Sensivel></dd>
          <dt>Margem</dt><dd className="numero"><Sensivel>{f.preco === null || custoTotal === null ? '—' : formatarPercentual(margemBps(f.preco, custoTotal))}</Sensivel></dd>
          {alvo !== null ? (
            <><dt>Margem-alvo</dt><dd className="numero">{formatarPercentual(alvo)}{abaixoDaMargemAlvo(f.preco, custoTotal, alvo) ? <> · <span className="texto-alerta forte">abaixo da margem-alvo</span></> : null}</dd></>
          ) : null}
        </>
      ) : null}
    </dl>
  );

  const conteudo = (
    <>
      <section className="painel faixa-aparelho" aria-label="Identificação">
        <EtiquetaImei imei={f.imei1} serial={f.serial} />
        <span className={`situacao situacao-${f.status}`}>{ROTULO_STATUS[f.status]}</span>
        {emGarantia && f.status === 'vendido' ? <span className="situacao situacao-garantia">Em garantia</span> : null}
        {f.exemplo ? <span className="situacao">Exemplo</span> : null}
        <span className="discreto">{detalhes}</span>
        {f.status === 'baixado' && f.motivoBaixa ? <span className="discreto">Motivo da baixa: {f.motivoBaixa}</span> : null}
        {v?.cliente ? <span className="discreto">Cliente: <Link href={`/clientes?cliente=${v.cliente.id}#resumo`}>{v.cliente.nome}</Link></span> : null}
      </section>
      {!f.imei1 && !f.serial && naVenda && (podeEditar || pode(s.permissoes, 'venda.criar')) ? <InformarImei id={f.id} /> : null}

      <div className="colunas colunas-ficha">
        <section className="painel ficha-historico" aria-labelledby="t-historico">
          <h2 id="t-historico">Histórico</h2>
          <div className="tabela-rolavel">
            <table className="tabela tabela-clientes">
              <thead><tr><th scope="col">Data</th><th scope="col">O que aconteceu</th><th scope="col">Quem</th>{verCusto ? <th scope="col" className="direita">Valor</th> : null}</tr></thead>
              <tbody>
                {f.historico.map((h, n) => (
                  <tr key={n}>
                    <td data-rotulo="Data" className="numero">{dataHora(h.quando)}</td>
                    <td data-rotulo="O que aconteceu">{h.oQue}</td>
                    <td data-rotulo="Quem">{h.quem ?? 'Sistema'}</td>
                    {verCusto ? <td data-rotulo="Valor" className="direita numero">{h.valor === null ? '—' : <Sensivel>{formatarReais(h.valor)}</Sensivel>}</td> : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {f.entrada?.tipo === 'cliente' && pode(s.permissoes, 'estoque.entrada') ? (
            <p><Link href={`/termo-compra/${f.entrada.id}`} className="link-acao">Ver termo de compra (EN {String(f.entrada.numero).padStart(6, '0')})</Link></p>
          ) : null}
        </section>

        <section className="painel ficha-resultado" aria-labelledby="t-valores">
          <h2 id="t-valores">{v ? 'Resultado' : 'Valores'}</h2>
          {resultado}
          {garantia ? (
            <>
              <div className="divisor" />
              <h3 className="titulo-resumo">Garantia</h3>
              <div className="garantia-barra" role="img" aria-label={`${garantia.restantes} dias de garantia restantes`}>
                <span style={{ width: `${garantia.usadoBps / 100}%` }} />
              </div>
              <span className="garantia-texto">{garantia.restantes ? <><b>{garantia.restantes} {garantia.restantes === 1 ? 'dia restante' : 'dias restantes'}</b> · até {dataHora(f.garantiaFim!)}</> : <>Garantia vencida em {dataHora(f.garantiaFim!)}</>}</span>
            </>
          ) : f.garantiaFim ? <p className="discreto">Garantia da loja até {dataHora(f.garantiaFim)}.</p> : null}
          <div className="divisor" />
          <h3 className="titulo-resumo">Etiquetas da loja</h3>
          <Marcadores id={f.id} marcadores={f.marcadores} sugestoes={sugestoes} podeEditar={podeEditar} />
          {podeOs || imprimivel ? (
            <>
              <div className="divisor" />
              <div className="linha-acao">
                {podeOs ? <Link href={`/assistencia/nova?aparelho=${f.id}`} className="botao-neutro">Abrir OS de garantia</Link> : null}
                {imprimivel ? <Link href={`/etiquetas?a=${f.id}`} className="botao-neutro">Imprimir etiqueta</Link> : null}
              </div>
            </>
          ) : null}
        </section>
      </div>

      {temEdicao ? (
        <section className="painel" id="editar" aria-labelledby="t-editar">
          <h2 id="t-editar">Editar</h2>
          <div className="colunas">
            {precoAberto ? <AlterarPreco id={f.id} atual={f.preco === null ? '' : formatarReais(f.preco).replace('R$ ', '')} /> : null}
            {opcoesSituacao.length > 0 ? <MudarSituacao id={f.id} opcoes={opcoesSituacao} /> : null}
          </div>
        </section>
      ) : null}

      {podeBaixa ? (
        <section className="painel" aria-labelledby="t-baixa">
          <h2 id="t-baixa">Baixa de estoque</h2>
          <p className="discreto">Para aparelho que saiu sem venda. Fica no relatório de baixas.</p>
          <DarBaixa id={f.id} motivos={motivos} aparelho={nome} custo={verCusto && custoTotal !== null ? formatarReais(custoTotal) : null} />
        </section>
      ) : null}

      {f.status === 'baixado' && pode(s.permissoes, 'estoque.estornar_baixa') ? (
        <section className="painel" aria-labelledby="t-estorno">
          <h2 id="t-estorno">Estornar baixa</h2>
          {baixaDoSistema(f.motivoBaixa) ? (
            <p className="discreto">Esta baixa foi feita pelo sistema: o aparelho voltou ao cliente. Para trazê-lo de volta, faça uma entrada nova.</p>
          ) : (
            <>
              <p className="discreto">Para baixa feita por engano. O aparelho volta ao estoque como &quot;Em revisão&quot; e a baixa continua no histórico.</p>
              <EstornarBaixa id={f.id} aparelho={nome} />
            </>
          )}
        </section>
      ) : null}

      <Fotos itemId={f.id} fotos={fotos} podeEditar={podeEditar} />
    </>
  );

  return (
    <div className="pagina pagina-ficha-aparelho">
      <header className="cabecalho-pagina cabecalho-com-acoes">
        <div>
          <Link href="/estoque" className="voltar">‹ Estoque</Link>
          <h1>{nome}</h1>
          <p className="discreto">Ficha do aparelho: tudo o que aconteceu com este IMEI, da entrada à garantia.</p>
        </div>
        {temEdicao || podeVender ? (
          <div className="acoes-cabecalho">
            {temEdicao ? <a href="#editar" className="botao-neutro">Editar</a> : null}
            {podeVender ? <Link href={`/vender?aparelho=${f.id}`} className="botao-principal">Nova venda com este aparelho</Link> : null}
          </div>
        ) : null}
      </header>

      {verCusto ? <ValoresSensiveis rotulo="custo e lucro">{conteudo}</ValoresSensiveis> : conteudo}
    </div>
  );
}
