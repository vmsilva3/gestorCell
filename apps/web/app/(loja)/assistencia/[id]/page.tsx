import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { bloqueioDoCancelamento, formatarReais, formatarWhatsapp, osEncerrada, pode, ROTULO_STATUS_OS, valorDoSinal } from '@gestorcell/core';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { lerOs, tecnicosDaLoja } from '@/lib/os/dados.ts';
import { listarServicos, lerOrcamento } from '@/lib/os/orcamento.ts';
import { Orcamento } from './Orcamento.tsx';
import { Entregar } from './Entregar.tsx';
import { caixaAbertoId } from '@/lib/caixa/dados.ts';
import { listarMaquininhas } from '@/lib/maquininhas/dados.ts';
import { garantiaReparoPadrao } from '@/lib/os/entrega.ts';
import { configPix, sinalDaOs } from '@/lib/os/sinal.ts';
import { Sinal } from './Sinal.tsx';
import { headers } from 'next/headers';
import { Fotos } from '@/components/Fotos.tsx';
import { origemDoApp } from '@/lib/cadastro/regras.ts';
import { armazemSupabase } from '@/lib/fotos/armazem.ts';
import { assinarFotos, listarFotos } from '@/lib/fotos/dados.ts';
import { qrCodeSvg } from '@/lib/os/qr.ts';
import { MoverOs } from '../MoverOs.tsx';
import { Anotar, TecnicoPrevisao } from './AcoesEquipe.tsx';
import { BotoesOs, VerSenha } from './AcoesOs.tsx';
import { CancelarOs } from './CancelarOs.tsx';

export const metadata: Metadata = { title: 'OS · Givtec' };
const ESTADO: Record<string, string> = { ok: 'Ok', problema: 'Problema', nao_testado: 'Não testado' };

