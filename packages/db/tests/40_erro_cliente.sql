-- Teto do registro de erros do navegador (0058). Roda como o dono do banco, o
-- único que lê a tabela e escolhe a data; tudo é desfeito no fim.
BEGIN;
DELETE FROM erro_cliente;

DO $$
DECLARE
  v_total bigint;
BEGIN
  INSERT INTO erro_cliente (criado_em, rota, mensagem) VALUES (now() - interval '31 days', '/', 'antigo');
  INSERT INTO erro_cliente (rota, mensagem) SELECT '/', 'novo ' || n FROM generate_series(1, 70) n;
  SELECT count(*) INTO v_total FROM erro_cliente;
  IF v_total <> 60 THEN
    RAISE EXCEPTION '63: o teto por hora é 60, ficaram %', v_total;
  END IF;
  IF EXISTS (SELECT 1 FROM erro_cliente WHERE mensagem = 'antigo') THEN
    RAISE EXCEPTION '63: registro com mais de 30 dias não foi apagado';
  END IF;

  DELETE FROM erro_cliente;
  INSERT INTO erro_cliente (criado_em, rota, mensagem)
    SELECT now() - interval '2 days' + make_interval(secs => n), '/', 'guardado ' || n FROM generate_series(1, 2010) n;
  SELECT count(*) INTO v_total FROM erro_cliente;
  IF v_total <> 2000 THEN
    RAISE EXCEPTION '64: guarda no máximo 2000, ficaram %', v_total;
  END IF;
  IF EXISTS (SELECT 1 FROM erro_cliente WHERE mensagem = 'guardado 10')
     OR NOT EXISTS (SELECT 1 FROM erro_cliente WHERE mensagem = 'guardado 2010') THEN
    RAISE EXCEPTION '64: quem sai é o mais antigo';
  END IF;
END
$$;

ROLLBACK;
