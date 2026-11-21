# GestorCell

Sistema de gestão para lojas de celular: estoque por IMEI, venda com troca,
assistência técnica, financeiro e cotação de fornecedores.

| | |
|---|---|
| Estado | Etapa 1a: núcleo de regras e banco de dados. Ainda sem telas. |
| Stack | TypeScript, Supabase (PostgreSQL com RLS, login, arquivos), Next.js a partir da etapa 1b |
| Roadmap | [docs/roadmap.md](docs/roadmap.md) |
| Decisões | [docs/decisoes](docs/decisoes) |

## Rodando os testes

```bash
npm install
npm run typecheck
npm test
# banco: precisa de um Postgres 16 e de um superusuário só para criar o banco de teste
PGHOST=localhost PGUSER=postgres PGPASSWORD=postgres npm run test:db
```

Veja as regras do projeto em [CLAUDE.md](CLAUDE.md).
