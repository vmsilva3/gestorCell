// Limpa o que o navegador manda sobre um erro antes de gravar. Puro.
// Nada de dados da loja: só texto técnico, cortado nos limites do banco.

export interface RegistroErro {
  rota: string;
  mensagem: string;
  pilha: string | null;
  digest: string | null;
  navegador: string | null;
  idioma: string | null;
}

function texto(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null;
  // tira caracteres de controle (exceto quebra de linha da pilha)
  // eslint-disable-next-line no-control-regex
  const t = v.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').trim();
  return t ? t.slice(0, max) : null;
}

// Links do cliente (/r/, /acompanhar/, /o/): o código no caminho abre o
// documento sem login, então não fica gravado no registro de erros.
const LINK_DO_CLIENTE = /(\/(?:r|acompanhar|o)\/)[A-Za-z0-9_-]{8,}/g;

/** Troca o código dos links do cliente por "…" em qualquer texto do registro. */
export function semCodigoDoLink(t: string): string {
  return t.replace(LINK_DO_CLIENTE, '$1…');
}

/** Só o caminho, sem a parte depois de "?" (pode ter busca digitada) nem domínio, e sem o código do link do cliente. */
export function limparRota(v: unknown): string {
  const t = texto(v, 300) ?? '/';
  try {
    return semCodigoDoLink(new URL(t, 'http://x.invalid').pathname).slice(0, 300);
  } catch {
    return '/';
  }
}

export function lerRegistroErro(corpo: unknown, navegador: string | null): RegistroErro | null {
  if (!corpo || typeof corpo !== 'object') return null;
  const o = corpo as Record<string, unknown>;
  const mensagem = texto(o.mensagem, 1000);
  if (!mensagem) return null;
  const pilha = texto(o.pilha, 4000);
  return {
    rota: limparRota(o.rota),
    mensagem: semCodigoDoLink(mensagem),
    pilha: pilha === null ? null : semCodigoDoLink(pilha),
    digest: typeof o.digest === 'string' && /^[0-9A-Za-z-]{1,64}$/.test(o.digest) ? o.digest : null,
    navegador: texto(navegador, 400),
    idioma: texto(o.idioma, 40),
  };
}
