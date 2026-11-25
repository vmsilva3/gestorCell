-- 0007 · A política usuario_por_auth_id (0006) chamava current_setting() por
-- linha. Com (select ...) o Postgres calcula o valor uma vez por consulta
-- (lint 0003 auth_rls_initplan do verificador de desempenho do Supabase).
-- Mesma regra: só o dono, só o auth_id definido dentro de sessao_por_auth.

ALTER POLICY usuario_por_auth_id ON usuario
  USING (auth_id = (SELECT nullif(current_setting('app.auth_id', true), '')));

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0007_politica_auth_id_initplan') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
