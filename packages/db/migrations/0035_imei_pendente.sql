-- 0035 · Aparelho com IMEI pendente: para quem migra de planilha ou caderno
-- sem os IMEIs anotados, o aparelho pode entrar no estoque sem IMEI nem
-- número de série. Vender, não: o IMEI (ou a série) tem de ser informado
-- antes, porque recibo, garantia e troca dependem dele. Só relaxa a regra
-- para quem está no estoque; o código no ar continua funcionando.

DO $$
DECLARE c text;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint
            WHERE conrelid = 'item_serializado'::regclass AND contype = 'c'
              AND pg_get_constraintdef(oid) LIKE '%(imei1 IS NOT NULL) OR (serial IS NOT NULL)%' LOOP
    EXECUTE format('ALTER TABLE item_serializado DROP CONSTRAINT %I', c);
  END LOOP;
END
$$;
ALTER TABLE item_serializado ADD CONSTRAINT item_identificado_para_vender
  CHECK (imei1 IS NOT NULL OR serial IS NOT NULL OR status <> 'vendido');

-- Mensagem clara antes da regra acima (que é a última barreira).
CREATE FUNCTION item_exigir_imei_para_vender() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.status = 'vendido' AND NEW.imei1 IS NULL AND NEW.serial IS NULL THEN
    RAISE EXCEPTION 'IMEI_PENDENTE: informe o IMEI do aparelho antes de vender' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION item_exigir_imei_para_vender() FROM PUBLIC;
CREATE TRIGGER item_imei_para_vender BEFORE INSERT OR UPDATE OF status ON item_serializado
  FOR EACH ROW EXECUTE FUNCTION item_exigir_imei_para_vender();

-- Achar rápido os aparelhos com IMEI pendente no estoque.
CREATE INDEX item_imei_pendente ON item_serializado (empresa_id) WHERE imei1 IS NULL AND serial IS NULL;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0035_imei_pendente') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
