'use client';

import { useActionState } from 'react';
import { Campo } from '@/components/Campo.tsx';
import { formatarPercentualBps, ROTULO_BASE_COMISSAO, type BaseComissao } from '@gestorcell/core';
import { convidarAcao, definirAtivoAcao, mudarPerfilAcao, reenviarAcao, salvarBaseComissaoAcao, salvarComissaoAcao, type EstadoEquipe } from '@/lib/equipe/acoes.ts';
import { Formulario } from '@/components/Formulario.tsx';

function Retorno({ estado }: { estado: EstadoEquipe }) {
  if (estado.erro) return <p className="erro" role="alert">{estado.erro}</p>;
  if (estado.ok) return <p className="aviso-ok" role="status">{estado.ok}</p>;
  return null;
}

export function FormularioConvite({ perfis }: { perfis: { id: string; nome: string }[] }) {
  const [estado, acao, enviando] = useActionState<EstadoEquipe, FormData>(convidarAcao, {});
  return (
    <Formulario action={acao} estado={estado} limparAoSalvar className="formulario-acao sem-borda" noValidate>
      <div className="grade-campos">
        <Campo nome="nome" rotulo="Nome" autoComplete="off" maxLength={120} required erro={estado.erros?.nome} />
        <Campo nome="email" rotulo="E-mail" type="email" inputMode="email" autoComplete="off" required erro={estado.erros?.email} />
        <div className="campo">
          <label htmlFor="perfilId">Perfil</label>
          <select id="perfilId" name="perfilId" defaultValue={perfis[perfis.length - 1]?.id} aria-invalid={estado.erros?.perfilId ? true : undefined}>
            {perfis.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
          {estado.erros?.perfilId ? <p className="erro">{estado.erros.perfilId}</p> : null}
        </div>
      </div>
      <div className="linha-acao">
        <button type="submit" className="botao-principal botao-pequeno" disabled={enviando}>{enviando ? 'Enviando…' : 'Enviar convite'}</button>
      </div>
      <p className="ajuda">A pessoa recebe um e-mail e cria a própria senha. Você só vê os perfis que pode dar.</p>
      <Retorno estado={estado} />
    </Formulario>
  );
}

export function AcoesMembro({ id, perfilId, ativo, pendente, perfis }: {
  id: string; perfilId: string; ativo: boolean; pendente: boolean; perfis: { id: string; nome: string }[];
}) {
  const [ePerfil, aPerfil, enviandoPerfil] = useActionState<EstadoEquipe, FormData>(mudarPerfilAcao, {});
  const [eAtivo, aAtivo, enviandoAtivo] = useActionState<EstadoEquipe, FormData>(definirAtivoAcao, {});
  const [eReenv, aReenv, enviandoReenv] = useActionState<EstadoEquipe, FormData>(reenviarAcao, {});
  return (
    <div className="acoes-membro">
      {ativo ? (
        <form action={aPerfil} className="linha-acao">
          <input type="hidden" name="id" value={id} />
          <label htmlFor={`perfil-${id}`} className="visualmente-oculto">Perfil</label>
          <select id={`perfil-${id}`} name="perfilId" defaultValue={perfilId}>
            {perfis.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
          <button type="submit" className="botao-neutro botao-pequeno" disabled={enviandoPerfil}>Mudar perfil</button>
        </form>
      ) : null}
      <div className="linha-acao">
        {ativo ? (
          <form action={aReenv}>
            <input type="hidden" name="id" value={id} />
            <button type="submit" className="botao-neutro botao-pequeno" disabled={enviandoReenv}>
              {pendente ? 'Reenviar convite' : 'Enviar link de criar senha'}
            </button>
          </form>
        ) : null}
        <form action={aAtivo}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="ativo" value={ativo ? 'nao' : 'sim'} />
          <button type="submit" className={ativo ? 'botao-neutro botao-pequeno texto-alerta' : 'botao-neutro botao-pequeno'} disabled={enviandoAtivo}>
            {ativo ? 'Desativar acesso' : 'Reativar acesso'}
          </button>
        </form>
      </div>
      <Retorno estado={ePerfil} />
      <Retorno estado={eReenv} />
      <Retorno estado={eAtivo} />
    </div>
  );
}

export function FormularioBaseComissao({ base }: { base: BaseComissao }) {
  const [estado, acao, enviando] = useActionState<EstadoEquipe, FormData>(salvarBaseComissaoAcao, {});
  return (
    <Formulario action={acao} estado={estado} className="formulario-acao sem-borda" noValidate>
      <div className="linha-acao">
        <label htmlFor="comissao-base" className="visualmente-oculto">Comissão da venda</label>
        <select id="comissao-base" name="base" defaultValue={base}>
          {(Object.keys(ROTULO_BASE_COMISSAO) as BaseComissao[]).map((b) => <option key={b} value={b}>{ROTULO_BASE_COMISSAO[b]}</option>)}
        </select>
        <button type="submit" className="botao-neutro botao-pequeno" disabled={enviando}>Salvar base</button>
      </div>
      <Retorno estado={estado} />
    </Formulario>
  );
}

export function FormularioComissao({ id, nome, vendaBps, servicoBps }: { id: string; nome: string; vendaBps: number; servicoBps: number }) {
  const [estado, acao, enviando] = useActionState<EstadoEquipe, FormData>(salvarComissaoAcao, {});
  return (
    <Formulario action={acao} estado={estado} className="formulario-acao sem-borda" aria-label={`Comissão de ${nome}`} noValidate>
      <input type="hidden" name="id" value={id} />
      <div className="linha-comissao">
        <div className="campo">
          <label htmlFor={`com-venda-${id}`}>Vendas (%)</label>
          <input id={`com-venda-${id}`} name="venda" inputMode="decimal" defaultValue={vendaBps ? formatarPercentualBps(vendaBps) : ''} placeholder="0" />
        </div>
        <div className="campo">
          <label htmlFor={`com-servico-${id}`}>Serviços da OS (%)</label>
          <input id={`com-servico-${id}`} name="servico" inputMode="decimal" defaultValue={servicoBps ? formatarPercentualBps(servicoBps) : ''} placeholder="0" />
        </div>
        <button type="submit" className="botao-neutro botao-pequeno" disabled={enviando}>{enviando ? 'Salvando…' : 'Salvar'}</button>
      </div>
      <Retorno estado={estado} />
    </Formulario>
  );
}
