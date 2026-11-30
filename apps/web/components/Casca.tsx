import type { ReactNode } from 'react';
import { sair } from '@/lib/auth/acoes.ts';
import type { Sessao } from '@/lib/auth/sessao.ts';
import { itensDoMenu } from '@/lib/menu.ts';
import { LinksMenu } from './LinksMenu.tsx';

/**
 * Estrutura das telas da loja: menu lateral no computador e barra inferior
 * no celular (especificação, seção 11). Só mostra telas que o perfil pode ver.
 */
export function Casca({ sessao, children }: { sessao: Sessao; children: ReactNode }) {
  const itens = itensDoMenu(sessao.permissoes);
  const celular = itens.filter((i) => i.celular).slice(0, 5);
  const noTopo = itens.filter((i) => !celular.includes(i));
  return (
    <div className="casca">
      <a href="#conteudo" className="pular">Pular para o conteúdo</a>
      <nav className="menu-lateral" aria-label="Menu principal">
        <div className="marca-loja">
          <span className="logo" aria-hidden="true">G</span>
          <span className="marca-textos">
            <strong>GestorCell</strong>
            <span className="discreto">{sessao.empresaNome}</span>
          </span>
        </div>
        <LinksMenu itens={itens} classe="item-menu" />
        <div className="usuario-menu">
          <span>
            <strong>{sessao.usuarioNome}</strong>
            <span className="discreto">{sessao.perfilNome}</span>
          </span>
          <form action={sair}>
            <button type="submit" className="botao-neutro botao-pequeno">Sair</button>
          </form>
        </div>
      </nav>
      <header className="topo-celular">
        <span className="logo" aria-hidden="true">G</span>
        <strong>{sessao.empresaNome}</strong>
        {noTopo.length ? <nav className="links-topo" aria-label="Mais telas">{noTopo.map((i) => <a key={i.href} href={i.href} className="link-topo">{i.rotulo}</a>)}</nav> : null}
        <form action={sair}>
          <button type="submit" className="botao-neutro botao-pequeno">Sair</button>
        </form>
      </header>
      <main id="conteudo" className="conteudo">{children}</main>
      {celular.length > 1 ? (
        <nav className="barra-inferior" aria-label="Menu principal no celular">
          <LinksMenu itens={celular} classe="item-barra" />
        </nav>
      ) : null}
    </div>
  );
}
