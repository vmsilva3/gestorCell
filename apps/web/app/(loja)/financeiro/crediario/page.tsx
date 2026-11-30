import type { Metadata } from 'next';
import Link from 'next/link';
import { encargosAtraso, formatarPercentualBps, formatarReais, hojeNoFuso, mensagemCobranca, pode, rotuloParcela } from '@gestorcell/core';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { contaPadraoDaBaixa, listarContasFinanceiras } from '@/lib/financeiro/contas.ts';
import { clientesComLimite, configCrediario, crediarioEmAberto } from '@/lib/financeiro/crediario.ts';
import { linkWhatsapp } from '@/lib/recibo/regras.ts';
import { ConfigCrediario, DefinirLimite, ReceberParcela } from './Formularios.tsx';

/** Parcelas à mostra por cliente; as outras ficam em "Ver mais" (as vencidas vêm primeiro). */
const VISIVEIS = 3;

export const metadata: Metadata = { title: 'Crediário · GestorCell' };
const data = (iso: string) => iso.split('-').reverse().join('/');

export default async function Crediario() {
  const s = await exigirPermissaoTela('financeiro.ver');
  const hoje = hojeNoFuso();
  const [clientes, limites, cfg, contas, contaPadrao] = await comEmpresa(contexto(s), async (tx) => [
    await crediarioEmAberto(tx), await clientesComLimite(tx), await configCrediario(tx), await listarContasFinanceiras(tx, true), await contaPadraoDaBaixa(tx),
  ] as const);
  const podeEditar = pode(s.permissoes, 'financeiro.editar');
  const opcoes = contas.map((c) => ({ id: c.id, nome: c.nome }));
  const total = clientes.reduce((a, c) => a + c.devendo, 0);
  const vencido = clientes.flatMap((c) => c.parcelas).filter((p) => p.vencimento < hoje).reduce((a, p) => a + p.valor - p.valorPago, 0);
  return (
    <div className="pagina">
      <header className="cabecalho-pagina cabecalho-com-acoes">
        <div>
          <Link href="/financeiro" className="voltar">‹ Financeiro</Link>
          <h1>Crediário</h1>
          <p className="discreto">Vendas no crediário da loja: parcelas por cliente, cobrança pelo WhatsApp e limites. A venda no crediário é feita no PDV, com o cliente escolhido.</p>
        </div>
        {podeEditar ? <div className="acoes-cabecalho"><Link href="/financeiro/crediario/importar" className="botao-neutro botao-pequeno">Importar crediário</Link></div> : null}
      </header>
      <div className="cartoes-resumo">
        <div className="cartao-numero"><span className="discreto">A receber no crediário</span><strong className="numero">{formatarReais(total)}</strong></div>
        <div className="cartao-numero"><span className="discreto">Vencido</span><strong className={vencido ? 'numero texto-alerta' : 'numero'}>{formatarReais(vencido)}</strong></div>
        <div className="cartao-numero"><span className="discreto">Clientes devendo</span><strong className="numero">{clientes.length}</strong></div>
      </div>
      <section className="painel" aria-labelledby="t-parcelas-cred">
        <h2 id="t-parcelas-cred">Parcelas em aberto</h2>
        {clientes.length === 0 ? <p className="estado-vazio">Ninguém devendo no crediário.{podeEditar ? <> Vindo de outro sistema ou do caderno? <Link href="/financeiro/crediario/importar">Importe o crediário em aberto</Link>.</> : null}</p> : clientes.map((c) => {
          const cobrar = c.parcelas.filter((p) => p.vencimento <= hoje);
          const zap = linkWhatsapp(c.whatsapp, mensagemCobranca({
            cliente: c.nome, loja: s.empresaNome, formatar: formatarReais,
            parcelas: (cobrar.length ? cobrar : c.parcelas.slice(0, 1)).map((p) => ({ vencimento: data(p.vencimento), valor: p.valor - p.valorPago })),
          }));
          return (
            <article key={c.id} className="cliente-crediario" aria-label={`Crediário de ${c.nome}`}>
              <header className="cabeca-linha">
                <span><span className="forte">{c.nome}</span> <span className="discreto numero">deve {formatarReais(c.devendo)}{c.limite !== null ? ` de ${formatarReais(c.limite)}` : ''}</span></span>
                {zap ? <a href={zap} target="_blank" rel="noreferrer" className="botao-neutro botao-pequeno">Cobrar no WhatsApp</a> : <span className="discreto">sem WhatsApp</span>}
              </header>
              {(() => {
                const linha = (p: (typeof c.parcelas)[number]) => {
                  const falta = p.valor - p.valorPago;
                  const r = rotuloParcela(p);
                  const enc = encargosAtraso({ falta, vencimento: p.vencimento, hoje, multaBps: cfg.multaBps, jurosMesBps: cfg.jurosMesBps });
                  return (
                    <li key={p.id} className="conta">
                      <div className="conta-dados">
                        <span>{r.titulo}</span>
                        <span className="discreto">{r.detalhe}</span>
                      </div>
                      <div className="conta-valores">
                        <span className="numero forte">{formatarReais(falta)}</span>
                        <span className={p.vencimento < hoje ? 'texto-alerta' : 'discreto'}>vence {data(p.vencimento)}{enc.diasAtraso ? ` · ${enc.diasAtraso} dias de atraso` : ''}</span>
                        {enc.total ? <span className="discreto numero">+ {formatarReais(enc.total)} de multa e juros</span> : null}
                      </div>
                      {podeEditar ? <ReceberParcela id={p.id} rotulo={`${r.titulo.toLowerCase()} de ${c.nome}`} falta={falta} encargos={enc.total} hoje={hoje} contas={opcoes} contaPadrao={contaPadrao ?? opcoes[0]?.id ?? ''} /> : null}
                    </li>
                  );
                };
                const vencidas = c.parcelas.filter((p) => p.vencimento < hoje).length;
                const resto = c.parcelas.slice(VISIVEIS);
                return (
                  <>
                    <ul className="lista-contas">{c.parcelas.slice(0, VISIVEIS).map(linha)}</ul>
                    {resto.length ? (
                      <details className="mais-parcelas">
                        <summary>Ver mais {resto.length} {resto.length === 1 ? 'parcela' : 'parcelas'}{vencidas > VISIVEIS ? ` (${vencidas - VISIVEIS} vencida${vencidas - VISIVEIS === 1 ? '' : 's'})` : ''}</summary>
                        <ul className="lista-contas">{resto.map(linha)}</ul>
                      </details>
                    ) : null}
                  </>
                );
              })()}
            </article>
          );
        })}
      </section>
      <section className="painel" aria-labelledby="t-limites">
        <h2 id="t-limites">Limites por cliente</h2>
        <p className="discreto">Só compra no crediário quem tem limite. O disponível é o limite menos o que o cliente ainda deve.</p>
        {podeEditar ? <DefinirLimite /> : null}
        {limites.length === 0 ? <p className="estado-vazio">Nenhum cliente com limite ainda.</p> : (
          <div className="tabela-rolavel">
            <table className="tabela">
              <thead><tr><th scope="col">Cliente</th><th scope="col" className="direita">Limite</th><th scope="col" className="direita">Devendo</th><th scope="col" className="direita">Disponível</th></tr></thead>
              <tbody>
                {limites.map((l) => (
                  <tr key={l.id}>
                    <td data-rotulo="Cliente">{l.nome}</td>
                    <td data-rotulo="Limite" className="direita numero">{formatarReais(l.limite)}</td>
                    <td data-rotulo="Devendo" className="direita numero">{formatarReais(l.devendo)}</td>
                    <td data-rotulo="Disponível" className="direita numero forte">{formatarReais(l.disponivel)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="painel" aria-labelledby="t-encargos">
        <h2 id="t-encargos">Multa e juros do atraso</h2>
        <p className="discreto">Hoje: multa de {formatarPercentualBps(cfg.multaBps)}% e juros de {formatarPercentualBps(cfg.jurosMesBps)}% ao mês, proporcionais aos dias. No recebimento, dá para dispensar.</p>
        {pode(s.permissoes, 'config.loja') ? <ConfigCrediario multaBps={cfg.multaBps} jurosMesBps={cfg.jurosMesBps} /> : null}
      </section>
    </div>
  );
}
