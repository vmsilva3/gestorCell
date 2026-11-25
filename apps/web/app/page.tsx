import { pode } from '@gestorcell/core';
import { sair } from '@/lib/auth/acoes.ts';
import { exigirSessao } from '@/lib/auth/sessao.ts';

export default async function Inicio() {
  const s = await exigirSessao();
  return (
    <main className="inicio">
      <header className="topo">
        <div>
          <p className="discreto">{s.empresaNome}</p>
          <h1>Olá, {s.usuarioNome}</h1>
        </div>
        <form action={sair}>
          <button type="submit" className="botao-neutro">Sair</button>
        </form>
      </header>
      <p>Perfil: {s.perfilNome}</p>
      {pode(s.permissoes, 'estoque.ver') ? (
        <p className="discreto">O estoque chega nas próximas partes da etapa 1b.</p>
      ) : null}
    </main>
  );
}
