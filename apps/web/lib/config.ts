// Confere as variáveis de ambiente do app. Pura (recebe o env), para testar.
// Roda quando o servidor inicia (instrumentation.ts) e diz em português o que
// falta ou está errado, em vez de o app quebrar mais tarde numa tela genérica.

export interface ProblemaConfig {
  variavel: string;
  problema: string;
}

type Env = Record<string, string | undefined>;

function urlValida(valor: string, protocolos: string[]): URL | null {
  try {
    const u = new URL(valor);
    return protocolos.includes(u.protocol) ? u : null;
  } catch {
    return null;
  }
}

export function conferirConfig(env: Env): ProblemaConfig[] {
  const problemas: ProblemaConfig[] = [];
  const producao = env.NODE_ENV === 'production';
  const obrigatoria = (nome: string): string | null => {
    const v = env[nome]?.trim();
    if (!v) {
      problemas.push({ variavel: nome, problema: 'não configurada' });
      return null;
    }
    return v;
  };

  const supabase = obrigatoria('NEXT_PUBLIC_SUPABASE_URL');
  if (supabase && !urlValida(supabase, ['https:', 'http:'])) {
    problemas.push({ variavel: 'NEXT_PUBLIC_SUPABASE_URL', problema: 'precisa ser um endereço como https://<ref>.supabase.co' });
  }
  obrigatoria('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY');

  const banco = obrigatoria('DATABASE_URL');
  if (banco) {
    const u = urlValida(banco, ['postgres:', 'postgresql:']);
    if (!u) {
      problemas.push({ variavel: 'DATABASE_URL', problema: 'precisa começar com postgresql:// (se a senha tiver símbolos, codifique-os)' });
    } else {
      // No pooler do Supabase o usuário vem como "<papel>.<ref-do-projeto>".
      const papel = decodeURIComponent(u.username).split('.')[0];
      if (papel === 'postgres') {
        problemas.push({
          variavel: 'DATABASE_URL',
          problema: 'usa o usuário postgres, dono das tabelas, que ignora a RLS. Use gestorcell_web',
        });
      }
    }
  }

  if (producao && !env.SUPABASE_SECRET_KEY?.trim()) {
    problemas.push({ variavel: 'SUPABASE_SECRET_KEY', problema: 'não configurada (usada para convidar a equipe)' });
  }

  const app = env.APP_URL?.trim();
  if (app) {
    if (!urlValida(app, ['https:', 'http:'])) {
      problemas.push({ variavel: 'APP_URL', problema: 'precisa ser um endereço como https://app.exemplo.com.br' });
    }
  } else if (producao) {
    problemas.push({ variavel: 'APP_URL', problema: 'não configurada (usada no link de confirmação do e-mail)' });
  }

  // Cobrança (Stripe): opcional até a loja poder assinar; as duas andam juntas.
  const stripe = env.STRIPE_SECRET_KEY?.trim();
  const aviso = env.STRIPE_WEBHOOK_SECRET?.trim();
  if (stripe && !/^(sk|rk)_(test|live)_/.test(stripe)) {
    problemas.push({ variavel: 'STRIPE_SECRET_KEY', problema: 'precisa ser a chave secreta da Stripe (começa com sk_test_ ou sk_live_), nunca a publicável (pk_)' });
  }
  if (aviso && !aviso.startsWith('whsec_')) {
    problemas.push({ variavel: 'STRIPE_WEBHOOK_SECRET', problema: 'precisa ser a chave de assinatura do webhook (começa com whsec_)' });
  }
  if (stripe && !aviso) problemas.push({ variavel: 'STRIPE_WEBHOOK_SECRET', problema: 'não configurada (sem ela, os avisos de pagamento não chegam)' });
  if (aviso && !stripe) problemas.push({ variavel: 'STRIPE_SECRET_KEY', problema: 'não configurada (precisa andar junto com STRIPE_WEBHOOK_SECRET)' });
  return problemas;
}

export function mensagemConfig(problemas: readonly ProblemaConfig[]): string {
  const linhas = problemas.map((p) => `  - ${p.variavel}: ${p.problema}`);
  return ['Givtec: configuração incompleta. Corrija e reinicie o servidor (modelo em apps/web/.env.example):', ...linhas].join('\n');
}
