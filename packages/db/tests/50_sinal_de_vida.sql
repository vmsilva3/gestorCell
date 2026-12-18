-- Sinal de vida diário (0067). Roda como o dono do banco; tudo é desfeito no fim.
\set ON_ERROR_STOP on
\set QUIET on
\echo '72. sinal de vida: uma linha só, fora da API e da aplicação; job diário agendado onde o pg_cron existe'
BEGIN;
DO $$
DECLARE
  r text;
  v_antes timestamptz;
BEGIN
  IF (SELECT count(*) FROM controle.sinal_de_vida) <> 1 THEN
    RAISE EXCEPTION '72: o sinal de vida tem uma linha só';
  END IF;
  PERFORM teste_esperar_erro('INSERT INTO controle.sinal_de_vida (unica) VALUES (false)', 'violates check constraint');
  PERFORM teste_esperar_erro('INSERT INTO controle.sinal_de_vida DEFAULT VALUES', 'duplicate key');

  -- ninguém além do dono alcança a tabela
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'gestorcell_app', 'public'] LOOP
    IF has_table_privilege(r, 'controle.sinal_de_vida', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') THEN
      RAISE EXCEPTION '72: % não pode ter acesso ao sinal de vida', r;
    END IF;
    IF has_schema_privilege(r, 'controle', 'USAGE, CREATE') THEN
      RAISE EXCEPTION '72: % não pode usar o schema controle', r;
    END IF;
  END LOOP;

  -- o comando do job grava de verdade
  UPDATE controle.sinal_de_vida SET em = now() - interval '1 day';
  v_antes := (SELECT em FROM controle.sinal_de_vida);
  UPDATE controle.sinal_de_vida SET em = now();
  IF (SELECT em FROM controle.sinal_de_vida) <= v_antes THEN
    RAISE EXCEPTION '72: o sinal de vida não gravou';
  END IF;

  -- onde o pg_cron pode ser ligado, o job tem de existir; no Postgres puro do CI
  -- a extensão não existe e a migração pula o agendamento
  IF to_regclass('cron.job') IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'givtec_sinal_de_vida' AND schedule = '23 9 * * *'
                   AND command = 'UPDATE controle.sinal_de_vida SET em = now()' AND active) THEN
      RAISE EXCEPTION '72: pg_cron ligado, mas sem o job givtec_sinal_de_vida';
    END IF;
  ELSIF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron')
        AND 'pg_cron' = ANY (string_to_array(replace(current_setting('shared_preload_libraries'), ' ', ''), ',')) THEN
    RAISE EXCEPTION '72: o pg_cron podia ser ligado e a migração não agendou o job';
  ELSE
    RAISE NOTICE '72: pg_cron indisponível neste banco; agendamento conferido no job e2e (Supabase local)';
  END IF;
END $$;
ROLLBACK;
\echo 'ok: sinal de vida'
