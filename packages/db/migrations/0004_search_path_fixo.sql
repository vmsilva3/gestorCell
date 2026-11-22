-- 0004 · search_path fixo em todas as funções do schema public.
-- Sem isso, uma função pode resolver nomes de tabela pelo search_path de quem
-- chama, e alguém com permissão de criar objetos em outro schema poderia
-- "sombrear" uma tabela nossa. Apontado pelo verificador de segurança do
-- Supabase (lint 0011_function_search_path_mutable).
DO $$
DECLARE f regprocedure;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public'
       AND p.prokind = 'f'
       AND NOT EXISTS (SELECT 1 FROM unnest(coalesce(p.proconfig, '{}')) c WHERE c LIKE 'search_path=%')
  LOOP
    EXECUTE format('ALTER FUNCTION %s SET search_path = pg_catalog, public, pg_temp', f);
  END LOOP;
END
$$;

-- Registro da migração no banco de produção (a tabela controle.migracao foi
-- criada no pacote de instalação inicial; em bancos de teste ela não existe).
DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0004_search_path_fixo') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
