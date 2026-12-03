-- 0049 · Etiquetas com QR Code (protótipo, tela 15). Só acrescenta:
-- * modelo_etiqueta: modelos da loja (o que sai, tamanho, parcelas do preço
--   parcelado e cópias por aparelho), um padrão para aparelhos e um para
--   produtos; toda loja nasce com Vitrine, Acessórios e Interna;
-- * empresa.logo_caminho: a logo da loja no Storage (bucket privado "fotos",
--   caminho começando pelo id da empresa, regra 12), usada na etiqueta.
-- Nada que já existe muda.

CREATE TABLE modelo_etiqueta (
  id          uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  empresa_id  uuid NOT NULL REFERENCES empresa (id),
  nome        text NOT NULL CONSTRAINT modelo_etiqueta_nome_valido CHECK (length(nome) BETWEEN 1 AND 30 AND nome = btrim(nome)),
  uso         text NOT NULL CHECK (uso IN ('aparelho', 'produto')),
  tamanho     text NOT NULL CHECK (tamanho IN ('50x25', '50x30', '60x40', '100x50', 'a4')),
  campos      text[] NOT NULL CONSTRAINT modelo_etiqueta_campos_validos CHECK (
                cardinality(campos) BETWEEN 1 AND 8
                AND campos <@ ARRAY['modelo', 'condicao', 'bateria', 'preco', 'parcelado', 'codigo_barras', 'qr', 'logo']
                AND (uso = 'aparelho' OR NOT campos && ARRAY['condicao', 'bateria'])),
  parcelas    integer NOT NULL DEFAULT 10 CHECK (parcelas BETWEEN 2 AND 24),
  copias      integer NOT NULL DEFAULT 1 CHECK (copias BETWEEN 1 AND 10),
  padrao      boolean NOT NULL DEFAULT false,
  ordem       integer NOT NULL DEFAULT 0,
  criado_em   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id)
);
CREATE UNIQUE INDEX modelo_etiqueta_nome ON modelo_etiqueta (empresa_id, lower(nome));
-- no máximo um padrão por uso
CREATE UNIQUE INDEX modelo_etiqueta_um_padrao ON modelo_etiqueta (empresa_id, uso) WHERE padrao;

ALTER TABLE modelo_etiqueta ENABLE ROW LEVEL SECURITY;
ALTER TABLE modelo_etiqueta FORCE ROW LEVEL SECURITY;
CREATE POLICY modelo_etiqueta_da_empresa ON modelo_etiqueta
  USING (empresa_id = empresa_atual()) WITH CHECK (empresa_id = empresa_atual());

-- Sem DELETE: modelo que não serve mais é só não usar (ou renomear).
GRANT SELECT, INSERT, UPDATE ON modelo_etiqueta TO gestorcell_app;

-- Padrões numa função: o gatilho da empresa nova e o preenchimento das
-- empresas que já existem usam a mesma lista. O teste etiqueta.test.ts do
-- core confere este bloco com o MODELOS_ETIQUETA_PADRAO.
CREATE FUNCTION modelos_etiqueta_padrao()
RETURNS TABLE (ordem integer, nome text, uso text, tamanho text, campos text[], parcelas integer, copias integer, padrao boolean)
LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp AS $$
  SELECT * FROM (VALUES
    -- modelos:inicio
    (1, 'Vitrine', 'aparelho', '60x40', ARRAY['modelo', 'condicao', 'bateria', 'preco', 'codigo_barras', 'qr'], 10, 1, true),
    (2, 'Acessórios', 'produto', '50x25', ARRAY['modelo', 'preco', 'codigo_barras'], 10, 1, true),
    (3, 'Interna', 'aparelho', '50x25', ARRAY['modelo', 'codigo_barras', 'qr'], 10, 1, false)
    -- modelos:fim
  ) AS v(ordem, nome, uso, tamanho, campos, parcelas, copias, padrao)
$$;
REVOKE ALL ON FUNCTION modelos_etiqueta_padrao() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION modelos_etiqueta_padrao() TO gestorcell_app;

-- Roda dentro de criar_empresa (dono, com app.empresa_id já definido).
CREATE FUNCTION empresa_criar_modelos_etiqueta() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  INSERT INTO modelo_etiqueta (empresa_id, ordem, nome, uso, tamanho, campos, parcelas, copias, padrao)
  SELECT NEW.id, p.ordem, p.nome, p.uso, p.tamanho, p.campos, p.parcelas, p.copias, p.padrao FROM modelos_etiqueta_padrao() p;
  RETURN NULL;
END
$$;
REVOKE ALL ON FUNCTION empresa_criar_modelos_etiqueta() FROM PUBLIC;
CREATE TRIGGER empresa_modelos_etiqueta_padrao AFTER INSERT ON empresa
  FOR EACH ROW EXECUTE FUNCTION empresa_criar_modelos_etiqueta();

-- Empresas que já existem.
DO $$
DECLARE e record;
BEGIN
  FOR e IN SELECT id FROM empresa LOOP
    PERFORM set_config('app.empresa_id', e.id::text, true);
    INSERT INTO modelo_etiqueta (empresa_id, ordem, nome, uso, tamanho, campos, parcelas, copias, padrao)
    SELECT e.id, p.ordem, p.nome, p.uso, p.tamanho, p.campos, p.parcelas, p.copias, p.padrao FROM modelos_etiqueta_padrao() p
    ON CONFLICT DO NOTHING;
  END LOOP;
  PERFORM set_config('app.empresa_id', '', true);
END
$$;

-- Logo da loja (opcional). O arquivo fica no Storage; aqui só o caminho.
ALTER TABLE empresa ADD COLUMN logo_caminho text
  CONSTRAINT empresa_logo_na_pasta_da_empresa CHECK (logo_caminho IS NULL OR logo_caminho ~ ('^' || id::text || '/logo/[0-9a-f-]{36}\.(jpg|png|webp)$'));
GRANT UPDATE (logo_caminho) ON empresa TO gestorcell_app;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0049_modelos_etiqueta') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
