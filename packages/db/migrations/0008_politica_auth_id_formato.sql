-- 0008 · Mesmo efeito da 0007, no formato que o verificador de desempenho do
-- Supabase reconhece: o SELECT envolve o current_setting() diretamente. A 0007
-- já era calculada uma vez por consulta, mas o lint procura o texto
-- "(select current_setting(" e continuava avisando.

ALTER POLICY usuario_por_auth_id ON usuario
  USING (auth_id = nullif((SELECT current_setting('app.auth_id', true)), ''));

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0008_politica_auth_id_formato') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
