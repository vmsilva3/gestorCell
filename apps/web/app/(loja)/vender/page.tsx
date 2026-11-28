import type { Metadata } from 'next';
import Link from 'next/link';
import { pode } from '@gestorcell/core';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { caixaAbertoId } from '@/lib/caixa/dados.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { opcoesAtivas } from '@/lib/listas/dados.ts';
import { listarMaquininhas } from '@/lib/maquininhas/dados.ts';
import { configVenda } from '@/lib/vendas/dados.ts';
import { listarEsperas, retomarEspera } from '@/lib/vendas/espera.ts';
import { descartarEsperaAcao } from '@/lib/vendas/acoes.ts';
import { formatarReais } from '@gestorcell/core';
import { opcoesDaEntrada } from '@/lib/entrada/salvar.ts';
import { nomeAparelho } from '@/lib/formato.ts';
import { Pdv } from './Pdv.tsx';

export const metadata: Metadata = { title: 'Vender · GestorCell' };

export default async function Vender({ searchParams }: { searchParams: Promise<{ espera?: string; guardada?: string }> }) {
  const s = await exigirPermissaoTela('venda.criar');
  const { espera, guardada } = await searchParams;
  const verCusto = pode(s.permissoes, 'dados.custo_lucro');
  const dados = await comEmpresa(contexto(s), async (tx) => ({
    caixa: await caixaAbertoId(tx),
    maquininhas: await listarMaquininhas(tx, true),
    origens: await opcoesAtivas(tx, 'origem_cliente'),
    config: await configVenda(tx),
    modelos: (await opcoesDaEntrada(tx)).modelos,
    esperas: await listarEsperas(tx),
    retomada: espera ? await retomarEspera(tx, espera, verCusto) : null,
  }));
  return (
    <div className="pagina pagina-larga">
      <header className="cabecalho-pagina cabecalho-com-acoes">
        <div>
          <h1>Vender</h1>
          <p className="discreto">Bipe, escolha como o cliente paga e finalize.</p>
        </div>
        {pode(s.permissoes, 'venda.ver') ? <Link href="/vendas" className="botao-neutro botao-pequeno">Vendas de hoje</Link> : null}
      </header>
      {guardada ? <p className="aviso-ok" role="status">Venda guardada. Retome quando o cliente voltar.</p> : null}
      {dados.esperas.length > 0 && !dados.retomada ? (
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
                  <button type="submit" className="link-botao" aria-label={`Descartar ${e.descricao}`}>Descartar</button>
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
        <Pdv
          key={dados.retomada?.id ?? 'nova'}
          inicial={dados.retomada}
          maquininhas={dados.maquininhas.map((m) => ({ id: m.id, nome: m.nome, debitoBps: m.debitoBps, creditoBps: m.creditoBps, padrao: m.padrao }))}
          origens={dados.origens}
          modelos={dados.modelos.map((m) => ({ id: m.id, rotulo: nomeAparelho({ nome: m.nome, capacidade_gb: m.capacidadeGb, cor: m.cor }) }))}
          descontoMaximoBps={dados.config.descontoMaximoBps}
          pode={{
            editarPreco: pode(s.permissoes, 'venda.editar_preco'),
            descontoAcima: pode(s.permissoes, 'venda.desconto_acima_limite'),
            verLucro: verCusto,
          }}
        />
      )}
    </div>
  );
}
