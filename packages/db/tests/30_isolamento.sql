-- Roda como app_teste, depois das regras. Olha o catálogo do banco, não os
-- dados: reprova o CI quando uma tabela nasce sem o isolamento entre lojas.
\set ON_ERROR_STOP on
\set QUIET on
\echo '62. toda tabela nasce isolada por loja: empresa_id, RLS ligada e forçada, política pela empresa'
DO $$
DECLARE
  -- Listas iguais para todas as lojas, sem dado de loja: a aplicação só lê.
  compartilhadas constant text[] := ARRAY['marca', 'transicao_status', 'os_transicao'];
  -- Com RLS, mas sem empresa_id obrigatório, cada uma por um motivo.
  sem_empresa_id constant text[] := ARRAY[
    'empresa',                   -- é a própria loja: isolada pelo id
    'modelo',                    -- catálogo comum (empresa_id nulo) e modelos da loja
    'administrador_plataforma',  -- a aplicação não acessa
    'erro_cliente'];             -- a aplicação só inclui
  v text;
BEGIN
  SELECT string_agg(c.relname, ', ' ORDER BY c.relname) INTO v
    FROM pg_class c
   WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p')
     AND c.relname <> ALL (compartilhadas || sem_empresa_id)
     AND NOT EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'empresa_id'
                      AND NOT a.attisdropped AND a.attnotnull AND a.atttypid = 'uuid'::regtype);
  IF v IS NOT NULL THEN
    RAISE EXCEPTION 'tabela sem "empresa_id uuid NOT NULL": %. Dado de loja precisa dele (CLAUDE.md, regra 3).', v;
  END IF;

  SELECT string_agg(c.relname, ', ' ORDER BY c.relname) INTO v
    FROM pg_class c
   WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p')
     AND c.relname <> ALL (compartilhadas)
     AND NOT (c.relrowsecurity AND c.relforcerowsecurity
              AND EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = c.oid));
  IF v IS NOT NULL THEN
    RAISE EXCEPTION 'tabela sem RLS ligada, forçada e com política: %. Use ENABLE e FORCE ROW LEVEL SECURITY e crie a política.', v;
  END IF;

  -- Política que vale para a aplicação só pode ser a da empresa da sessão.
  -- Exceção nova entra aqui, com o motivo, e é revisada no PR.
  SELECT string_agg(p.tablename || '.' || p.policyname, ', ' ORDER BY 1) INTO v
    FROM pg_policies p
   WHERE p.schemaname = 'public' AND p.roles && ARRAY['public', 'gestorcell_app']::name[]
     AND NOT (
       coalesce(p.qual, p.with_check) IN ('(empresa_id = empresa_atual())',
                                          '((empresa_id = empresa_atual()) AND (usuario_id = usuario_atual()))')
       AND coalesce(p.with_check, p.qual) IN ('(empresa_id = empresa_atual())',
                                              '((empresa_id = empresa_atual()) AND (usuario_id = usuario_atual()))'))
     AND (p.tablename, p.policyname, p.cmd) NOT IN (
       ('empresa', 'empresa_da_sessao', 'ALL'),                       -- pelo id da própria loja
       ('modelo', 'modelo_visivel', 'SELECT'),                        -- catálogo comum ou da loja
       ('erro_cliente', 'erro_cliente_incluir', 'INSERT'),            -- só inclui, ninguém lê pela aplicação
       ('venda', 'venda_por_recibo', 'SELECT'),                       -- link do cliente: só o token
       ('os', 'os_por_token', 'SELECT'),                              -- link do cliente: só o token
       ('orcamento_venda', 'orcamento_venda_por_token', 'SELECT'));   -- link do cliente: só o token
  IF v IS NOT NULL THEN
    RAISE EXCEPTION 'política que não filtra pela empresa da sessão: %. Use empresa_id = empresa_atual().', v;
  END IF;

  SELECT string_agg(c.relname, ', ' ORDER BY c.relname) INTO v
    FROM pg_class c
   WHERE c.relnamespace = 'public'::regnamespace AND c.relname = ANY (compartilhadas)
     AND (has_table_privilege('gestorcell_app', c.oid, 'INSERT, UPDATE, DELETE, TRUNCATE')
          OR has_any_column_privilege('gestorcell_app', c.oid, 'INSERT, UPDATE')
          OR EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'empresa_id' AND NOT a.attisdropped));
  IF v IS NOT NULL THEN
    RAISE EXCEPTION 'lista compartilhada com escrita da aplicação ou com empresa_id: %. Ela passa a ter dado de loja: ponha RLS.', v;
  END IF;

  -- Visão lê com os direitos do dono e passa por cima da RLS.
  SELECT string_agg(c.relname, ', ' ORDER BY c.relname) INTO v
    FROM pg_class c
   WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('v', 'm', 'f')
     AND NOT (c.relkind = 'v' AND coalesce(c.reloptions, '{}') && ARRAY['security_invoker=true', 'security_invoker=on']);
  IF v IS NOT NULL THEN
    RAISE EXCEPTION 'visão que ignora o isolamento: %. Crie com security_invoker = true.', v;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles r WHERE r.rolname IN ('gestorcell_app', current_user) AND (r.rolsuper OR r.rolbypassrls))
     OR EXISTS (SELECT 1 FROM pg_class c WHERE pg_get_userbyid(c.relowner) IN ('gestorcell_app', current_user)) THEN
    RAISE EXCEPTION 'o usuário da aplicação não pode ser superusuário, ignorar a RLS nem ser dono de tabela';
  END IF;
END $$;
\echo 'ok: isolamento entre lojas'
