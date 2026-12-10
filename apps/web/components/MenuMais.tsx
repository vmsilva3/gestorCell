'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { itemAtivo, type ItemMenu } from '@/lib/menu.ts';
import { FormSair } from './FormSair.tsx';
import { Icone } from './Icone.tsx';
import { LinksMenu } from './LinksMenu.tsx';
import { SeletorTema } from './SeletorTema.tsx';
import { BotaoSuporte } from './Suporte.tsx';

/**
 * "Mais" da barra do celular: abre uma folha de baixo para cima com as outras
 * telas e o Sair, como nos aplicativos grandes. <dialog> nativo: fecha no
 * Esc, no fundo escuro e ao escolher uma tela.
 */
export function MenuMais({ itens, loja, usuario, perfil }: {
  itens: ItemMenu[]; loja: string; usuario: string; perfil: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const caminho = usePathname();
  const ativo = itemAtivo(itens, caminho) !== null;
  const fechar = () => ref.current?.close();
  useEffect(fechar, [caminho]);
  return (
    <>
      <button type="button" className="item-barra" aria-haspopup="dialog" aria-current={ativo ? 'page' : undefined} onClick={() => ref.current?.showModal()}>
        <Icone nome="mais" />
        <span className="rotulo-menu">Mais</span>
      </button>
      <dialog ref={ref} className="folha-mais" aria-label="Mais telas" onClick={(e) => { if (e.target === e.currentTarget) fechar(); }}>
        <div className="folha-conteudo">
          <span className="folha-alca" aria-hidden="true" />
          <div className="folha-quem">
            <strong>{loja}</strong>
            <span className="discreto">{usuario} · {perfil}</span>
          </div>
          <nav className="folha-links" aria-label="Mais telas">
            <LinksMenu itens={itens} classe="item-folha" aoNavegar={fechar} />
          </nav>
          <BotaoSuporte classe="item-folha item-folha-linha" icone />
          <SeletorTema />
          <FormSair>
            <button type="submit" className="item-folha item-sair"><Icone nome="sair" /><span className="rotulo-menu">Sair</span></button>
          </FormSair>
          <button type="button" className="botao-neutro folha-fechar" onClick={fechar}>Fechar</button>
        </div>
      </dialog>
    </>
  );
}
