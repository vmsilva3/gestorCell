'use client';

import { useActionState } from 'react';
import { Formulario } from '@/components/Formulario.tsx';
import { ajustarSaldoAcao, ativarContaAcao, contasPadraoAcao, criarContaFinanceiraAcao, transferirAcao, type EstadoConta } from '@/lib/financeiro/acoes.ts';

type Opcao = { id: string; nome: string };
const Aviso = ({ e }: { e: EstadoConta }) => (e.erro ? <p className="erro" role="alert">{e.erro}</p> : e.ok ? <p className="aviso-ok" role="status">{e.ok}</p> : null);

export function Transferir({ contas, hoje }: { contas: Opcao[]; hoje: string }) {
  const [estado, acao, enviando] = useActionState<EstadoConta, FormData>(transferirAcao, {});
  return (
    <Formulario action={acao} estado={estado} limparAoSalvar className="formulario-acao sem-borda" noValidate>
      <div className="grade-campos">
        <div className="campo"><label htmlFor="transf-de">De</label>
          <select id="transf-de" name="de" defaultValue={contas[0]?.id}>{contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></div>
        <div className="campo"><label htmlFor="transf-para">Para</label>
          <select id="transf-para" name="para" defaultValue={contas[1]?.id}>{contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></div>
        <div className="campo"><label htmlFor="transf-valor">Valor (R$)</label><input id="transf-valor" name="valor" inputMode="decimal" placeholder="0,00" /></div>
        <div className="campo"><label htmlFor="transf-data">Data</label><input id="transf-data" name="data" type="date" max={hoje} defaultValue={hoje} /></div>
      </div>
      <div className="campo"><label htmlFor="transf-desc">Descrição (opcional)</label><input id="transf-desc" name="descricao" maxLength={120} placeholder="Ex.: depósito do dinheiro do caixa" /></div>
      <Aviso e={estado} />
      <div className="linha-acao"><button type="submit" className="botao-neutro botao-pequeno" disabled={enviando}>Transferir</button></div>
    </Formulario>
  );
}

export function NovaContaFinanceira() {
  const [estado, acao, enviando] = useActionState<EstadoConta, FormData>(criarContaFinanceiraAcao, {});
  return (
    <Formulario action={acao} estado={estado} limparAoSalvar className="formulario-acao sem-borda" noValidate>
      <div className="grade-campos">
        <div className="campo"><label htmlFor="conta-fin-nome">Nome</label><input id="conta-fin-nome" name="nome" maxLength={60} placeholder="Ex.: Banco X" /></div>
        <div className="campo"><label htmlFor="conta-fin-tipo">Tipo</label>
          <select id="conta-fin-tipo" name="tipo" defaultValue="banco"><option value="banco">Banco</option><option value="caixa">Caixa / cofre</option><option value="maquininha">Conta da maquininha</option></select></div>
        <div className="campo"><label htmlFor="conta-fin-saldo">Saldo de hoje (R$)</label><input id="conta-fin-saldo" name="saldo" inputMode="decimal" placeholder="0,00" /></div>
      </div>
      <Aviso e={estado} />
      <div className="linha-acao"><button type="submit" className="botao-neutro botao-pequeno" disabled={enviando}>Criar conta</button></div>
    </Formulario>
  );
}

export function ContasDoCaixa({ contas, dinheiro, pix }: { contas: Opcao[]; dinheiro: string; pix: string }) {
  const [estado, acao, enviando] = useActionState<EstadoConta, FormData>(contasPadraoAcao, {});
  return (
    <Formulario action={acao} estado={estado} className="formulario-acao sem-borda">
      <div className="grade-campos">
        <div className="campo"><label htmlFor="padrao-dinheiro">Dinheiro do caixa vai para</label>
          <select id="padrao-dinheiro" name="dinheiro" defaultValue={dinheiro}>{contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></div>
        <div className="campo"><label htmlFor="padrao-pix">Pix do caixa vai para</label>
          <select id="padrao-pix" name="pix" defaultValue={pix}>{contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></div>
      </div>
      <p className="ajuda">Cartões entram quando você dá baixa na conta a receber da maquininha.</p>
      <Aviso e={estado} />
      <div className="linha-acao"><button type="submit" className="botao-neutro botao-pequeno" disabled={enviando}>Salvar contas do caixa</button></div>
    </Formulario>
  );
}

export function AtivarConta({ id, nome, ativa }: { id: string; nome: string; ativa: boolean }) {
  const [estado, acao, enviando] = useActionState<EstadoConta, FormData>(ativarContaAcao, {});
  return (
    <Formulario action={acao} estado={estado}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="ativa" value={ativa ? 'nao' : 'sim'} />
      <button type="submit" className={ativa ? 'link-botao link-perigo' : 'link-botao'} disabled={enviando} aria-label={`${ativa ? 'Desativar' : 'Reativar'} ${nome}`}>{ativa ? 'Desativar' : 'Reativar'}</button>
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
    </Formulario>
  );
}

export function AjustarSaldo({ contas, hoje }: { contas: Opcao[]; hoje: string }) {
  const [estado, acao, enviando] = useActionState<EstadoConta, FormData>(ajustarSaldoAcao, {});
  return (
    <Formulario action={acao} estado={estado} limparAoSalvar className="formulario-acao sem-borda" noValidate>
      <div className="grade-campos">
        <div className="campo"><label htmlFor="ajuste-conta">Conta</label>
          <select id="ajuste-conta" name="conta" defaultValue={contas[0]?.id}>{contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></div>
        <div className="campo"><label htmlFor="ajuste-sentido">O saldo</label>
          <select id="ajuste-sentido" name="sentido" defaultValue="entrada"><option value="entrada">Aumenta (entrou dinheiro)</option><option value="saida">Diminui (saiu dinheiro)</option></select></div>
        <div className="campo"><label htmlFor="ajuste-valor">Valor (R$)</label><input id="ajuste-valor" name="valor" inputMode="decimal" placeholder="0,00" /></div>
        <div className="campo"><label htmlFor="ajuste-data">Data</label><input id="ajuste-data" name="data" type="date" max={hoje} defaultValue={hoje} /></div>
      </div>
      <div className="campo"><label htmlFor="ajuste-motivo">Motivo</label>
        <input id="ajuste-motivo" name="motivo" maxLength={150} placeholder="Ex.: dinheiro que a loja já tinha antes do sistema" />
        <p className="ajuda">Para acertar o saldo com o que existe de verdade. Para passar dinheiro de uma conta para outra, use Transferir.</p></div>
      <Aviso e={estado} />
      <div className="linha-acao"><button type="submit" className="botao-neutro botao-pequeno" disabled={enviando}>Ajustar saldo</button></div>
    </Formulario>
  );
}
