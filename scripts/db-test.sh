#!/usr/bin/env bash
# Cria um banco descartável, aplica as migrações como um dono que não é
# superusuário, mas ignora a RLS (como o postgres do Supabase), e roda os
# testes como o papel da aplicação. Usa as variáveis padrão do psql: PGHOST, PGPORT, PGUSER, PGPASSWORD
# (de um superusuário só para criar o banco e os papéis de teste).
set -euo pipefail

cd "$(dirname "$0")/.."
DB="gestorcell_teste_$$"
DONO="gestorcell_dono_teste"
APP="app_teste"
ANON="anon_teste"
SENHA="teste"
PSQL=(psql -X -v ON_ERROR_STOP=1 -q)

limpar() {
  "${PSQL[@]}" -d postgres -c "DROP DATABASE IF EXISTS $DB" >/dev/null 2>&1 || true
}
trap limpar EXIT

"${PSQL[@]}" -d postgres <<SQL
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '$DONO') THEN
    CREATE ROLE $DONO LOGIN CREATEROLE PASSWORD '$SENHA';
  END IF;
  -- Como o postgres do Supabase, o dono ignora a RLS: função SECURITY DEFINER
  -- que não filtrar a empresa vaza aqui também, e o teste pega.
  ALTER ROLE $DONO BYPASSRLS;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '$APP') THEN
    CREATE ROLE $APP LOGIN PASSWORD '$SENHA';
  END IF;
  -- Papéis da API pública do Supabase, para testar que ficam sem acesso.
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '$ANON') THEN
    CREATE ROLE $ANON LOGIN PASSWORD '$SENHA' IN ROLE anon;
  END IF;
END
\$\$;
CREATE DATABASE $DB OWNER $DONO;
SQL
"${PSQL[@]}" -d "$DB" -c "ALTER SCHEMA public OWNER TO $DONO"
# Como no Supabase: tudo o que o dono criar no public nasce liberado para a API.
PGUSER="$DONO" PGPASSWORD="$SENHA" "${PSQL[@]}" -d "$DB" <<SQL
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon, authenticated;
GRANT USAGE ON SCHEMA public TO anon, authenticated;
SQL

for f in packages/db/migrations/*.sql; do
  echo "migração: $(basename "$f")"
  PGUSER="$DONO" PGPASSWORD="$SENHA" "${PSQL[@]}" --single-transaction -d "$DB" -f "$f"
done

PGUSER="$DONO" PGPASSWORD="$SENHA" "${PSQL[@]}" -d "$DB" -f packages/db/tests/00_preparar.sql
PGUSER="$DONO" PGPASSWORD="$SENHA" "${PSQL[@]}" -d "$DB" -c "GRANT gestorcell_app TO $APP"
PGUSER="$APP" PGPASSWORD="$SENHA" "${PSQL[@]}" -d "$DB" -f packages/db/tests/10_regras.sql
PGUSER="$APP" PGPASSWORD="$SENHA" "${PSQL[@]}" -d "$DB" -f packages/db/tests/30_isolamento.sql
PGUSER="$ANON" PGPASSWORD="$SENHA" "${PSQL[@]}" -d "$DB" -f packages/db/tests/20_api_supabase.sql
PGUSER="$DONO" PGPASSWORD="$SENHA" "${PSQL[@]}" -d "$DB" -f packages/db/tests/40_erro_cliente.sql
PGUSER="$DONO" PGPASSWORD="$SENHA" "${PSQL[@]}" -d "$DB" -f packages/db/tests/50_sinal_de_vida.sql

# Testes de integração da camada de acesso do apps/web (lib/db), como o papel
# da aplicação. Precisam das dependências instaladas (pnpm install). No CI,
# EXIGIR_TESTES_WEB=1 faz a falta delas quebrar o teste em vez de pular.
if [ -d apps/web/node_modules/postgres ]; then
  echo "testes de integração do apps/web (lib/**/*.banco.ts)"
  PGUSER="$APP" PGPASSWORD="$SENHA" PGDATABASE="$DB" \
    node --experimental-strip-types --no-warnings --test $(find apps/web/lib -name '*.banco.ts' | sort)
elif [ "${EXIGIR_TESTES_WEB:-0}" = "1" ]; then
  echo "faltam as dependências do apps/web: rode pnpm install antes" >&2
  exit 1
else
  echo "pulando testes de integração do apps/web (rode pnpm install para incluí-los)"
fi
