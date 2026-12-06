import Link from 'next/link';
import { BotaoSuporte } from '@/components/Suporte.tsx';

// Ficha ou página que não existe (ou é de outra loja), com o menu da loja.
export default function NaoEncontradaNaLoja() {
  return (
    <div className="pagina">
      <section className="painel tela-erro">
        <h1>Não encontramos o que você abriu</h1>
        <p>O endereço pode estar errado, ou o registro é de outra loja. Busque pelo IMEI, cliente ou número da venda.</p>
        <div className="sem-resultado-acoes tela-erro-acoes">
          <Link href="/" className="botao-principal botao-pequeno">Ir para o Início</Link>
          <BotaoSuporte classe="botao-neutro botao-pequeno" />
        </div>
      </section>
    </div>
  );
}
