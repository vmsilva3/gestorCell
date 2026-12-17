-- Logo da loja nos links do cliente (recibo, acompanhamento da OS e orçamento).
--
-- Os links abrem sem login, só com o token. Esta função devolve apenas o
-- caminho da logo da empresa dona daquele token (ou NULL), no mesmo padrão de
-- recibo_publico, os_publica e orcamento_publico: liga o token e a empresa só
-- dentro da própria chamada e desliga antes de sair. O arquivo continua no
-- bucket privado; o servidor gera um link assinado de curta duração.
-- Só acrescenta: nenhuma função ou dado existente muda.

CREATE FUNCTION logo_do_link(p_tipo text, p_token text) RETURNS text
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa uuid;
  v_logo    text;
BEGIN
  IF p_token IS NULL OR p_token !~ '^[A-Za-z0-9_-]{32,64}$' THEN
    RETURN NULL;
  END IF;
  IF p_tipo = 'recibo' THEN
    PERFORM set_config('app.recibo_token', p_token, true);
    SELECT empresa_id INTO v_empresa FROM venda WHERE recibo_token = p_token;
    PERFORM set_config('app.recibo_token', '', true);
  ELSIF p_tipo = 'os' THEN
    PERFORM set_config('app.os_token', p_token, true);
    SELECT empresa_id INTO v_empresa FROM os WHERE acompanhar_token = p_token;
    PERFORM set_config('app.os_token', '', true);
  ELSIF p_tipo = 'orcamento' THEN
    PERFORM set_config('app.orcamento_token', p_token, true);
    SELECT empresa_id INTO v_empresa FROM orcamento_venda WHERE token = p_token;
    PERFORM set_config('app.orcamento_token', '', true);
  END IF;
  IF v_empresa IS NULL THEN
    RETURN NULL;
  END IF;
  PERFORM set_config('app.empresa_id', v_empresa::text, true);
  SELECT logo_caminho INTO v_logo FROM empresa WHERE id = v_empresa;
  PERFORM set_config('app.empresa_id', '', true);
  RETURN v_logo;
END
$$;
REVOKE ALL ON FUNCTION logo_do_link(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION logo_do_link(text, text) TO gestorcell_app;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0064_logo_do_link') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
