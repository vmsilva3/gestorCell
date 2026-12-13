# Deploy na Vercel

O app (`apps/web`) roda na Vercel, perto do banco (Supabase em São Paulo).

## Projeto

- Repositório `vmsilva3/gestorCell`, branch `main`, **Root Directory `apps/web`**.
- Framework Next.js; instalação pelo pnpm (a Vercel lê o `pnpm-lock.yaml`).
- Região das funções: **São Paulo (`gru1`)**, também em `apps/web/vercel.json`.
- Node.js **22.x**.
- **Não** usar a integração "Supabase" da Vercel: ela injeta variáveis com o
  usuário `postgres`, que ignora a RLS.

## Variáveis de ambiente

| Nome | Ambientes | Observação |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | todos | `https://<ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | todos | chave pública (`sb_publishable_…`) |
| `DATABASE_URL` | só Production, Sensitive | pooler em modo transação (porta 6543), usuário `gestorcell_web` |
| `SUPABASE_SECRET_KEY` | só Production, Sensitive | chave secreta (`sb_secret_…`), usada para convidar a equipe, para as fotos (Storage) e no Entrar (para o limite de tentativas contar por pessoa; ligar "IP Address Forwarding" em Authentication › Rate Limits do Supabase) |
| `APP_URL` | só Production | endereço público do app, sem barra no fim |
| `SUPORTE_WHATSAPP` | Production (opcional) | WhatsApp do suporte, DDD + número, só dígitos, sem o 55; liga o "Falar com o suporte" (sem ela, o botão não aparece) |

As variáveis `NEXT_PUBLIC_…` entram no build: depois de mudá-las, faça
**Redeploy**. Ao iniciar, o servidor escreve no log o que estiver faltando
ou errado (`lib/config.ts`).

Previews de PR ficam sem `DATABASE_URL` e sem a chave secreta de propósito,
para nenhum código em revisão tocar o banco de produção.

## Supabase

Em Authentication › URL Configuration:

- Site URL: o `APP_URL`.
- Redirect URLs: `<APP_URL>/auth/confirmar` e `<APP_URL>/auth/convite`
  (mais os de `http://localhost:3123` para testar no computador).

Storage: o bucket privado `fotos` é criado pela migração 0015 (não marque
como público). Nenhuma política para `anon` ou `authenticated` no
`storage.objects`: só o servidor, com a chave secreta, lê e grava.

## Migrações

O merge na `main` publica o código na hora. Migração nova vai para a produção
depois do CI verde e **antes** do merge (conector do Supabase, `apply_migration`),
e em seguida `get_advisors`. As migrações só acrescentam, então o código que
já está no ar continua funcionando.

## Depois do deploy

- `GET <APP_URL>/api/saude` responde `{"ok":true}`.
- Log da função sem "configuração incompleta".
- Entrar com a conta de teste e abrir Estoque.
