# Estado atual e próximo passo

Atualizado em 26/11/2026 (v0.2.0). Leia isto primeiro ao abrir uma sessão nova: a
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
6. Etapa 1b entregue (`v0.2.0`, PRs #6 a #24): aplicação web no ar em
   https://gestorcell.vercel.app.

## O que está pronto

| Parte | Situação |
|---|---|
| `packages/core` | Dinheiro, IMEI, CNPJ (numérico e alfanumérico), taxas e calculadora de cobrança, preço e margem, status do aparelho, cálculo de entrada, permissões, garantia. |
| `packages/db` | Migrações 0001 a 0009, 14 grupos de testes (RLS, regras, API pública fechada, `search_path`, sessão do login, CNPJ). |
| `apps/web` | Next.js 16 na Vercel (`gru1`). `lib/db`: única porta para o banco (`comEmpresa`). `lib/auth`: login (Supabase Auth), `exigirSessao`, `exigirPermissao` (ações) e `exigirPermissaoTela` (páginas). Telas: Entrar, Criar conta, Concluir cadastro, Esqueci minha senha, Início, Estoque, Entrada de aparelhos, Ficha do aparelho, Configurações e Equipe (convite por e-mail). |
| CI | GitHub Actions: tipos, 107 testes, build, testes do banco e 39 de integração em Postgres 17, e ponta a ponta (Playwright) contra um Supabase local em celular, tablet e computador. |
| Backup | `backup.yml` diário às 03:17 (Brasília), criptografado, 30 dias. Testado em 23/11 com sucesso. |
| Produção | App: https://gestorcell.vercel.app (Vercel, projeto `gestorcell`, `docs/deploy.md`). Banco e login: Supabase, projeto **GestorCell**, ref `yqsxnwigswybdonuvwpv`, São Paulo (`sa-east-1`), Postgres 17, plano Free. |

### Banco de produção

- Migrações 0001 a 0009 aplicadas e registradas em `controle.migracao`. Esse
  schema foi criado pelo pacote de instalação inicial e não existe nos bancos
  de teste.
- Migrações novas: aplicar pelo conector do Supabase (`apply_migration`) só
  depois de passarem no CI, e conferir em seguida com `get_advisors`
  (segurança e desempenho).
- Data API do Supabase desativada no projeto; `anon` e `authenticated` sem
  nenhum acesso (conferido).
- Verificador de segurança: só o aviso de proteção contra senhas vazadas
  (configuração do Supabase Auth). Avisos de "índice não usado" são
  esperados enquanto o banco estiver vazio.
- Usuário de conexão da aplicação: `gestorcell_web` (LOGIN, membro de
  `gestorcell_app`, sem superusuário nem bypass de RLS). A senha está com o
  dono do produto, nunca no repositório.
- Segredos do GitHub Actions: `SUPABASE_DB_URL` (session pooler, usuário
  `postgres`) e `BACKUP_PASSPHRASE`.

## Pendências fora do código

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

## Dados de teste na produção

Loja Teste, da conta `vitorsilva.m33+teste@gmail.com` (Dono), com o
Vendedor Teste (`vitorsilva.m33+vendedor@gmail.com`). Entradas EN 000001
(2 aparelhos de exemplo, um deles baixado) e EN 000002 (Fornecedor Teste).
Podem ser apagados quando o dono do produto pedir.

## Próximo passo: etapa 1c (estoque completo)

Ver `docs/roadmap.md`. Antes de lojas reais, fora do código:

- **SMTP próprio** no Supabase: e-mails em português, mais envios por hora e
  modelos editáveis. Com ele: links com `token_hash` (funcionam em qualquer
  aparelho) e um botão "Aceitar" dentro do app antes de usar o link, porque
  leitores de link podem gastar o link de uso único (aconteceu no teste do
  convite).
- **Plano Pro** do Supabase e proteção contra senhas vazadas.
- **Vercel Pro** antes de cobrar das lojas (o Hobby é só para uso não comercial).
- Conferir o app num celular de verdade (Safari no iPhone, Chrome no Android).

Padrão das telas: regras puras em `lib/<tela>/regras.ts` com teste; consulta
e gravação que recebem a transação (`tx`) do `comEmpresa`, testadas em
`*.banco.ts`; página chama `exigirPermissaoTela`, ação chama
`exigirPermissao`; tela nova entra no menu (`lib/menu.ts`) e no fluxo de
ponta a ponta (`apps/web/e2e/`).

Cuidados aprendidos: parâmetro `jsonb` vai com `sql.json(objeto)` (string num
parâmetro `jsonb` é codificada de novo e chega como texto); resultado do
driver é `Result`, não `Array` (use `[...linhas]` antes de `deepEqual`);
valores sensíveis usam `Sensivel` dentro de `ValoresSensiveis` (o CSS os
esconde por padrão).

### Mensagem sugerida para abrir a sessão nova

> Leia o CLAUDE.md e o docs/estado-atual.md e siga para a etapa 1c, uma parte
> por PR, com CI verde antes de cada merge.
