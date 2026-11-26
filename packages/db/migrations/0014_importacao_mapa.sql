-- 0014 · Importação por planilha: a loja indica uma vez qual coluna é o quê
-- (e qual modelo do catálogo é cada texto da planilha do fornecedor), e o
-- sistema guarda para as próximas. Um mapa por tipo de importação.

CREATE TABLE importacao_mapa (
  empresa_id     uuid NOT NULL REFERENCES empresa (id),
  tipo           text NOT NULL CHECK (tipo IN ('entrada_aparelhos', 'produtos')),
  -- campo do sistema → cabeçalho da planilha (normalizado)
  colunas        jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(colunas) = 'object' AND length(colunas::text) <= 4000),
  -- texto da planilha (normalizado) → id do modelo do catálogo
  modelos        jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(modelos) = 'object' AND length(modelos::text) <= 300000),
  atualizado_em  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (empresa_id, tipo)
);

ALTER TABLE importacao_mapa ENABLE ROW LEVEL SECURITY;
ALTER TABLE importacao_mapa FORCE ROW LEVEL SECURITY;
CREATE POLICY importacao_mapa_da_empresa ON importacao_mapa
  USING (empresa_id = empresa_atual()) WITH CHECK (empresa_id = empresa_atual());

GRANT SELECT ON importacao_mapa TO gestorcell_app;
GRANT INSERT (empresa_id, tipo, colunas, modelos) ON importacao_mapa TO gestorcell_app;
GRANT UPDATE (colunas, modelos, atualizado_em) ON importacao_mapa TO gestorcell_app;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0014_importacao_mapa') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
