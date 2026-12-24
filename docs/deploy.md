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
| `SENHA_VAZADA_CONFERENCIA` | não criar na produção | só para testes (`simulada` ou `desligada`); vazia, o servidor recusa senhas vazadas consultando a API Pwned Passwords |
| `SUPORTE_WHATSAPP` | Production (opcional) | WhatsApp do suporte, DDD + número, só dígitos, sem o 55; liga o "Falar com o suporte" (sem ela, o botão não aparece) e os botões de WhatsApp da página de venda, abertos a qualquer visitante (sem ela, voltam para as dúvidas da página) |

As variáveis `NEXT_PUBLIC_…` entram no build: depois de mudá-las, faça
**Redeploy**. Ao iniciar, o servidor escreve no log o que estiver faltando
ou errado (`lib/config.ts`).

Previews de PR ficam sem `DATABASE_URL` e sem a chave secreta de propósito,
para nenhum código em revisão tocar o banco de produção.

## Supabase

Em Authentication › URL Configuration:

- Site URL: o `APP_URL`. Os modelos de e-mail (`supabase/templates/`) montam
  o link com ele (`{{ .SiteURL }}/auth/aceitar?...`).
- Redirect URLs, para cada endereço do app (o atual e os antigos que
  continuam no ar): `<endereço>/auth/aceitar`, `<endereço>/auth/confirmar` e
  `<endereço>/auth/convite`. Mais os mesmos três em `http://localhost:3000`
  (porta do `pnpm dev`, igual ao `supabase/config.toml`) para testar no
  computador. O `/auth/aceitar` é o que os e-mails de confirmação, nova senha
  e convite abrem: sem ele, esses links não entram.

## E-mails

Os modelos ficam em `supabase/templates/` e são colados à mão no painel do
Supabase (Authentication › Emails › Templates). O logo vem de
`https://givtec.com.br/marca/givtec-email.png`: cole só depois que esse
endereço abrir (depois do merge e do deploy).

| Modelo no painel | Arquivo | Assunto |
|---|---|---|
| Confirm signup | `confirmacao.html` | Confirme seu e-mail no Givtec |
| Invite user | `convite.html` | Você foi convidado para o Givtec |
| Reset password | `recuperacao.html` | Crie uma nova senha no Givtec |

Em cada um: confira o assunto, abra o código do corpo (Source), apague tudo,
cole o arquivo inteiro e salve. Depois, peça uma nova senha em "Esqueci minha
senha" para ver o e-mail chegar e o botão abrir a tela "Aceitar".

## Domínio

- Hoje (visto em 16/12/2026): o projeto da Vercel se chama `givtec` e o app
  responde em https://givtec.vercel.app. O endereço antigo
  `gestorcell.vercel.app` redireciona (307) para ele, mantendo o caminho, então
  links antigos (`/r/...`, `/acompanhar/...`, `/o/...`) continuam abrindo.
  Domínio próprio: `givtec.com.br` (ADR 0004), respondendo desde 17/12/2026
  (`/api/saude` com `{"ok":true}`). Confirmar os passos de `APP_URL` e Supabase abaixo.
- Na Vercel, `givtec.com.br` fica em Production e `www.givtec.com.br`
  redireciona (308) para ele. Invertido, os avisos da Stripe falham.
- Para ligar: registrar no Registro.br; adicionar `givtec.com.br` e
  `www.givtec.com.br` em Vercel › givtec › Settings › Domains; criar no
  Registro.br os registros DNS que a Vercel mostrar; esperar a Vercel marcar
  "Valid Configuration" e conferir `https://givtec.com.br/api/saude`
  (`{"ok":true}`, certificado válido).
- Só então: `APP_URL` = `https://givtec.com.br` (só Production, sem barra no
  fim) e Redeploy; no Supabase, Site URL = `https://givtec.com.br` e os três
  Redirect URLs dele **acrescentados**.
- **O endereço antigo continua no ar e nos Redirect URLs.** Recibos (`/r/`),
  OS (`/acompanhar/`), orçamentos (`/o/`) e convites já enviados usam ele.
  Não remova `gestorcell.vercel.app` (nem o redirecionamento dele) da Vercel
  nem dos Redirect URLs do Supabase.
- Antes de trocar, confirme que nenhuma loja tem venda guardada sem internet
  esperando envio: ela fica no navegador, presa ao endereço antigo. Depois da
  troca, quem estava logado entra de novo no endereço novo, e quem instalou o
  app no celular instala de novo por ele.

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
