import { redirect } from 'next/navigation';

/** O fechamento agora fica na própria tela do Caixa (protótipo, tela 18). */
export default function FecharCaixa() {
  redirect('/caixa#t-fechar');
}
