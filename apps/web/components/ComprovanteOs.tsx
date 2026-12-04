import { checklistComProprios, formatarCnpj, itensDoRegistro, formatarReais, formatarWhatsapp, ROTULO_STATUS_OS, termoEntradaOs, termoGarantiaReparo } from '@gestorcell/core';
import type { OsPublica } from '@/lib/db/index.ts';
import { TabelaOrcamento } from './OrcamentoOs.tsx';

const ESTADO: Record<string, string> = { ok: 'ok', problema: 'com problema', nao_testado: 'não testado' };

/** Comprovante de entrada da OS: o mesmo para imprimir e para o link do cliente. */
export function ComprovanteOs({ os, formato, mostrarHistorico = false }: { os: OsPublica; formato: 'a4' | '80mm'; mostrarHistorico?: boolean }) {
  const numero = `OS ${String(os.numero).padStart(6, '0')}`;
  return (
    <article className={formato === '80mm' ? 'recibo recibo-80mm' : 'recibo recibo-a4'} aria-label={`Comprovante da ${numero}`}>
      <header className="recibo-topo">
        <strong className="recibo-loja">{os.loja.nome}</strong>
        {os.loja.cnpj ? <span>CNPJ {formatarCnpj(os.loja.cnpj)}</span> : null}
        {os.loja.endereco ? <span>{os.loja.endereco}</span> : null}
        {os.loja.whatsapp ? <span>WhatsApp {formatarWhatsapp(os.loja.whatsapp)}</span> : null}
      </header>
      <h1 className="recibo-titulo">Comprovante de {os.entrega ? 'entrega' : 'entrada'} {numero}</h1>
      <p className="recibo-meta">{os.quando}{os.tipo === 'garantia' ? ' · Retorno em garantia' : ''}</p>
      <p className="recibo-meta">Situação: <strong>{ROTULO_STATUS_OS[os.status]}</strong>{os.previsao ? ` · Previsão: ${os.previsao}` : ''}</p>
      <dl className="recibo-totais">
        <dt>Cliente</dt><dd>{os.cliente}</dd>
        <dt>Aparelho</dt><dd>{os.aparelho}</dd>
        {os.imei ? <><dt>IMEI</dt><dd className="numero">{os.imei}</dd></> : null}
        {os.serial ? <><dt>Série</dt><dd className="numero">{os.serial}</dd></> : null}
        {os.defeitos.length ? <><dt>Defeito</dt><dd>{os.defeitos.join(', ')}</dd></> : null}
        {os.acessorios ? <><dt>Deixou junto</dt><dd>{os.acessorios}</dd></> : null}
        <dt>Senha</dt><dd>{os.tem_senha ? 'Informada (guardada com segurança)' : 'Não informada'}</dd>
      </dl>
      {os.relato ? <p><strong>Relato do cliente:</strong> {os.relato}</p> : null}
      <section className="recibo-termo" aria-label="Como o aparelho chegou">
        <h2>Como o aparelho chegou</h2>
        <p>{itensDoRegistro(checklistComProprios('os', os.checklist_proprios), os.checklist).map((i) => `${i.rotulo}: ${ESTADO[os.checklist[i.chave] ?? 'nao_testado']}`).join(' · ')}</p>
      </section>
      {os.orcamento && !mostrarHistorico ? (
        <section className="recibo-termo" aria-label="Orçamento">
          <h2>Orçamento{os.orcamento.aprovado_em ? ` · aprovado em ${os.orcamento.aprovado_em}` : os.orcamento.recusado_em ? ` · recusado em ${os.orcamento.recusado_em}` : ''}</h2>
          <TabelaOrcamento orcamento={os.orcamento} />
        </section>
      ) : null}
      {os.entrega ? (
        <section className="recibo-termo" aria-label="Entrega">
          <h2>Entrega</h2>
          <p>Entregue em {os.entrega.quando}{os.entrega.venda_numero ? ` · pago ${formatarReais(os.entrega.total ?? 0)} (VD ${String(os.entrega.venda_numero).padStart(6, '0')})` : ''}</p>
          {os.entrega.laudo ? <p><strong>Laudo:</strong> {os.entrega.laudo}</p> : null}
          <h2>Garantia do reparo</h2>
          {termoGarantiaReparo({ loja: os.loja.nome, dias: os.entrega.garantia_dias, ate: os.entrega.garantia_fim }).map((t, n) => <p key={n}>{t}</p>)}
        </section>
      ) : null}
      {mostrarHistorico && os.historico.length > 0 ? (
        <section className="recibo-termo" aria-label="Andamento">
          <h2>Andamento</h2>
          <ol className="andamento-os">
            {os.historico.map((h, n) => <li key={n}><strong>{ROTULO_STATUS_OS[h.status]}</strong> · {h.quando}</li>)}
          </ol>
        </section>
      ) : null}
      <section className="recibo-termo" aria-label="Termo de entrada">
        <h2>Termo de entrada</h2>
        {termoEntradaOs({ loja: os.loja.nome, risco: os.risco, diasRetirada: os.loja.dias_retirada }).map((p, n) => <p key={n}>{p}</p>)}
      </section>
      <div className="recibo-assinatura"><span>Assinatura do cliente</span></div>
    </article>
  );
}
