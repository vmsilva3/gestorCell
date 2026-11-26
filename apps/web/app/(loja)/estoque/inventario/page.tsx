import type { Metadata } from 'next';
import Link from 'next/link';
import { AbasEstoque } from '@/components/AbasEstoque.tsx';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { abrirInventarioAcao } from '@/lib/inventario/acoes.ts';
import { historicoInventarios, inventarioAberto } from '@/lib/inventario/dados.ts';

export const metadata: Metadata = { title: 'Inventário · GestorCell' };

export default async function Inventario() {
  const s = await exigirPermissaoTela('estoque.inventario');
  const [aberto, historico] = await comEmpresa(contexto(s), async (tx) => [await inventarioAberto(tx), await historicoInventarios(tx)] as const);
  return (
    <div className="pagina">
      <header className="cabecalho-pagina">
        <h1>Estoque</h1>
        <p className="discreto">Inventário: confira o estoque bipando aparelhos e acessórios.</p>
      </header>
      <AbasEstoque atual="inventario" />
      <section className="painel" aria-labelledby="t-agora">
        <h2 id="t-agora">{aberto ? 'Inventário em andamento' : 'Começar um inventário'}</h2>
        {aberto ? (
          <>
            <p>Começado em {aberto.criadoEm}{aberto.quem ? ` por ${aberto.quem}` : ''}. Dá para continuar de qualquer aparelho, e mais de uma pessoa pode bipar.</p>
            <Link href={`/estoque/inventario/${aberto.id}`} className="botao-principal botao-pequeno">Continuar inventário</Link>
          </>
        ) : (
          <>
            <p className="discreto">Bipe tudo o que está na loja. No fim, o sistema mostra o que falta e o que sobra, e você escolhe o que ajustar.</p>
            <form action={abrirInventarioAcao}>
              <button type="submit" className="botao-principal botao-pequeno">Começar inventário</button>
            </form>
          </>
        )}
      </section>
      <section className="painel" aria-labelledby="t-historico-inv">
        <h2 id="t-historico-inv">Inventários anteriores</h2>
        {historico.length === 0 ? <p className="estado-vazio">Nenhum inventário concluído ainda.</p> : (
          <ul className="lista-escolha">
            {historico.map((h) => (
              <li key={h.id} className="linha-historico">
                <Link href={`/estoque/inventario/${h.id}`}>{h.quando}</Link>
                <span className="discreto">{h.status === 'cancelado' ? 'Cancelado' : `${h.faltando ?? 0} aparelho(s) faltando · ${h.produtos ?? 0} acessório(s) contados`}</span>
                <span className="discreto">{h.quem ?? ''}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
