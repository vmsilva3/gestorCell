// Confere no servidor se a senha já apareceu em vazamentos (Pwned Passwords,
// por faixa). Só sai daqui o começo (5 caracteres) do SHA-1 da senha; a
// comparação é feita no packages/core. A senha nunca é enviada nem vai para o log.
//
// Se o serviço falhar ou demorar mais que o tempo limite, deixa seguir (não
// trava o cadastro) e registra no log só o motivo.
//
// SENHA_VAZADA_CONFERENCIA (variável de ambiente):
//   vazio      confere de verdade (produção)
//   simulada   não sai para a internet: só SENHA_VAZADA_DE_TESTE conta como
//              vazada (usado no ponta a ponta do CI)
//   desligada  não confere
import { createHash } from 'node:crypto';
import { faixaDoSha1, senhaVazada } from '@gestorcell/core';

export const URL_FAIXA = 'https://api.pwnedpasswords.com/range/';
export const TEMPO_LIMITE_MS = 2000;
/** Senha que o modo "simulada" trata como vazada (só para testes). */
export const SENHA_VAZADA_DE_TESTE = 'senha-vazada-de-teste-123';

type Busca = (url: string, init: RequestInit) => Promise<Response>;

export interface OpcoesConferencia {
  modo?: string;
  buscar?: Busca;
  tempoLimiteMs?: number;
  log?: (mensagem: string) => void;
}

function sha1(texto: string): string {
  return createHash('sha1').update(texto, 'utf8').digest('hex');
}

/** true só quando o serviço confirmou que a senha está em algum vazamento. */
export async function senhaJaVazou(senha: string, opcoes: OpcoesConferencia = {}): Promise<boolean> {
  const modo = (opcoes.modo ?? process.env.SENHA_VAZADA_CONFERENCIA ?? '').trim().toLowerCase();
  if (modo === 'desligada') return false;
  const { prefixo, sufixo } = faixaDoSha1(sha1(senha));
  if (modo === 'simulada') {
    const teste = faixaDoSha1(sha1(SENHA_VAZADA_DE_TESTE));
    return prefixo === teste.prefixo && senhaVazada(`${teste.sufixo}:1`, sufixo);
  }
  const log = opcoes.log ?? ((m: string) => console.warn(m));
  const buscar: Busca = opcoes.buscar ?? ((url, init) => fetch(url, init));
  try {
    const resposta = await buscar(`${URL_FAIXA}${prefixo}`, {
      headers: { 'Add-Padding': 'true', 'User-Agent': 'Givtec' },
      signal: AbortSignal.timeout(opcoes.tempoLimiteMs ?? TEMPO_LIMITE_MS),
      cache: 'no-store',
    });
    if (!resposta.ok) {
      log(`senha vazada: serviço respondeu ${resposta.status}; seguiu sem conferir`);
      return false;
    }
    return senhaVazada(await resposta.text(), sufixo);
  } catch (e) {
    const motivo = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError') ? 'demorou demais' : 'falhou';
    log(`senha vazada: serviço ${motivo}; seguiu sem conferir`);
    return false;
  }
}
