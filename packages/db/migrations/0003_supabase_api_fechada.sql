-- 0003 · Fecha a API automática do Supabase (PostgREST) para as nossas tabelas.
--
-- No Supabase, os papéis anon e authenticated recebem por padrão acesso a tudo
-- o que é criado no schema public, e a API REST expõe essas tabelas e funções
-- direto para o navegador. No GestorCell todo acesso passa pelo nosso
-- servidor (regras, permissões e empresa da sessão), então esses papéis não
-- devem alcançar nada aqui. Em Postgres comum (CI, outro provedor) os papéis
-- não existem e esta migração não faz nada.

DO $$
DECLARE
  papel text;
BEGIN
  FOREACH papel IN ARRAY ARRAY['anon', 'authenticated']
  LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = papel) THEN
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM %I', papel);
      EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM %I', papel);
      EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM %I', papel);
      -- e para tudo o que as próximas migrações criarem
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM %I', papel);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM %I', papel);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM %I', papel);
    END IF;
  END LOOP;
END
$$;

-- Funções nascem executáveis por PUBLIC no Postgres. As que só fazem sentido
-- para a aplicação ficam restritas ao papel dela.
REVOKE ALL ON FUNCTION proximo_numero(text), definir_numeracao(text, bigint), registrar_entrada(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION proximo_numero(text), definir_numeracao(text, bigint), registrar_entrada(jsonb) TO gestorcell_app;
