# 0001 · Stack e custos iniciais

Data: 2026-11-21 · Situação: aceita, com banco e custos substituídos pela [0003](0003-supabase.md)

## Contexto

O sistema precisa escalar de poucas para milhares de lojas sem reescrita e
custar perto de zero no começo.

## Decisão

- **TypeScript de ponta a ponta**, monorepo (`packages/*`, `apps/*`).
- **Regras de negócio em `packages/core`, sem dependências.** Isso deixa o
  núcleo testável em qualquer lugar e permite separar uma API própria no futuro
  sem reescrever cálculo nenhum.
- **PostgreSQL puro com migrações SQL**, sem recursos presos a um fornecedor.
  Multiempresa por RLS (ver 0002). Funciona igual em Neon, Supabase, RDS ou
  servidor próprio.
- **Uma aplicação Next.js** (etapa 1b) para interface e servidor no começo:
  um único deploy, menos custo e operação.

## Custos (conferidos em novembro de 2026)

- **Banco — Neon Free**: 0 dólares por mês, sem cartão, 1 GB de armazenamento
  e 100 CU-horas de computação por projeto por mês, com pausa automática quando
  ocioso. Ao passar do limite, o plano pago cobra por uso (computação por
  CU-hora e armazenamento por GB-mês), sem mínimo mensal, e a troca de plano
  não exige migrar dados.
- **Hospedagem — Vercel**: o plano Hobby é gratuito, mas só para uso pessoal e
  não comercial. Serve para desenvolvimento e demonstração; ao atender lojas
  pagantes, é preciso o Pro, que inclui 20 dólares de crédito de uso por mês.
  Alternativas de custo semelhante continuam possíveis porque nada aqui depende
  da Vercel.
- **CI — GitHub Actions** no plano gratuito do GitHub.

Resumo: custo zero no desenvolvimento e no beta sem cobrança; a partir do
lançamento comercial, cerca de 20 dólares por mês de hospedagem mais o uso do
banco acima do gratuito. Revisar estes valores antes do lançamento.

## Consequências

- O núcleo não pode importar nada de framework nem de banco.
- Migrações são SQL escrito à mão e testado (`scripts/db-test.sh`).
