-- 0045 · Marcadores do aparelho ("Etiquetas da loja" no protótipo): textos
-- livres como "Bateria trocada" ou "Anunciado no Instagram", até 10 por
-- aparelho, de 1 a 30 letras cada. Aparecem na ficha e entram na busca do
-- estoque. Só acrescenta: aparelhos que já existem ficam sem marcador.

CREATE FUNCTION marcadores_validos(p text[]) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = pg_catalog, pg_temp AS $$
  SELECT cardinality(p) <= 10
     AND NOT EXISTS (SELECT 1 FROM unnest(p) m WHERE m IS NULL OR length(btrim(m)) NOT BETWEEN 1 AND 30 OR m <> btrim(m))
     AND cardinality(p) = (SELECT count(DISTINCT lower(m)) FROM unnest(p) m)
$$;
REVOKE ALL ON FUNCTION marcadores_validos(text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION marcadores_validos(text[]) TO gestorcell_app;

ALTER TABLE item_serializado
  ADD COLUMN marcadores text[] NOT NULL DEFAULT '{}' CONSTRAINT item_marcadores_validos CHECK (marcadores_validos(marcadores));

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0045_marcadores_aparelho') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
