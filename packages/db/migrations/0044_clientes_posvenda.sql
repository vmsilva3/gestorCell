-- 0044 · Clientes como no protótipo.
-- 1. "Indicado por": o cliente que indicou (outro cliente da mesma loja). A
--    ficha conta quantos cada um indicou.
-- 2. Pós-venda feito: quem marcou "Feito" e quando, por venda e marco (7, 15,
--    30 ou 90 dias). Somente inclusão. O cliente fica na lista do marco até
--    alguém marcar ou chegar o próximo marco (regra no core, clientes.ts).
-- 3. Link de avaliação no Google da loja, usado na mensagem dos 15 dias.
-- Só acrescenta: colunas novas aceitam nulo e a tabela nova começa vazia.

ALTER TABLE pessoa
  ADD COLUMN indicado_por uuid,
  -- apagar um cliente de exemplo (apagar_dados_exemplo) só tira a indicação
  ADD CONSTRAINT pessoa_indicado_por_fk FOREIGN KEY (empresa_id, indicado_por) REFERENCES pessoa (empresa_id, id)
    ON DELETE SET NULL (indicado_por),
  ADD CONSTRAINT pessoa_indicado_por_outro CHECK (indicado_por IS DISTINCT FROM id);
CREATE INDEX pessoa_indicado_por ON pessoa (empresa_id, indicado_por) WHERE indicado_por IS NOT NULL;

ALTER TABLE empresa
  ADD COLUMN avaliacao_google text CHECK (avaliacao_google ~ '^https://[^\s]+$' AND length(avaliacao_google) <= 300);
GRANT UPDATE (avaliacao_google) ON empresa TO gestorcell_app;

CREATE TABLE posvenda_feito (
  id          uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  empresa_id  uuid NOT NULL REFERENCES empresa (id),
  venda_id    uuid NOT NULL,
  marco       smallint NOT NULL CHECK (marco IN (7, 15, 30, 90)),
  usuario_id  uuid DEFAULT usuario_atual(),
  feito_em    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id),
  UNIQUE (empresa_id, venda_id, marco),
  FOREIGN KEY (empresa_id, venda_id) REFERENCES venda (empresa_id, id),
  FOREIGN KEY (empresa_id, usuario_id) REFERENCES usuario (empresa_id, id)
);
CREATE INDEX posvenda_feito_usuario ON posvenda_feito (empresa_id, usuario_id);
CREATE TRIGGER posvenda_feito_somente_inclusao BEFORE UPDATE OR DELETE ON posvenda_feito
  FOR EACH ROW EXECUTE FUNCTION bloquear_alteracao();

ALTER TABLE posvenda_feito ENABLE ROW LEVEL SECURITY;
ALTER TABLE posvenda_feito FORCE ROW LEVEL SECURITY;
CREATE POLICY posvenda_feito_ler ON posvenda_feito FOR SELECT USING (empresa_id = empresa_atual());
CREATE POLICY posvenda_feito_incluir ON posvenda_feito FOR INSERT WITH CHECK (empresa_id = empresa_atual());
GRANT SELECT ON posvenda_feito TO gestorcell_app;
GRANT INSERT (empresa_id, venda_id, marco) ON posvenda_feito TO gestorcell_app;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0044_clientes_posvenda') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
