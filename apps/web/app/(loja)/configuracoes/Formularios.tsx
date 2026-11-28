'use client';

import { useActionState } from 'react';
import { Campo } from '@/components/Campo.tsx';
import { definirNumeracaoAcao, salvarDadosLojaAcao, type EstadoConfig } from '@/lib/configuracoes/acoes.ts';
import { Formulario } from '@/components/Formulario.tsx';

function Retorno({ estado }: { estado: EstadoConfig }) {
  if (estado.erro) return <p className="erro" role="alert">{estado.erro}</p>;
  if (estado.ok) return <p className="aviso-ok" role="status">{estado.ok}</p>;
  return null;
}

export function FormularioDadosLoja({ nome, cnpj }: { nome: string; cnpj: string }) {
  const [estado, acao, enviando] = useActionState<EstadoConfig, FormData>(salvarDadosLojaAcao, {});
  return (
    <Formulario action={acao} estado={estado} className="formulario-acao sem-borda" noValidate>
      <div className="grade-campos">
        <Campo nome="nome" rotulo="Nome da loja" defaultValue={nome} maxLength={120} required autoComplete="organization" erro={estado.erros?.nome} />
        <Campo nome="cnpj" rotulo="CNPJ" defaultValue={cnpj} maxLength={18} autoComplete="off" placeholder="00.000.000/0000-00"
          ajuda="Aceita o CNPJ novo, com letras e números." erro={estado.erros?.cnpj} />
      </div>
      <div className="linha-acao">
        <button type="submit" className="botao-principal botao-pequeno" disabled={enviando}>{enviando ? 'Salvando…' : 'Salvar dados da loja'}</button>
      </div>
      <Retorno estado={estado} />
    </Formulario>
  );
}

export function FormularioNumeracao({ chave, rotulo, prefixo, proximo }: { chave: string; rotulo: string; prefixo: string; proximo: number }) {
  const [estado, acao, enviando] = useActionState<EstadoConfig, FormData>(definirNumeracaoAcao, {});
  const id = `inicio-${chave}`;
  return (
    <Formulario action={acao} estado={estado} className="linha-numeracao">
      <input type="hidden" name="chave" value={chave} />
      <div className="campo">
        <label htmlFor={id}>{rotulo} <span className="discreto">({prefixo})</span></label>
        <div className="linha-acao">
          <input id={id} name="inicio" inputMode="numeric" defaultValue={String(proximo)} className="numero" aria-describedby={`${id}-ajuda`} />
          <button type="submit" className="botao-neutro botao-pequeno" disabled={enviando}>{enviando ? 'Salvando…' : 'Definir'}</button>
        </div>
        <p id={`${id}-ajuda`} className="ajuda numero">Próximo número: {proximo.toLocaleString('pt-BR')}. Só pode aumentar.</p>
      </div>
      <Retorno estado={estado} />
    </Formulario>
  );
}
