-- 0055 · Liberação de lojas novas (B7).
-- Decisão do dono do produto (06/12/2026): a loja criada pelo "Criar conta"
-- espera a aprovação dele antes de usar o sistema.
--
-- * empresa.situacao: 'aguardando' (padrão das lojas novas), 'liberada' ou
--   'recusada'. As lojas que já existem ficam 'liberada': a coluna entra com
--   esse padrão (preenche as linhas atuais sem UPDATE) e só depois o padrão
--   muda para 'aguardando'.
-- * A aplicação não muda a situação: o UPDATE da tabela inteira (0001) vira
--   UPDATE coluna por coluna, com todas as colunas de hoje menos as da
--   situação. Só as funções da plataforma (abaixo) aprovam ou recusam.
-- * administrador_plataforma: e-mails de quem aprova (o dono do produto).
--   Sem acesso da aplicação; as linhas entram à mão, direto no banco.
-- * sessao_por_auth passa a devolver a situação, para o servidor mandar a
--   loja que ainda não foi liberada para a tela de espera.
--
-- Só acrescenta: o código no ar ignora a coluna nova.

ALTER TABLE empresa
  ADD COLUMN situacao text NOT NULL DEFAULT 'liberada' CHECK (situacao IN ('aguardando', 'liberada', 'recusada')),
  ADD COLUMN situacao_em timestamptz,
  ADD COLUMN situacao_por text CHECK (char_length(situacao_por) <= 254);
ALTER TABLE empresa ALTER COLUMN situacao SET DEFAULT 'aguardando';
CREATE INDEX empresa_aguardando ON empresa (criado_em) WHERE situacao <> 'liberada';

-- a aplicação continua mudando tudo o que já mudava, menos a situação
REVOKE UPDATE ON empresa FROM gestorcell_app;
DO $$
DECLARE v_colunas text;
BEGIN
  SELECT string_agg(quote_ident(column_name), ', ' ORDER BY ordinal_position) INTO v_colunas
    FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'empresa'
     AND column_name NOT IN ('id', 'criado_em', 'situacao', 'situacao_em', 'situacao_por');
  EXECUTE format('GRANT UPDATE (%s) ON empresa TO gestorcell_app', v_colunas);
END
$$;

CREATE TABLE administrador_plataforma (
  email      text PRIMARY KEY CHECK (email = lower(btrim(email)) AND email LIKE '%_@_%'),
  criado_em  timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE administrador_plataforma ENABLE ROW LEVEL SECURITY;
ALTER TABLE administrador_plataforma FORCE ROW LEVEL SECURITY;
-- só o dono das tabelas lê (nas funções abaixo) e inclui (à mão, direto no
-- banco); a aplicação não tem permissão nenhuma
CREATE POLICY administrador_plataforma_dono ON administrador_plataforma TO CURRENT_USER USING (true) WITH CHECK (true);

-- Leitura e decisão entre empresas, só dentro das funções da plataforma
-- (app.plataforma = 'sim', definido e limpo lá dentro). As políticas valem
-- só para o dono das tabelas: a aplicação não ganha nada novo.
CREATE POLICY empresa_plataforma_ler ON empresa FOR SELECT TO CURRENT_USER
  USING (current_setting('app.plataforma', true) = 'sim');
CREATE POLICY empresa_plataforma_decidir ON empresa FOR UPDATE TO CURRENT_USER
  USING (current_setting('app.plataforma', true) = 'sim')
  WITH CHECK (current_setting('app.plataforma', true) = 'sim');
CREATE POLICY usuario_plataforma_ler ON usuario FOR SELECT TO CURRENT_USER
  USING (current_setting('app.plataforma', true) = 'sim');
CREATE POLICY loja_plataforma_ler ON loja FOR SELECT TO CURRENT_USER
  USING (current_setting('app.plataforma', true) = 'sim');

CREATE FUNCTION eh_administrador_plataforma(p_email text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT p_email IS NOT NULL AND EXISTS (SELECT 1 FROM administrador_plataforma WHERE email = lower(btrim(p_email)));
$$;

-- Lojas esperando aprovação e as recusadas (para rever), da mais antiga para a mais nova.
CREATE FUNCTION lojas_para_liberar(p_email text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_r jsonb;
BEGIN
  IF NOT eh_administrador_plataforma(p_email) THEN
    RAISE EXCEPTION 'SEM_PERMISSAO: Só quem administra o GestorCell aprova lojas.';
  END IF;
  PERFORM set_config('app.plataforma', 'sim', true);
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'empresa_id', e.id,
           'empresa', e.nome,
           'loja', (SELECT l.nome FROM loja l WHERE l.empresa_id = e.id ORDER BY l.criado_em LIMIT 1),
           'dono', u.nome,
           'email', u.email,
           'whatsapp', e.whatsapp_dono,
           'criado_em', e.criado_em,
           'situacao', e.situacao,
           'situacao_em', e.situacao_em) ORDER BY e.situacao, e.criado_em), '[]'::jsonb)
    INTO v_r
    FROM empresa e
    LEFT JOIN LATERAL (SELECT nome, email FROM usuario WHERE empresa_id = e.id ORDER BY criado_em LIMIT 1) u ON true
   WHERE e.situacao <> 'liberada';
  PERFORM set_config('app.plataforma', '', true);
  RETURN v_r;
END
$$;

-- Aprova ou recusa uma loja. Recusada pode ser aprovada depois.
CREATE FUNCTION decidir_liberacao(p_email text, p_empresa uuid, p_decisao text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_atual text;
BEGIN
  IF NOT eh_administrador_plataforma(p_email) THEN
    RAISE EXCEPTION 'SEM_PERMISSAO: Só quem administra o GestorCell aprova lojas.';
  END IF;
  IF p_decisao IS NULL OR p_decisao NOT IN ('liberada', 'recusada') THEN
    RAISE EXCEPTION 'DECISAO_INVALIDA: Escolha aprovar ou recusar.';
  END IF;
  PERFORM set_config('app.plataforma', 'sim', true);
  SELECT situacao INTO v_atual FROM empresa WHERE id = p_empresa FOR UPDATE;
  IF v_atual IS NULL THEN
    PERFORM set_config('app.plataforma', '', true);
    RAISE EXCEPTION 'LOJA_NAO_ENCONTRADA: Esta loja não existe mais. Atualize a lista.';
  END IF;
  IF v_atual = 'liberada' THEN
    PERFORM set_config('app.plataforma', '', true);
    RAISE EXCEPTION 'LOJA_JA_LIBERADA: Esta loja já foi aprovada. Atualize a lista.';
  END IF;
  UPDATE empresa SET situacao = p_decisao, situacao_em = now(), situacao_por = lower(btrim(p_email))
   WHERE id = p_empresa;
  PERFORM set_config('app.plataforma', '', true);
END
$$;

REVOKE ALL ON FUNCTION eh_administrador_plataforma(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION lojas_para_liberar(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION decidir_liberacao(text, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION eh_administrador_plataforma(text) TO gestorcell_app;
GRANT EXECUTE ON FUNCTION lojas_para_liberar(text) TO gestorcell_app;
GRANT EXECUTE ON FUNCTION decidir_liberacao(text, uuid, text) TO gestorcell_app;

-- Sessão com a situação da loja (o resto igual à 0006).
CREATE OR REPLACE FUNCTION sessao_por_auth(p_auth_id text) RETURNS jsonb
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
           'situacao', e.situacao,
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

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0055_liberacao_loja') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
