-- Roda como dono do banco de teste, depois das migrações.
-- Cria duas empresas pelo mesmo caminho do cadastro e um ajudante de asserção.

CREATE FUNCTION teste_esperar_erro(p_sql text, p_trecho text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN OTHERS THEN
    IF position(p_trecho IN SQLERRM) = 0 THEN
      RAISE EXCEPTION 'erro diferente do esperado. esperado: "%" · recebido: "%" · sql: %', p_trecho, SQLERRM, p_sql;
    END IF;
    RETURN;
  END;
  RAISE EXCEPTION 'deveria ter falhado com "%": %', p_trecho, p_sql;
END
$$;
GRANT EXECUTE ON FUNCTION teste_esperar_erro(text, text) TO PUBLIC;

-- Quem aprova lojas novas (0055). A tabela não tem acesso da aplicação:
-- a linha entra pelo dono, como na produção.
INSERT INTO administrador_plataforma (email) VALUES ('plataforma@exemplo.com.br');
