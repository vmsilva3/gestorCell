import type { ReactNode } from 'react';
import { sair } from '@/lib/auth/acoes.ts';
import type { Sessao } from '@/lib/auth/sessao.ts';
import { dividirCelular, itensDoMenu } from '@/lib/menu.ts';
import { Icone } from './Icone.tsx';
import { LinksMenu } from './LinksMenu.tsx';
import { MenuMais } from './MenuMais.tsx';

/**
 * Estrutura das telas da loja: menu lateral no computador e, no celular,
 * barra de baixo com ícones (as telas do dia a dia) e "Mais" com o resto.
 * Só mostra telas que o perfil pode ver.
 */
export function Casca({ sessao, children }: { sessao: Sessao; children: ReactNode }) {
  const itens = itensDoMenu(sessao.permissoes);
  const { barra, mais } = dividirCelular(itens);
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
        {mais.length === 0 ? (
          <form action={sair}>
            <button type="submit" className="botao-icone" aria-label="Sair"><Icone nome="sair" /></button>
          </form>
        ) : null}
      </header>
      <main id="conteudo" className="conteudo">{children}</main>
      {itens.length > 1 ? (
        <nav className="barra-inferior" aria-label="Menu principal no celular">
          <LinksMenu itens={barra} classe="item-barra" />
          {mais.length ? <MenuMais itens={mais} loja={sessao.empresaNome} usuario={sessao.usuarioNome} perfil={sessao.perfilNome} sair={sair} /> : null}
        </nav>
      ) : null}
    </div>
  );
}
