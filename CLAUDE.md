# GestorCell — instruções para quem trabalha neste repositório

Sistema de gestão (SaaS) para lojas de celular no Brasil: estoque por IMEI,
venda com troca, assistência técnica, financeiro e cotação de fornecedores.
Nome comercial ainda em definição (finalistas: Bipa, Margem).

**Sessão nova? Leia primeiro `docs/estado-atual.md`**: onde paramos, o que
está em produção e qual é o próximo passo.

## Onde está a definição do produto

- Especificação do produto (fonte da verdade das funcionalidades e fases):
  https://claude.ai/artifact/FgtQReUbLAuGwQRmbRWwfB
- Protótipo das telas (25 telas, interativo): https://claude.ai/artifact/U8VUPESDFH6eoJoriGfxPF
- Mapeamentos funcionais de concorrentes e análise de lacunas: documentos
  privados do dono do produto. Não copie nomes de concorrentes, textos ou dados
  de demonstração deles para o repositório.
- Roadmap e decisões: `docs/roadmap.md` e `docs/decisoes/`.
- Infraestrutura: Supabase (banco, login e arquivos), Vercel (hospedagem),
  GitHub Actions (CI e backup diário). Ver `docs/decisoes/0003-supabase.md`.

## Estrutura

```
packages/core   regras de negócio puras, sem dependências (fonte da verdade dos cálculos)
packages/db     migrações SQL numeradas e testes do banco
apps/web        aplicação Next.js 16 (App Router), interface e servidor
scripts/        db-test.sh
docs/           roadmap e decisões (ADRs)
```

## Como rodar

```bash
pnpm install                # versões travadas no pnpm-lock.yaml (commitado)
pnpm typecheck              # core e apps/web
pnpm test                   # testes do core (node --test, sem dependências)
pnpm build                  # build de produção do apps/web
pnpm dev                    # apps/web em http://localhost:3000
PGHOST=... PGUSER=postgres PGPASSWORD=... pnpm test:db   # precisa de Postgres 17 (mesma versão do Supabase)
pnpm --filter @gestorcell/web e2e   # Playwright; precisa do Supabase local (supabase start, Docker) e das variáveis do job e2e do CI
```

Os testes de ponta a ponta rodam no job `e2e` do CI (ver `.github/workflows/ci.yml`):
o Supabase local sobe pelo CLI com `supabase/config.toml`, recebe as nossas
migrações e o usuário `gestorcell_web`, e o Playwright roda cada fluxo em
celular, tablet e computador. Tela nova entra no fluxo de `apps/web/e2e/`.

Use pnpm, não npm: o `apps/web` depende do core por `workspace:*`, que o npm
não entende. Dependência nova vai com o `pnpm-lock.yaml` atualizado no mesmo PR.

## Regras que não se quebram

1. **Dinheiro em centavos inteiros** (`bigint` no banco, `number` inteiro no TS).
   Taxas e margens em pontos-base (3,15% = 315). Nada de `float` para dinheiro.
2. **Cálculo mora no `packages/core`** e tem teste. A interface e as rotas só chamam.
3. **Multiempresa por RLS**: toda tabela de cliente tem `empresa_id`, RLS
   habilitada e FORÇADA. A aplicação abre transação e faz
   `select set_config('app.empresa_id', $1, true)` (o `true` é obrigatório:
   local à transação, seguro com pool). Usuário da aplicação é membro de
   `gestorcell_app`, nunca dono das tabelas nem superusuário.
   No `apps/web`, isso mora só em `lib/db` (`comEmpresa`); o teste
   `regra-acesso.test.ts` quebra se outro arquivo importar o driver ou usar
   `set_config`.
4. **FK entre tabelas de cliente é composta** `(empresa_id, id)`.
5. **IMEI**: 15 dígitos com Luhn. Único por empresa só entre aparelhos em
   estoque (o mesmo aparelho volta em troca). Aparelho sem IMEI usa serial.
   Sem os dois, só como "IMEI pendente" (migração): fica no estoque, mas o
   banco não deixa vender até informar (`item_identificado_para_vender`).
6. **Status do aparelho**: a tabela de transições existe no core e no banco;
   o teste `estoque.test.ts` garante que são iguais. Mudou uma, mude a outra.
7. **Auditoria e histórico são somente inclusão.**
8. **Operação composta = uma transação** (ex.: `registrar_entrada`). O banco
   reconfere totais calculados pela aplicação.
9. **Migração aplicada não se edita**: crie a próxima (`00NN_...sql`). Na
   produção, aplique a migração **depois do CI verde e antes do merge**: o
   merge publica o código na Vercel na hora. Por isso toda migração só
   acrescenta (não quebra o código que está no ar). Toda
   migração termina registrando a versão em `controle.migracao` quando a tabela
   existe (ver 0004), e toda função nova tem `search_path` fixo (teste 12).
10. **A API automática do Supabase não acessa nada**: todo dado passa pelo
    servidor. Tabela ou função nova não pode ser liberada para `anon` ou
    `authenticated` (o teste 11 do banco quebra se for).
11. **Login só confere quem é; o servidor confere o que pode.** Toda página
    logada chama `exigirSessao()` e toda ação que grava chama
    `exigirPermissao(chave)` (`lib/auth/sessao.ts`). O `proxy.ts` é só a
    primeira barreira. Empresa e usuário da transação vêm de `contexto(sessao)`,
    nunca de campo de formulário.
12. **Fotos e anexos fora do banco**, no Supabase Storage, em bucket privado
    com caminho começando pelo `empresa_id`.
13. Mensagens de erro em português, dizendo o que fazer. Código de erro
    estável em MAIÚSCULAS no começo da mensagem do banco (`IMEI_DUPLICADO: ...`).

## Versionamento

- `main` protegida; trabalho em `feat/...`, `fix/...`, `chore/...` com PR.
- Commits convencionais em português: `feat(core): ...`, `fix(db): ...`.
- Todo PR precisa do CI verde (tipos, testes, banco e ponta a ponta).
- Versão semântica por etapa entregue (`v0.1.0` = etapa 1a), registrada no
  `CHANGELOG.md`. Tag só depois do CI verde.
