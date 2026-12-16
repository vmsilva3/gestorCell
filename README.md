# Givtec

Sistema de gestão para lojas de celular (antes chamado GestorCell): estoque por IMEI, venda com troca,
assistência técnica, financeiro e cotação de fornecedores.

| | |
|---|---|
| Estado | Etapa 1b entregue (`v0.2.0`): aplicação web no ar em https://gestorcell.vercel.app |
| Stack | TypeScript, Next.js 16 na Vercel, Supabase (PostgreSQL com RLS, login, arquivos) |
| Roadmap | [docs/roadmap.md](docs/roadmap.md) |
| Decisões | [docs/decisoes](docs/decisoes) |

## Rodando os testes

```bash
pnpm install
pnpm typecheck
pnpm test
pnpm build
# banco: precisa de um Postgres 17 e de um superusuário só para criar o banco de teste
PGHOST=localhost PGUSER=postgres PGPASSWORD=postgres pnpm test:db
```

Veja as regras do projeto em [CLAUDE.md](CLAUDE.md).
