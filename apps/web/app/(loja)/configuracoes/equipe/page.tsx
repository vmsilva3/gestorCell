import type { Metadata } from 'next';
import Link from 'next/link';
import { convidadorSupabase } from '@/lib/auth/admin.ts';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { listarEquipe, type SituacaoAuth } from '@/lib/equipe/dados.ts';
import { motivoParaNaoGerenciar, podeAtribuirPerfil, ROTULO_SITUACAO, situacaoMembro } from '@/lib/equipe/regras.ts';
import { AcoesMembro, FormularioConvite } from './Formularios.tsx';

export const metadata: Metadata = { title: 'Equipe · GestorCell' };

export default async function Equipe() {
  const s = await exigirPermissaoTela('config.usuarios');
  const { membros, perfis } = await comEmpresa(contexto(s), (tx) => listarEquipe(tx));
  const perfisQuePossoDar = perfis.filter((p) => podeAtribuirPerfil(s.permissoes, p.permissoes)).map((p) => ({ id: p.id, nome: p.nome }));

  let situacoes = new Map<string, SituacaoAuth>();
  let semSituacao = false;
  try {
    situacoes = await convidadorSupabase.situacoes(membros.map((m) => m.authId).filter((x): x is string => Boolean(x)));
  } catch {
    semSituacao = true;
  }

  return (
    <div className="pagina">
      <header className="cabecalho-pagina">
        <Link href="/configuracoes" className="voltar">‹ Configurações</Link>
        <h1>Equipe</h1>
        <p className="discreto">Quem acessa a loja e com qual perfil.</p>
      </header>

      <section className="painel" aria-labelledby="t-convidar">
        <h2 id="t-convidar">Convidar pessoa</h2>
        <FormularioConvite perfis={perfisQuePossoDar} />
      </section>

      <section className="painel" aria-labelledby="t-membros">
        <h2 id="t-membros">Pessoas</h2>
        {semSituacao ? <p className="ajuda">Não deu para conferir quem já aceitou o convite agora.</p> : null}
        <ul className="lista-membros">
          {membros.map((m) => {
            const situacao = situacaoMembro(m.ativo, m.authId ? situacoes.get(m.authId) : undefined);
            const voce = m.id === s.usuarioId;
            const podeGerenciar = motivoParaNaoGerenciar(s, { usuarioId: m.id, permissoesDoPerfil: m.permissoesDoPerfil }) === null;
            return (
              <li key={m.id} className="membro">
                <div className="membro-dados">
                  <strong>{m.nome}{voce ? ' (você)' : ''}</strong>
                  <span className="discreto">{m.email}</span>
                  <span className="membro-selos">
                    <span className="situacao">{m.perfilNome}</span>
                    <span className={`situacao situacao-membro-${situacao}`}>{ROTULO_SITUACAO[situacao]}</span>
                  </span>
                </div>
                {podeGerenciar ? (
                  <AcoesMembro id={m.id} perfilId={m.perfilId} ativo={m.ativo} pendente={situacao === 'convite_pendente'} perfis={perfisQuePossoDar} />
                ) : (
                  <span className="ajuda">{voce ? 'Seu próprio acesso é alterado por outra pessoa com permissão.' : 'Tem permissões que você não tem.'}</span>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
