import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { pode } from '@gestorcell/core';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { desfazerLeituraAcao } from '@/lib/inventario/acoes.ts';
import { leiturasRecentes, resumoInventario } from '@/lib/inventario/dados.ts';
import { legendaDivergencias, linhasContagem, precisaAtencao, progressoContagem, tempoDesde, totalDivergencias, type ResumoInventario } from '@/lib/inventario/regras.ts';
import { Bipar } from './Bipar.tsx';
import { ListaAtencao, TabelaContagem } from './Contagem.tsx';
import { Resumo } from './Resumo.tsx';

export const metadata: Metadata = { title: 'Inventário · GestorCell' };

export default async function InventarioAtual({ params }: { params: Promise<{ id: string }> }) {
  const s = await exigirPermissaoTela('estoque.inventario');
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const dados = await comEmpresa(contexto(s), async (tx) => {
    const [inv] = await tx<{ status: string; resumo: (ResumoInventario & { opcoes?: Record<string, boolean> }) | null; quando: string | null }[]>`
      select status, resumo, to_char(concluido_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as quando from inventario where id = ${id}`;
    if (!inv) return null;
    if (inv.status !== 'aberto') return { ...inv, leituras: null, progresso: null };
    const [leituras, progresso] = [await leiturasRecentes(tx, id), await resumoInventario(tx, id)];
    return { ...inv, leituras, progresso };
  });
  if (!dados) notFound();

  if (dados.status !== 'aberto') {
    return (
      <div className="pagina pagina-inventario">
        <header className="cabecalho-pagina cabecalho-com-acoes">
          <div>
            <Link href="/estoque/inventario" className="voltar">‹ Inventário</Link>
            <h1>Inventário {dados.status === 'cancelado' ? 'cancelado' : 'concluído'}</h1>
            <p className="discreto">{dados.quando}</p>
          </div>
          {dados.resumo ? <div className="acoes-cabecalho"><a href={`/estoque/inventario/${id}/planilha`} className="botao-neutro" download>Exportar Excel</a></div> : null}
        </header>
        {dados.resumo ? <Resumo r={dados.resumo} /> : <p className="estado-vazio">Cancelado sem mexer no estoque.</p>}
      </div>
    );
  }

  const p = dados.progresso;
  if (!p) notFound();
  const linhas = linhasContagem(p);
  const atencao = linhas.filter(precisaAtencao);
  const podeBaixa = pode(s.permissoes, 'estoque.baixa');
  const pct = progressoContagem(p);
  const divergencias = totalDivergencias(p);
  const contados = p.produtos;
  return (
    <div className="pagina pagina-inventario">
      <header className="cabecalho-pagina cabecalho-com-acoes">
        <div>
          <h1><span className="inv-computador">Inventário de aparelhos</span><span className="inv-celular">Inventário</span></h1>
          <p className="discreto inv-computador">Bipe todos os aparelhos da loja. No fim, o sistema mostra o que falta e o que sobra.</p>
          <p className="discreto numero inv-celular">{p.aparelhosConferidos} de {p.aparelhosEsperados} aparelhos bipados</p>
        </div>
        <div className="acoes-cabecalho inv-computador">
          <Link href="/estoque/inventario" className="botao-neutro">Pausar</Link>
          <Link href={`/estoque/inventario/${id}/resultado`} className="botao-principal">Concluir e ajustar</Link>
        </div>
      </header>
      <div className="barra-progresso inv-celular" role="progressbar" aria-label="Aparelhos bipados" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
        <span style={{ width: `${pct}%` }} />
      </div>
      <section className="cartoes-resumo cartoes-inventario inv-computador" aria-label="Números da contagem">
        <div className="cartao-numero"><span className="discreto">No sistema</span><strong className="numero">{p.aparelhosEsperados}</strong><span className="legenda-cartao">aparelhos na loja</span></div>
        <div className="cartao-numero"><span className="discreto">Bipados</span><strong className="numero">{p.aparelhosConferidos}</strong><span className="legenda-cartao">{tempoDesde(dados.leituras?.ultimaEm ?? null, new Date())}</span></div>
        <div className="cartao-numero"><span className="discreto">Faltando</span><strong className={p.aparelhosFaltando.length > 0 ? 'numero texto-alerta' : 'numero'}>{p.aparelhosFaltando.length}</strong><span className="legenda-cartao">precisa de baixa ou busca</span></div>
        <div className="cartao-numero"><span className="discreto">Divergências</span><strong className="numero">{divergencias}</strong><span className="legenda-cartao">{legendaDivergencias(p)}</span></div>
      </section>
      <section className="painel" aria-labelledby="t-contagem">
        <h2 id="t-contagem" className="inv-computador">Contagem de hoje</h2>
        <h2 className="visualmente-oculto inv-celular">Bipar</h2>
        <Bipar id={id} />
        <div className="inv-computador bloco-contagem">
          <TabelaContagem linhas={linhas} />
          <div className="linha-acao">
            {podeBaixa && p.aparelhosFaltando.length > 0
              ? <Link href={`/estoque/inventario/${id}/resultado?baixar=1`} className="botao-neutro">Registrar baixa do que falta</Link> : null}
            <a href={`/estoque/inventario/${id}/planilha`} className="botao-neutro" download>Exportar Excel</a>
          </div>
        </div>
      </section>
      <section className="inv-celular bloco-atencao" aria-labelledby="t-atencao">
        <h2 id="t-atencao">Precisa de atenção</h2>
        <ListaAtencao linhas={atencao} podeBaixa={podeBaixa} />
        <Link href={`/estoque/inventario/${id}/resultado`} className="botao-principal botao-concluir-celular">Concluir inventário</Link>
      </section>
      {contados.length > 0 ? (
        <section className="painel" aria-labelledby="t-acessorios-contados">
          <h2 id="t-acessorios-contados">Produtos (acessórios, peças e outros)</h2>
          <p className="discreto">Bipe o código de barras e informe a quantidade. O ajuste do saldo é feito ao concluir.</p>
          <div className="tabela-rolavel">
            <table className="tabela">
              <thead><tr><th scope="col">Produto</th><th scope="col" className="direita">No sistema</th><th scope="col" className="direita">Contado</th></tr></thead>
              <tbody>
                {contados.map((c) => (
                  <tr key={c.id}>
                    <td data-rotulo="Produto" className="forte">{c.nome}</td>
                    <td data-rotulo="No sistema" className="direita numero">{c.saldo}</td>
                    <td data-rotulo="Contado" className="direita numero">{c.contado}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
      <section className="painel" aria-labelledby="t-recentes">
        <h2 id="t-recentes">Últimas leituras</h2>
        <p className="discreto numero">{dados.leituras?.total ?? 0} leituras. Bipou errado? Desfaça aqui.</p>
        {(dados.leituras?.recentes.length ?? 0) === 0 ? <p className="estado-vazio">Nada bipado ainda.</p> : (
          <ul className="lista-escolha">
            {dados.leituras?.recentes.map((l) => (
              <li key={l.id} className="linha-leitura">
                <span className="numero discreto">{l.quando}</span>
                <span className="forte">{l.descricao}{l.quantidade > 1 ? ` × ${l.quantidade}` : ''}</span>
                <span className="numero discreto">{l.codigo}</span>
                <form action={desfazerLeituraAcao}>
                  <input type="hidden" name="id" value={id} />
                  <input type="hidden" name="leitura" value={l.id} />
                  <button type="submit" className="link-botao" aria-label={`Desfazer leitura de ${l.descricao} (${l.codigo})`}>Desfazer</button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
