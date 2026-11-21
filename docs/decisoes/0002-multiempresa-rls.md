# 0002 · Isolamento entre empresas com Row Level Security

Data: 2026-11-21 · Situação: aceita

## Decisão

- Banco único, tabelas compartilhadas, coluna `empresa_id` em toda tabela de
  cliente, RLS **habilitada e forçada** (`FORCE ROW LEVEL SECURITY`).
- A empresa da sessão vem de `set_config('app.empresa_id', <uuid>, true)`,
  sempre com `true` (vale só para a transação). Com pool de conexões, um valor
  de sessão vazaria para a próxima requisição que pegasse a mesma conexão.
- A aplicação conecta com um usuário membro de `gestorcell_app`: não é dono das
  tabelas nem superusuário, que ignorariam a RLS.
- Chaves estrangeiras entre tabelas de cliente são compostas
  `(empresa_id, id)`, porque a checagem de FK não passa pela RLS.
- Catálogo (`marca`, `modelo`) é global e somente leitura para a aplicação.
- O cadastro da empresa (`criar_empresa`) é `SECURITY DEFINER` e define a
  empresa nova na própria transação, porque nem o dono das tabelas escapa da
  RLS forçada.

## Como é testado

`packages/db/tests/10_regras.sql` roda como um papel da aplicação, não dono e
não superusuário, e confere:

- sem empresa na sessão, zero linhas
- uma empresa não lê a outra
- inclusão em nome de outra empresa é recusada
- referência à loja de outra empresa é recusada
- o valor não vaza para a transação seguinte
