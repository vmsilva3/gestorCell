import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { formatarImei, formatarReais, margemBps, pode, ROTULO_STATUS } from '@gestorcell/core';
import { EtiquetaImei } from '@/components/EtiquetaImei.tsx';
import { Sensivel, ValoresSensiveis } from '@/components/ValoresSensiveis.tsx';
import { lerFicha } from '@/lib/aparelho/ficha.ts';
import { podeDarBaixa, transicoesManuais } from '@/lib/aparelho/regras.ts';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { armazemSupabase } from '@/lib/fotos/armazem.ts';
import { assinarFotos, listarFotos } from '@/lib/fotos/dados.ts';
import { opcoesAtivas } from '@/lib/listas/dados.ts';
import { formatarPercentual, nomeAparelho, ROTULO_CONDICAO } from '@/lib/formato.ts';
import { AlterarPreco, DarBaixa, InformarImei, MudarSituacao } from './AcoesAparelho.tsx';
import { Fotos } from '@/components/Fotos.tsx';

export const metadata: Metadata = { title: 'Ficha do aparelho · GestorCell' };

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
  const [f, motivos, guardadas] = await comEmpresa(contexto(s), async (tx) =>
    [await lerFicha(tx, id, verCusto), podeBaixaPerfil ? await opcoesAtivas(tx, 'motivo_baixa') : [], await listarFotos(tx, id)] as const);
  if (!f) notFound();
  const fotos = await assinarFotos(armazemSupabase, guardadas);

  const nome = nomeAparelho({ nome: f.modelo, capacidade_gb: f.capacidadeGb, cor: f.cor });
  const custoTotal = f.custo === null ? null : f.custo + (f.custoExtra ?? 0);
  const podeEditar = pode(s.permissoes, 'estoque.editar');
  const opcoesSituacao = podeEditar ? transicoesManuais(f.status) : [];
  const podeBaixa = podeBaixaPerfil && podeDarBaixa(f.status);
  const precoAberto = podeEditar && f.status !== 'vendido' && f.status !== 'baixado';
  const detalhes = [
    f.imei2 ? `IMEI 2: ${formatarImei(f.imei2)}` : null,
    f.serial && f.imei1 ? `Série ${f.serial}` : null,
    f.bateria !== null ? `Bateria ${f.bateria}%` : null,
    ROTULO_CONDICAO[f.condicao] ?? f.condicao,
  ].filter(Boolean).join(' · ');

  const resultado = (
    <dl className="lista-dados">
      <dt>Preço de venda</dt><dd className="numero">{f.preco === null ? 'Sem preço' : formatarReais(f.preco)}</dd>
      {verCusto ? (
        <>
          <dt>Custo total</dt><dd className="numero"><Sensivel>{custoTotal === null ? '—' : formatarReais(custoTotal)}</Sensivel></dd>
          <dt>Margem</dt><dd className="numero"><Sensivel>{f.preco === null || custoTotal === null ? '—' : formatarPercentual(margemBps(f.preco, custoTotal))}</Sensivel></dd>
        </>
      ) : null}
    </dl>
  );

  const conteudo = (
    <>
      <section className="painel faixa-aparelho" aria-label="Identificação">
        <EtiquetaImei imei={f.imei1} serial={f.serial} />
        <span className={`situacao situacao-${f.status}`}>{ROTULO_STATUS[f.status]}</span>
        {f.exemplo ? <span className="situacao">Exemplo</span> : null}
        <span className="discreto">{detalhes}</span>
        {f.status === 'baixado' && f.motivoBaixa ? <span className="discreto">Motivo da baixa: {f.motivoBaixa}</span> : null}
      </section>
      {!f.imei1 && !f.serial && f.status !== 'vendido' && f.status !== 'baixado' && (pode(s.permissoes, 'estoque.editar') || pode(s.permissoes, 'venda.criar')) ? <InformarImei id={f.id} /> : null}

      <div className="colunas">
        <section className="painel painel-largo" aria-labelledby="t-historico">
          <h2 id="t-historico">Histórico</h2>
          <div className="tabela-rolavel">
            <table className="tabela">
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
        </section>

        <section className="painel coluna-acoes" aria-labelledby="t-valores">
          <h2 id="t-valores">Valores</h2>
          {resultado}
          {f.garantiaFim ? <p className="discreto">Garantia da loja até {dataHora(f.garantiaFim)}.</p> : null}
          {precoAberto ? <AlterarPreco id={f.id} atual={f.preco === null ? '' : formatarReais(f.preco).replace('R$ ', '')} /> : null}
          {opcoesSituacao.length > 0 ? <MudarSituacao id={f.id} opcoes={opcoesSituacao} /> : null}
          {podeBaixa ? <DarBaixa id={f.id} motivos={motivos} /> : null}
        </section>
      </div>

      <Fotos itemId={f.id} fotos={fotos} podeEditar={podeEditar} />
    </>
  );

  return (
    <div className="pagina">
      <header className="cabecalho-pagina">
        <Link href="/estoque" className="voltar">‹ Estoque</Link>
        <h1>{nome}</h1>
        <p className="discreto">Tudo o que aconteceu com este aparelho, da entrada até hoje.</p>
        {f.status !== 'vendido' && f.status !== 'baixado' ? (
          <p><Link href={`/etiquetas?a=${f.id}`} className="botao-neutro botao-pequeno">Imprimir etiqueta</Link></p>
        ) : null}
      </header>

      {verCusto ? <ValoresSensiveis rotulo="custo e margem">{conteudo}</ValoresSensiveis> : conteudo}
    </div>
  );
}
