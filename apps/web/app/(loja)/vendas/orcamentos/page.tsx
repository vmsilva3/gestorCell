import type { Metadata } from 'next';
import Link from 'next/link';
import { formatarWhatsapp, pode, ROTULO_ORCAMENTO_VENDA } from '@gestorcell/core';
import { AbasVendas } from '@/components/AbasVendas.tsx';
import { LinhasOrcamento } from '@/components/LinhasOrcamento.tsx';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { contarAceitos, listarOrcamentos } from '@/lib/orcamentos/dados.ts';
import { dataBr, numeroOv, textoParcelado } from '@/lib/orcamentos/regras.ts';
import { BotoesOrcamento } from './BotoesOrcamento.tsx';

export const metadata: Metadata = { title: 'Orçamentos · GestorCell' };

export default async function Orcamentos({ searchParams }: { searchParams: Promise<{ salvo?: string; cancelado?: string }> }) {
  const s = await exigirPermissaoTela('venda.ver');
  const { salvo, cancelado } = await searchParams;
  const { orcamentos, aceitos } = await comEmpresa(contexto(s), async (tx) => ({ orcamentos: await listarOrcamentos(tx), aceitos: await contarAceitos(tx) }));
  const podeVender = pode(s.permissoes, 'venda.criar');
  return (
    <div className="pagina">
      <header className="cabecalho-pagina cabecalho-com-acoes">
        <div>
          <h1>Orçamentos</h1>
          <p className="discreto">O orçamento não reserva o estoque. "Virar venda" confere preço e estoque de novo.</p>
        </div>
        {podeVender ? <Link href="/vender" className="botao-principal botao-pequeno">Novo orçamento</Link> : null}
      </header>
      <AbasVendas atual="orcamentos" aceitos={aceitos} />
      {salvo && /^\d{1,9}$/.test(salvo) ? <p className="aviso-ok" role="status">Orçamento {numeroOv(Number(salvo))} salvo. Agora envie ao cliente.</p> : null}
      {cancelado ? <p className="aviso-ok" role="status">Orçamento cancelado.</p> : null}
      {orcamentos.length === 0 ? (
        <section className="painel"><p className="estado-vazio">Nenhum orçamento ainda. Em Vender, monte o carrinho e toque em "Salvar como orçamento".</p></section>
      ) : (
        <div className="lista-orcamentos">
          {orcamentos.map((o) => {
            const parcelado = textoParcelado(o.resumo);
            const aberto = o.situacao === 'aberto' || o.situacao === 'aceito' || o.situacao === 'vencido';
            return (
              <section key={o.id} className="painel" aria-labelledby={`ov-${o.id}`}>
                <div className="topo-orcamento">
                  <h2 id={`ov-${o.id}`}>{numeroOv(o.numero)}</h2>
                  <span className={`selo-orcamento selo-orcamento-${o.situacao}`}>{ROTULO_ORCAMENTO_VENDA[o.situacao]}</span>
                </div>
                <p className="discreto">
                  {o.cliente ? `${o.cliente.nome}${o.cliente.whatsapp ? ` · ${formatarWhatsapp(o.cliente.whatsapp)}` : ''}` : 'Sem cliente'} · válido até {dataBr(o.validade)}
                </p>
                <LinhasOrcamento resumo={o.resumo} />
                {parcelado ? <p className="ajuda">ou {parcelado} no crédito (com a taxa da maquininha)</p> : null}
                <p className="ajuda">
                  Feito em {o.quando}{o.vendedor ? ` por ${o.vendedor}` : ''}{o.aceitoEm ? ` · aceito pelo cliente em ${o.aceitoEm}` : ''}
                  {o.venda ? <> · <Link href={`/vendas/${o.venda.id}`}>VD {String(o.venda.numero).padStart(6, '0')}</Link>{o.venda.cancelada ? ' (venda cancelada)' : ''}</> : null}
                </p>
                {aberto ? <BotoesOrcamento id={o.id} numero={numeroOv(o.numero)} podeVender={podeVender} /> : null}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
