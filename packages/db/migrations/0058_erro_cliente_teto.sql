-- 0058 · Teto do registro de erros do navegador (erro_cliente, ver 0012):
-- no máximo 60 por hora e 2.000 guardados, apagando os de mais de 30 dias.
-- O que passa do teto é descartado sem erro, para a tela de quem usa não mudar.
--
-- SECURITY DEFINER: a aplicação continua só incluindo; quem conta e apaga é o
-- dono do banco.

CREATE FUNCTION erro_cliente_limitar() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  -- um por vez, para a contagem valer; quem chega no mesmo instante é descartado
  IF NOT pg_try_advisory_xact_lock(hashtextextended('erro_cliente', 0)) THEN
    RETURN NULL;
  END IF;
  DELETE FROM erro_cliente WHERE criado_em < now() - interval '30 days';
  IF (SELECT count(*) FROM erro_cliente WHERE criado_em > now() - interval '1 hour') >= 60 THEN
    RETURN NULL;
  END IF;
  DELETE FROM erro_cliente
   WHERE id IN (SELECT id FROM erro_cliente ORDER BY criado_em DESC, id DESC OFFSET 1999);
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION erro_cliente_limitar() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER erro_cliente_limitar BEFORE INSERT ON erro_cliente
  FOR EACH ROW EXECUTE FUNCTION erro_cliente_limitar();

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0058_erro_cliente_teto') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
