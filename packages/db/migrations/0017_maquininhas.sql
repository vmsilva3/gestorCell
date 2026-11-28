-- 0017 · Maquininhas de cartão: taxa do débito, taxa de cada parcela do
-- crédito (1x a 21x) e prazo de recebimento. Base da calculadora de
-- cobrança e, depois, do pagamento no PDV. Taxas em pontos-base (3,15% = 315).

CREATE TABLE maquininha (
  id                  uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  empresa_id          uuid NOT NULL REFERENCES empresa (id),
  nome                text NOT NULL CHECK (length(btrim(nome)) BETWEEN 1 AND 60),
  debito_bps          integer NOT NULL CHECK (debito_bps BETWEEN 0 AND 9999),
  -- índice 1 = crédito à vista (1x), 2 = 2x, ...
  credito_bps         integer[] NOT NULL CHECK (
                        cardinality(credito_bps) BETWEEN 1 AND 21
                        AND array_position(credito_bps, NULL) IS NULL
                        AND 0 <= ALL (credito_bps) AND 9999 >= ALL (credito_bps)),
  prazo_debito_dias   smallint NOT NULL DEFAULT 1 CHECK (prazo_debito_dias BETWEEN 0 AND 60),
  prazo_credito_dias  smallint NOT NULL DEFAULT 30 CHECK (prazo_credito_dias BETWEEN 0 AND 60),
  padrao              boolean NOT NULL DEFAULT false,
  ativa               boolean NOT NULL DEFAULT true,
  criado_em           timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id)
);
CREATE UNIQUE INDEX maquininha_nome ON maquininha (empresa_id, lower(nome));
-- no máximo uma padrão (a que já vem escolhida na calculadora e no PDV)
CREATE UNIQUE INDEX maquininha_uma_padrao ON maquininha (empresa_id) WHERE padrao AND ativa;

ALTER TABLE maquininha ENABLE ROW LEVEL SECURITY;
ALTER TABLE maquininha FORCE ROW LEVEL SECURITY;
CREATE POLICY maquininha_da_empresa ON maquininha
  USING (empresa_id = empresa_atual()) WITH CHECK (empresa_id = empresa_atual());

GRANT SELECT ON maquininha TO gestorcell_app;
GRANT INSERT (empresa_id, nome, debito_bps, credito_bps, prazo_debito_dias, prazo_credito_dias, padrao) ON maquininha TO gestorcell_app;
GRANT UPDATE (nome, debito_bps, credito_bps, prazo_debito_dias, prazo_credito_dias, padrao, ativa) ON maquininha TO gestorcell_app;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0017_maquininhas') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
