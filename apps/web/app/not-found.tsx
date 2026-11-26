import Link from 'next/link';

export default function NaoEncontrada() {
  return (
    <main className="cartao-entrada">
      <h1>Página não encontrada</h1>
      <p>O endereço pode ter mudado ou estar errado.</p>
      <Link href="/" className="botao-principal" style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>
        Ir para o Início
      </Link>
    </main>
  );
}
