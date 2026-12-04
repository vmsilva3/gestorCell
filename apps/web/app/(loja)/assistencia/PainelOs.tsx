import Link from 'next/link';
import { etapaSeguinteOs, formatarReais, formatarWhatsapp, resumoChecklistOs, ROTULO_STATUS_OS } from '@gestorcell/core';
import type { OsNaTela } from '@/lib/os/dados.ts';
import type { OrcamentoDaOs } from '@/lib/os/orcamento.ts';
import { qrCodeSvg } from '@/lib/os/qr.ts';
import { MoverOs } from './MoverOs.tsx';
import { AvancarOs, WhatsappOs } from './AcoesQuadro.tsx';

/** Painel ao lado do quadro (protótipo, tela 4): resumo da OS escolhida e a próxima ação. */
export function PainelOs({ os, orcamento, fotos, garantia, linkFotos, podeMexer }: {
  os: OsNaTela; orcamento: OrcamentoDaOs; fotos: number; garantia: number; linkFotos: string; podeMexer: boolean;
}) {
  const numero = `OS ${String(os.numero).padStart(6, '0')}`;
  const pecas = orcamento.itens.filter((i) => i.tipo === 'peca').reduce((t, i) => t + i.precoUnitario * i.quantidade, 0);
  const servicos = orcamento.itens.filter((i) => i.tipo === 'servico').reduce((t, i) => t + i.precoUnitario * i.quantidade, 0);
  const temItens = orcamento.itens.length > 0;
  const etapa = etapaSeguinteOs(os.status);
  const defeito = [os.defeitos.join(', '), os.relato].filter(Boolean).join('. ');
  const link = {
    rascunho: 'Monte o orçamento na ficha e envie: o cliente vê, aprova e paga o sinal por Pix no próprio celular. A situação muda sozinha.',
    enviado: `Enviado em ${orcamento.enviadoEm}. Esperando o cliente aprovar pelo link.`,
    aprovado: `Cliente aprovou em ${orcamento.aprovadoEm}.`,
    recusado: `Cliente recusou em ${orcamento.recusadoEm}. Revise o orçamento na ficha.`,
  }[orcamento.situacao];

  return (
    <aside id="painel-os" className="painel painel-os" aria-labelledby="t-painel-os">
      <div className="topo-painel-os">
        <span className="discreto">{numero} · {ROTULO_STATUS_OS[os.status]}</span>
        <h2 id="t-painel-os">{os.aparelho}</h2>
        <span>{os.cliente.nome}{os.cliente.whatsapp ? ` · ${formatarWhatsapp(os.cliente.whatsapp)}` : ''}</span>
      </div>
      <div className="bloco-painel-os">
        <span className="forte">Defeito relatado</span>
        <span>{defeito || '—'}</span>
      </div>
      <div className="bloco-painel-os">
        <span className="forte">Checklist de entrada</span>
        <span>{resumoChecklistOs(os.checklist, os.checklistItens)}</span>
      </div>
      <dl className="valores-painel-os">
        <div><dt>Peças (do estoque)</dt><dd className="numero">{temItens ? formatarReais(pecas) : 'A definir'}</dd></div>
        <div><dt>Mão de obra</dt><dd className="numero">{temItens ? formatarReais(servicos) : 'A definir'}</dd></div>
        <div className="total-painel-os"><dt>Orçamento</dt><dd className="numero">{temItens ? formatarReais(orcamento.total) : 'A definir'}</dd></div>
      </dl>
      <div className="link-painel-os">
        <span className="forte">Link de aprovação para o cliente</span>
        <span>{link}</span>
      </div>
      <div className="fotos-painel-os">
        <div className="qr-painel-os" role="img" aria-label={`QR Code para tirar fotos da ${numero} pelo celular`} dangerouslySetInnerHTML={{ __html: qrCodeSvg(linkFotos) }} />
        <span>
          {fotos === 0 ? 'Nenhuma foto de entrada ainda.' : fotos === 1 ? '1 foto anexada.' : `${fotos} fotos anexadas.`}
          {' '}Aponte o celular para o QR e tire as fotos direto na OS.
        </span>
      </div>
      <ul className="selos-painel-os" aria-label="Detalhes">
        {garantia > 0 ? <li>Garantia do reparo: {garantia} dias</li> : null}
        {os.senhaTipo !== 'nenhuma' ? <li>Senha guardada com segurança</li> : null}
        {os.tecnico ? <li>Técnico: {os.tecnico}</li> : null}
        {os.previsao ? <li>Previsão: {os.previsao}</li> : null}
        {os.tipo === 'garantia' ? <li>Retorno em garantia da OS {os.origemNumero}</li> : null}
      </ul>
      <div className="acoes-painel-os">
        <WhatsappOs id={os.id} />
        {podeMexer && etapa?.tipo === 'mover' ? <AvancarOs id={os.id} de={os.status} para={etapa.para} rotulo={etapa.rotulo} numero={numero} /> : null}
        {podeMexer && etapa?.tipo === 'ficha' ? <Link href={`/assistencia/${os.id}#${etapa.ancora}`} className="botao-principal botao-pequeno">{etapa.rotulo}</Link> : null}
      </div>
      {podeMexer ? <MoverOs id={os.id} status={os.status} numero={numero} /> : null}
      <Link href={`/assistencia/${os.id}`} className="link-ficha-os">Abrir a ficha da {numero}</Link>
    </aside>
  );
}
