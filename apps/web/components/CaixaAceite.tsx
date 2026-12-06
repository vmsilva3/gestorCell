/**
 * "Li e aceito" dos Termos de uso e da Política de privacidade, no cadastro
 * e no próximo acesso depois de uma versão nova (tela Aceitar termos).
 * Nunca vem marcada: o aceite precisa ser um gesto da pessoa (LGPD). Os links
 * abrem em outra aba para não perder o que já foi digitado.
 */
export function CaixaAceite({ erro }: { erro?: string | undefined }) {
  return (
    <div className="campo caixa-aceite">
      <label className="opcao" htmlFor="aceite">
        <input id="aceite" name="aceite" type="checkbox" value="sim" required
          aria-invalid={erro ? true : undefined} aria-describedby={erro ? 'aceite-erro' : undefined} />
        <span>
          Li e aceito os <a href="/termos" target="_blank" rel="noreferrer">Termos de uso</a> e
          a <a href="/privacidade" target="_blank" rel="noreferrer">Política de privacidade</a>.
        </span>
      </label>
      {erro ? <p id="aceite-erro" className="erro">{erro}</p> : null}
    </div>
  );
}
