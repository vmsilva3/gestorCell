#!/usr/bin/env bash
# Cria um banco descartável, aplica as migrações como um dono comum (não
# superusuário, como no Neon/Supabase) e roda os testes como o papel da
# aplicação. Usa as variáveis padrão do psql: PGHOST, PGPORT, PGUSER, PGPASSWORD
# (de um superusuário só para criar o banco e os papéis de teste).
set -euo pipefail

cd "$(dirname "$0")/.."
DB="gestorcell_teste_$$"
DONO="gestorcell_dono_teste"
APP="app_teste"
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
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '$APP') THEN
    CREATE ROLE $APP LOGIN PASSWORD '$SENHA';
  END IF;
END
\$\$;
CREATE DATABASE $DB OWNER $DONO;
SQL
"${PSQL[@]}" -d "$DB" -c "ALTER SCHEMA public OWNER TO $DONO"

for f in packages/db/migrations/*.sql; do
  echo "migração: $(basename "$f")"
  PGUSER="$DONO" PGPASSWORD="$SENHA" "${PSQL[@]}" --single-transaction -d "$DB" -f "$f"
done

PGUSER="$DONO" PGPASSWORD="$SENHA" "${PSQL[@]}" -d "$DB" -f packages/db/tests/00_preparar.sql
PGUSER="$DONO" PGPASSWORD="$SENHA" "${PSQL[@]}" -d "$DB" -c "GRANT gestorcell_app TO $APP"
PGUSER="$APP" PGPASSWORD="$SENHA" "${PSQL[@]}" -d "$DB" -f packages/db/tests/10_regras.sql