export default async function FichaOs({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ nova?: string; cancelada?: string }> }) {
  const s = await exigirPermissaoTela('os.ver');
  const [{ id }, { nova, cancelada }] = await Promise.all([params, searchParams]);
  const podeMexer = pode(s.permissoes, 'os.criar');
  const podeReceber = pode(s.permissoes, 'venda.criar');
  const [os, tecnicos, orcamento, servicos, entrega, guardadas] = await comEmpresa(contexto(s), async (tx) => [
    await lerOs(tx, id), podeMexer ? await tecnicosDaLoja(tx) : [], await lerOrcamento(tx, id), podeMexer ? await listarServicos(tx, true) : [],
    podeMexer ? { caixaAberto: Boolean(await caixaAbertoId(tx)), maquininhas: await listarMaquininhas(tx, true), garantia: await garantiaReparoPadrao(tx),
      sinal: await sinalDaOs(tx, id), sinalBps: (await configPix(tx)).sinalBps } : null,
    await listarFotos(tx, id, 'os'),
  ] as const);
  if (!os || !orcamento) notFound();
  const fotos = await assinarFotos(armazemSupabase, guardadas);
  const h = await headers();
  const linkFotos = `${origemDoApp(process.env, h.get('x-forwarded-host') ?? h.get('host'), h.get('x-forwarded-proto'))}/assistencia/${os.id}/fotos`;
  const podeFotografar = podeMexer && !osEncerrada(os.status);
  const numero = `OS ${String(os.numero).padStart(6, '0')}`;
  return (
    <div className="pagina">
      <header className="cabecalho-pagina">
        <Link href="/assistencia" className="voltar">‹ Assistência</Link>
        <h1>{numero} · {os.aparelho}</h1>
        <p className="discreto">
          <span className={`situacao situacao-os-${os.status}`}>{ROTULO_STATUS_OS[os.status]}</span>
          {' '}Aberta em {os.quando}{os.criadoPor ? ` por ${os.criadoPor}` : ''}{os.tipo === 'garantia' ? ` · Retorno em garantia da OS ${os.origemNumero}` : ''}
        </p>
      </header>
      {nova ? <p className="aviso-ok" role="status">{numero} aberta. Imprima ou mande o comprovante de entrada ao cliente.</p> : null}
      {cancelada && os.status === 'cancelada' ? <p className="aviso-ok" role="status">{numero} cancelada. O motivo ficou no histórico.</p> : null}
      <section className="painel" aria-labelledby="t-comprovante">
        <h2 id="t-comprovante">Comprovante de entrada</h2>
        <BotoesOs id={os.id} temWhatsapp={Boolean(os.cliente.whatsapp)} podeGerarLink={pode(s.permissoes, 'os.criar')} />
      </section>
      {entrega && (os.status === 'pronto' || os.status === 'sem_conserto') ? (
        <section className="painel" aria-labelledby="t-entregar-os">
          <h2 id="t-entregar-os">Entregar ao cliente</h2>
          <Entregar osId={os.id} cobrar={os.status === 'pronto' && orcamento.total > 0} total={orcamento.total}
            maquininhas={entrega.maquininhas.map((m) => ({ id: m.id, nome: m.nome, parcelas: m.creditoBps.length, padrao: m.padrao }))}
            garantiaPadrao={entrega.garantia} caixaAberto={entrega.caixaAberto} podeVender={podeReceber}
            sinal={os.status === 'pronto' ? entrega.sinal?.valor ?? 0 : 0} />
        </section>
      ) : null}
      {entrega && !osEncerrada(os.status) && (entrega.sinal || (podeReceber && os.status !== 'sem_conserto' && (orcamento.situacao === 'enviado' || orcamento.situacao === 'aprovado'))) ? (
        <section className="painel" aria-labelledby="t-sinal-os">
          <h2 id="t-sinal-os">Sinal</h2>
          <Sinal osId={os.id} sinal={entrega.sinal} podeReceber={podeReceber} sugerido={valorDoSinal(orcamento.totalEnviado ?? 0, entrega.sinalBps)} />
        </section>
      ) : null}
      {os.entrega ? (
        <section className="painel" aria-labelledby="t-entrega-os">
          <h2 id="t-entrega-os">Entrega</h2>
          <dl className="lista-dados">
            <dt>Entregue em</dt><dd>{os.entrega.quando}</dd>
            {os.entrega.venda_numero && os.vendaId ? <><dt>Pagamento</dt><dd><Link href={`/vendas/${os.vendaId}`}>VD {String(os.entrega.venda_numero).padStart(6, '0')} · {formatarReais(os.entrega.total ?? 0)}</Link></dd></> : null}
            <dt>Garantia do reparo</dt><dd>{os.entrega.garantia_fim ? `Até ${os.entrega.garantia_fim} (${os.entrega.garantia_dias} dias)` : 'Sem garantia'}</dd>
            {os.entrega.laudo ? <><dt>Laudo</dt><dd>{os.entrega.laudo}</dd></> : null}
          </dl>
        </section>
      ) : null}
      <section className="painel" aria-labelledby="t-orcamento-os">
        <h2 id="t-orcamento-os">Orçamento</h2>
        <Orcamento osId={os.id} status={os.status} podeMexer={podeMexer} orcamento={orcamento} servicos={servicos} />
      </section>
      {podeMexer && !osEncerrada(os.status) ? (
        <section className="painel" aria-labelledby="t-andamento-os">
          <h2 id="t-andamento-os">Andamento</h2>
          <div className="colunas">
            <div className="painel-largo"><MoverOs key={os.status} id={os.id} status={os.status} numero={numero} /></div>
            <div className="coluna-acoes"><TecnicoPrevisao id={os.id} tecnicos={tecnicos} tecnicoId={os.tecnicoId} previsao={os.previsaoIso} /></div>
          </div>
          <Anotar id={os.id} />
        </section>
      ) : null}
      <div className="colunas">
        <section className="painel painel-largo" aria-labelledby="t-dados-os">
          <h2 id="t-dados-os">Aparelho e defeito</h2>
          <dl className="lista-dados">
            <dt>Cliente</dt><dd>{os.cliente.nome}{os.cliente.whatsapp ? ` · ${formatarWhatsapp(os.cliente.whatsapp)}` : ''}</dd>
            <dt>Aparelho</dt><dd>{os.itemId ? <Link href={`/estoque/${os.itemId}`}>{os.aparelho}</Link> : os.aparelho}</dd>
            {os.imei ? <><dt>IMEI</dt><dd className="numero">{os.imei}</dd></> : null}
            {os.serial ? <><dt>Série</dt><dd className="numero">{os.serial}</dd></> : null}
            <dt>Defeito</dt><dd>{os.defeitos.length ? os.defeitos.join(', ') : '—'}</dd>
            {os.relato ? <><dt>Relato</dt><dd>{os.relato}</dd></> : null}
            {os.acessorios ? <><dt>Deixou junto</dt><dd>{os.acessorios}</dd></> : null}
            <dt>Senha</dt><dd>{os.senhaTipo === 'nenhuma' ? 'Não informada' : <>{os.senhaTipo === 'padrao' ? 'Desenho' : 'Senha'} · {pode(s.permissoes, 'os.criar') ? <VerSenha id={os.id} /> : 'guardada'}</>}</dd>
            {os.risco ? <><dt>Risco</dt><dd>{os.risco}</dd></> : null}
            <dt>Previsão</dt><dd>{os.previsao ?? '—'}</dd>
            <dt>Técnico</dt><dd>{os.tecnico ?? 'A definir'}</dd>
          </dl>
          <h3 className="subtitulo">Como chegou</h3>
          <ul className="lista-checklist-os">
            {os.checklistItens.map((i) => <li key={i.chave}><span>{i.rotulo}</span> <span className={os.checklist[i.chave] === 'problema' ? 'texto-alerta forte' : 'discreto'}>{ESTADO[os.checklist[i.chave] ?? 'nao_testado']}</span></li>)}
          </ul>
        </section>
        <section className="painel coluna-acoes" aria-labelledby="t-hist-os">
          <h2 id="t-hist-os">Histórico</h2>
          <ol className="lista-escolha">
            {os.historico.map((h, n) => (
              <li key={n} className="linha-historico">
                <span className="numero discreto">{h.quando}</span>
                <span>
                  {h.para ? (h.de ? `${ROTULO_STATUS_OS[h.de]} → ${ROTULO_STATUS_OS[h.para]}` : `Aberta em ${ROTULO_STATUS_OS[h.para]}`) : null}
                  {h.para && h.nota ? <br /> : null}
                  {h.nota ? <span className={h.para ? 'discreto' : undefined}>{h.nota}</span> : null}
                </span>
                <span className="discreto">{h.quem ?? ''}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>
      <div className="colunas">
        <div className="painel-largo">
          <Fotos itemId={os.id} fotos={fotos} alvo="os" podeEditar={podeFotografar} />
        </div>
        {podeFotografar ? (
          <section className="painel qr-fotos" aria-labelledby="t-qr-fotos">
            <h2 id="t-qr-fotos">Fotografar pelo celular</h2>
            {/* SVG gerado no servidor pela bwip-js a partir do link desta OS */}
            <div className="qr-codigo" role="img" aria-label="QR Code para abrir as fotos da OS no celular" dangerouslySetInnerHTML={{ __html: qrCodeSvg(linkFotos) }} />
            <p className="ajuda">Aponte a câmera do celular para o código. Entre com o seu usuário, se pedir, e tire as fotos: elas aparecem aqui.</p>
            <Link href={`/assistencia/${os.id}/fotos`}>Abrir a página de fotos</Link>
          </section>
        ) : null}
      </div>
      {pode(s.permissoes, 'os.cancelar') && !osEncerrada(os.status) ? (
        <CancelarOs id={os.id} numero={numero} bloqueio={bloqueioDoCancelamento(os.status, Boolean(entrega?.sinal))} />
      ) : null}
    </div>
  );
}
