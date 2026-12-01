-- 0041 · "Começar a usar": passo que não serve para a loja ("Trabalho
-- sozinho", "Não uso maquininha") pode ser dispensado. Vale para a loja toda.
-- Só acrescenta uma coluna; quem já existe fica com a lista vazia.
ALTER TABLE empresa
  ADD COLUMN passos_dispensados text[] NOT NULL DEFAULT '{}'
    CHECK (passos_dispensados <@ ARRAY['dados_loja', 'aparelhos', 'maquininha', 'clientes', 'equipe']::text[]
           AND cardinality(passos_dispensados) <= 5);
GRANT UPDATE (passos_dispensados) ON empresa TO gestorcell_app;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0041_passos_dispensados') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
