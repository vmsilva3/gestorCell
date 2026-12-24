'use client';

import { useId, useRef, type ReactNode } from 'react';

type Props = {
  /** Texto do botão que abre a confirmação (ex.: "Registrar baixa"). */
  rotulo: string;
  /** Pergunta no topo da janela (ex.: "Registrar baixa por perda?"). */
  titulo: string;
  /** O que acontece, com valores; diz se dá ou não para desfazer. */
  children: ReactNode;
  /** Botão que confirma: diz a ação, nunca "OK". Padrão: o mesmo do rótulo. */
  confirmar?: string;
  /** Botão que fecha sem fazer nada. Padrão "Cancelar" ("Voltar" quando a ação já é cancelar). */
  voltar?: string;
  enviando?: boolean;
  textoEnviando?: string;
  desabilitado?: boolean;
  /** Classe do botão que abre (padrão: botão neutro pequeno). */
  classeBotao?: string;
  /** Classe do botão que confirma. Vermelho (padrão) só no que apaga ou cancela; mudança comum usa 'botao-principal'. */
  classeConfirmar?: string;
};

/**
 * Confirmação só para o que não volta (tela 23 do protótipo): baixa,
 * cancelar venda, devolver, excluir e fechar caixa com diferença.
 * Fica dentro do <form>: o botão que confirma envia o formulário com
 * `confirmar=sim`, que a ação do servidor confere.
 */
export function Confirmar({ rotulo, titulo, children, confirmar, voltar = 'Cancelar', enviando = false, textoEnviando, desabilitado = false, classeBotao = 'botao-neutro botao-pequeno', classeConfirmar = 'botao-perigo' }: Props) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const abrir = useRef<HTMLButtonElement>(null);
  const id = useId();

  function abrirJanela() {
    // confere os campos obrigatórios antes, para o erro aparecer junto do campo
    const form = abrir.current?.form;
    if (form && !form.reportValidity()) return;
    dialogo.current?.showModal();
  }

  return (
    <>
      <button ref={abrir} type="button" className={classeBotao} disabled={desabilitado || enviando} onClick={abrirJanela}>
        {enviando ? textoEnviando ?? rotulo : rotulo}
      </button>
      <dialog ref={dialogo} className="janela-confirmar" role="alertdialog" aria-labelledby={`${id}-t`} aria-describedby={`${id}-d`}>
        <p id={`${id}-t`} className="janela-confirmar-titulo">{titulo}</p>
        <div id={`${id}-d`} className="janela-confirmar-texto">{children}</div>
        <div className="janela-confirmar-botoes">
          <button type="button" className="botao-neutro" onClick={() => dialogo.current?.close()}>{voltar}</button>
          <button type="submit" name="confirmar" value="sim" className={classeConfirmar} onClick={() => dialogo.current?.close()}>{confirmar ?? rotulo}</button>
        </div>
      </dialog>
    </>
  );
}
