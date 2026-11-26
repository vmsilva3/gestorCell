# Estado atual e próximo passo

Atualizado em 26/11/2026. Leia isto primeiro ao abrir uma sessão nova: a
conversa onde o projeto começou não fica disponível para outras sessões.

## Como chegamos aqui

1. Estudo de mercado e de viabilidade de um sistema para lojas de celular.
2. Mapeamento funcional de dois sistemas concorrentes, documentos privados do
   dono do produto: não copie nomes, textos nem dados de demonstração deles.
3. Especificação do produto e protótipo de 25 telas (links no `CLAUDE.md`).
   O protótipo é a referência visual e de fluxo para as telas da etapa 1b.
4. Etapa 1a entregue: núcleo de regras (`packages/core`) e banco
   (`packages/db`), com CI.
5. Infraestrutura no Supabase decidida e aplicada (decisão 0003).
6. Etapa 1b em andamento: partes 1 a 4 e telas 5a a 5c entregues (PRs #6 a #17).

## O que está pronto

| Parte | Situação |
|---|---|
| `packages/core` | Dinheiro, IMEI, taxas e calculadora de cobrança, preço e margem, status do aparelho, cálculo de entrada, permissões, garantia. 40 testes. |
| `packages/db` | Migrações 0001 a 0005, 12 grupos de testes (RLS, regras, API pública fechada, `search_path`). |
| `apps/web` | Next.js 16 (App Router). `lib/db`: `comEmpresa` e `buscarSessao`, a única porta para o banco. `lib/auth`: login com e-mail e senha (Supabase Auth), `exigirSessao`, `exigirPermissao`. `lib/cadastro`: criar conta e loja. Telas: Entrar, Criar conta, Concluir cadastro, Início ("Começar a usar"), Estoque (filtros, busca por IMEI) e Entrada de aparelhos. Casca com menu lateral e barra inferior no celular. |
| CI | GitHub Actions com pnpm e lockfile: tipos, testes (53), build, testes do banco e testes de integração do `lib/db` em Postgres 17. |
| Backup | `backup.yml` diário às 03:17 (Brasília), criptografado, 30 dias. Testado em 23/11 com sucesso. |
| Produção | Supabase, projeto **GestorCell**, ref `yqsxnwigswybdonuvwpv`, região São Paulo (`sa-east-1`), Postgres 17, plano Free. |

### Banco de produção

- Migrações 0001 a 0008 aplicadas e registradas em `controle.migracao`. Esse
  schema foi criado pelo pacote de instalação inicial e não existe nos bancos
  de teste.
- Migrações novas: aplicar pelo conector do Supabase (`apply_migration`) só
  depois de passarem no CI, e conferir em seguida com `get_advisors`
  (segurança e desempenho).
- Data API do Supabase desativada no projeto; `anon` e `authenticated` sem
  nenhum acesso (conferido).
- Verificador de segurança sem avisos. Avisos de "índice não usado" são
  esperados enquanto o banco estiver vazio.
- Usuário de conexão da aplicação: `gestorcell_web` (LOGIN, membro de
  `gestorcell_app`, sem superusuário nem bypass de RLS). A senha está com o
  dono do produto, nunca no repositório.
- Segredos do GitHub Actions: `SUPABASE_DB_URL` (session pooler, usuário
  `postgres`) e `BACKUP_PASSPHRASE`.

## Pendências fora do código

- Tags `v0.1.0`, `v0.1.1` e `v0.1.2` a criar em Releases no GitHub. A sessão
  original não tinha permissão para enviar tags.
- Testar a restauração de uma cópia do backup quando houver dados reais, e
  documentar o passo a passo.
- Subir o Supabase para o plano Pro antes da primeira loja real registrar vendas.

## Ambiente local

- Node 22 e pnpm (via corepack). `pnpm install`, depois `pnpm dev`.
- `apps/web/.env.local` (fora do git), modelo em `apps/web/.env.example`:
  `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (valores
  públicos, no painel do Supabase) e `DATABASE_URL` do pooler em modo
  transação com o usuário `gestorcell_web` (senha com o dono do produto).
- `APP_URL` só é obrigatório em produção (link de confirmação do e-mail).
- Os testes de integração do `lib/db` rodam pelo `pnpm test:db` (precisa de Postgres 17).

## Próximo passo: etapa 1b, a partir da parte 5d (Ficha do aparelho)

Feito: 1. base do `apps/web` (PR #6) · 2. `comEmpresa` (PR #7) · 3. login e
permissão no servidor, migrações 0006 a 0008 (PRs #8 a #10) · 4. cadastro da
loja (PR #12) · aviso de configuração e páginas de erro (PR #14) · 5a. casca
e Início (PR #15) · 5b. Estoque (PR #16) · 5c. Entrada de aparelhos (PR #17).

Testado de ponta a ponta com a conta de teste `vitorsilva.m33+teste@gmail.com`
(Loja Teste, na produção): cadastro com confirmação de e-mail (ligada no
Supabase), login, Estoque e uma entrada real (EN 000002). A Loja Teste tem
também a entrada EN 000001 com 2 aparelhos marcados como exemplo.

Padrão das telas: regras puras em `lib/<tela>/*.ts` com teste; consulta que
recebe a transação (`tx`) do `comEmpresa`, testada em `*.banco.ts` (o
`db-test.sh` roda todos); página chama `exigirPermissao` e só então o banco.
Tela nova entra no menu em `lib/menu.ts`; passo do Início em `lib/inicio/passos.ts`.

Cuidados aprendidos: parâmetro `jsonb` vai com `sql.json(objeto)` (string
num parâmetro `jsonb` é codificada de novo e chega como texto); resultado do
driver é `Result`, não `Array` (use `[...linhas]` antes de `deepEqual`).

Antes de abrir o cadastro para lojas reais: `APP_URL` e `SUPABASE_SECRET_KEY`
no deploy, liberar `<APP_URL>/auth/confirmar` e `<APP_URL>/auth/convite` em
Supabase › Authentication › URL Configuration e configurar SMTP próprio. O
e-mail padrão do Supabase manda poucas mensagens por hora, em inglês, e não
deixa editar os modelos. Com SMTP: modelos em português e com
`token_hash` (funciona em qualquer aparelho) e um botão "Aceitar" dentro do
app antes de usar o link, porque leitores de link podem gastar o link de uso
único (aconteceu no teste do convite). Ligar também a proteção contra senhas
vazadas (aviso do verificador de segurança; provavelmente só no plano Pro).

5. Telas, seguindo o protótipo e o sistema visual da especificação (seção 11):
   Falta: Ficha do aparelho (5d) e Configurações: dados da loja, usuários e
   permissões, listas e numeração (5e). Primeiro acesso, Estoque e Entrada
   já estão prontos.
6. Testes de ponta a ponta (Playwright) para cadastro, entrada e busca por
   IMEI; CI atualizado; deploy na Vercel (região `gru1`, perto do banco).
7. Versão `v0.2.0` no CHANGELOG ao final.

### Mensagem sugerida para abrir a sessão nova

> Leia o CLAUDE.md e o docs/estado-atual.md e siga para a etapa 1b, uma parte
> por PR, com CI verde antes de cada merge.
