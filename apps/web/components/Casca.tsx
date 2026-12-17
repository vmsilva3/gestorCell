import Link from 'next/link';
import { pode } from '@gestorcell/core';
import type { ReactNode } from 'react';
import type { Sessao } from '@/lib/auth/sessao.ts';
import { dividirCelular, itensDoComputador, itensDoMenu } from '@/lib/menu.ts';
import type { AvisoCaixa as DadosCaixa } from '@/lib/caixa/dados.ts';
import { AbrirBusca } from './AbrirBusca.tsx';
import { BuscaGeral } from './BuscaGeral.tsx';
import { FormSair } from './FormSair.tsx';
import { AvisoCaixa } from './AvisoCaixa.tsx';
import { FaixaDaAssinatura, ProvedorAssinatura, type AssinaturaNaCasca } from './AvisoAssinatura.tsx';
import { AvisoFeitoArea } from './AvisoFeito.tsx';
import { Icone } from './Icone.tsx';
import { LinksMenu } from './LinksMenu.tsx';
import { MenuLateral } from './MenuLateral.tsx';
import { MenuMais } from './MenuMais.tsx';
import { SeletorTema } from './SeletorTema.tsx';
import { BotaoSuporte, SuporteDaLoja } from './Suporte.tsx';
import { numeroSuporte } from '@/lib/suporte/regras.ts';

function Marca({ loja }: { loja: string }) {
  return (
    <>
      <span className="logo" aria-hidden="true">G</span>
      <span className="marca-textos"><strong>Givtec</strong><span className="marca-sub">{loja}</span></span>
    </>
  );
}

/**
 * Estrutura das telas da loja: menu lateral no computador (protótipo) e, no celular,
 * barra de baixo com ícones (as telas do dia a dia) e "Mais" com o resto.
 * Só mostra telas que o perfil pode ver.
 */
export function Casca({ sessao, caixa, assinatura, children }: { sessao: Sessao; caixa: DadosCaixa | null; assinatura: AssinaturaNaCasca; children: ReactNode }) {
  const itens = itensDoMenu(sessao.permissoes);
  const { barra, mais } = dividirCelular(itens);
  return (
    <SuporteDaLoja numero={numeroSuporte(process.env.SUPORTE_WHATSAPP)} loja={sessao.empresaNome} usuario={sessao.usuarioNome}>
    <ProvedorAssinatura valor={assinatura}>
    <div className="casca">
      <a href="#conteudo" className="pular">Pular para o conteúdo</a>
      <MenuLateral>
        {pode(sessao.permissoes, 'config.loja') ? (
          <Link href="/configuracoes" className="marca-loja" title="Configurações da loja">
            <Marca loja={`${sessao.empresaNome} · Configurações`} />
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" className="engrenagem">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
            </svg>
          </Link>
        ) : <div className="marca-loja"><Marca loja={sessao.empresaNome} /></div>}
        <AbrirBusca onde="menu" />
        <LinksMenu itens={itensDoComputador(sessao.permissoes)} classe="item-menu" />
        {caixa ? <AvisoCaixa inicial={caixa} /> : null}
        <BotaoSuporte classe="item-suporte" icone />
        <SeletorTema />
        <div className="usuario-menu">
          <span>
            <strong>{sessao.usuarioNome}</strong>
            <span className="discreto">{sessao.perfilNome}</span>
          </span>
          <FormSair>
            <button type="submit" className="botao-neutro botao-pequeno">Sair</button>
          </FormSair>
        </div>
      </MenuLateral>
      <header className="topo-celular">
        <span className="logo" aria-hidden="true">G</span>
        <strong>{sessao.empresaNome}</strong>
        {mais.length === 0 ? <SeletorTema compacto /> : null}
        {mais.length === 0 ? <BotaoSuporte classe="botao-icone topo-suporte" soIcone /> : null}
        {mais.length === 0 ? (
          <FormSair>
            <button type="submit" className="botao-icone" aria-label="Sair"><Icone nome="sair" /></button>
          </FormSair>
        ) : null}
      </header>
      <main id="conteudo" className="conteudo"><FaixaDaAssinatura />{children}</main>
      <AvisoFeitoArea />
      <BuscaGeral acoes={{ vender: pode(sessao.permissoes, 'venda.criar'), entrada: pode(sessao.permissoes, 'estoque.entrada') }} />
      {itens.length > 1 ? (
        <nav className="barra-inferior" aria-label="Menu principal no celular">
          <LinksMenu itens={barra} classe="item-barra" />
          {mais.length ? <MenuMais itens={mais} loja={sessao.empresaNome} usuario={sessao.usuarioNome} perfil={sessao.perfilNome} /> : null}
        </nav>
      ) : null}
    </div>
    </ProvedorAssinatura>
    </SuporteDaLoja>
  );
}
