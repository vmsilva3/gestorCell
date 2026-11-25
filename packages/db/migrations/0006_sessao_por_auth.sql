-- 0006 · Sessão a partir do login (Supabase Auth).
--
-- O servidor confere o login e recebe o id do usuário no Supabase Auth
-- (auth_id). Para descobrir empresa e perfil, precisa ler `usuario`, mas a
-- tabela tem RLS forçada por empresa e a empresa ainda não é conhecida.
-- Esta função faz só essa consulta: recebe o auth_id e devolve empresa,
-- usuário e permissões do perfil, ou NULL se não houver usuário ativo.
--
-- * Roda como dono (SECURITY DEFINER). O dono também está sujeito à RLS
--   forçada, então uma política extra deixa SÓ o dono ler o usuário cujo
--   auth_id está em app.auth_id, definido aqui dentro e limpo em seguida.
--   O papel da aplicação não ganha nada novo.
-- * Não altera o contexto de quem chamou: app.empresa_id volta ao valor
--   anterior antes de retornar.

CREATE POLICY usuario_por_auth_id ON usuario FOR SELECT TO CURRENT_USER
  USING (auth_id = nullif(current_setting('app.auth_id', true), ''));

CREATE FUNCTION sessao_por_auth(p_auth_id text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_antes   text := coalesce(current_setting('app.empresa_id', true), '');
  v_usuario record;
  v_r       jsonb;
BEGIN
  IF p_auth_id IS NULL OR btrim(p_auth_id) = '' THEN
    RETURN NULL;
  END IF;

  PERFORM set_config('app.auth_id', p_auth_id, true);
  SELECT u.id, u.empresa_id, u.perfil_id, u.nome, u.email
    INTO v_usuario
    FROM usuario u
   WHERE u.auth_id = p_auth_id AND u.ativo;
  PERFORM set_config('app.auth_id', '', true);

  IF v_usuario.id IS NULL THEN
    RETURN NULL;
  END IF;

  PERFORM set_config('app.empresa_id', v_usuario.empresa_id::text, true);
  SELECT jsonb_build_object(
           'empresa_id', e.id,
           'empresa_nome', e.nome,
           'usuario_id', v_usuario.id,
           'usuario_nome', v_usuario.nome,
           'email', v_usuario.email,
           'perfil_nome', p.nome,
           'permissoes', to_jsonb(p.permissoes))
    INTO v_r
    FROM empresa e
    JOIN perfil p ON p.empresa_id = e.id AND p.id = v_usuario.perfil_id
   WHERE e.id = v_usuario.empresa_id;
  PERFORM set_config('app.empresa_id', v_antes, true);

  RETURN v_r;
END
$$;

REVOKE ALL ON FUNCTION sessao_por_auth(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION sessao_por_auth(text) TO gestorcell_app;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0006_sessao_por_auth') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
