-- 0028 · Fotos da OS: o técnico fotografa o aparelho pelo celular (QR Code na
-- ficha abre a página de fotos). Mesmo padrão das fotos do aparelho: arquivo
-- no bucket privado "fotos", com caminho começando pelo empresa_id; aqui fica
-- só o registro.

CREATE TABLE os_foto (
  id          uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  empresa_id  uuid NOT NULL REFERENCES empresa (id),
  os_id       uuid NOT NULL,
  caminho     text NOT NULL UNIQUE CHECK (length(caminho) <= 200),
  tipo        text NOT NULL CHECK (tipo IN ('image/jpeg', 'image/png', 'image/webp')),
  tamanho     integer NOT NULL CHECK (tamanho BETWEEN 1 AND 5242880),
  criado_por  uuid DEFAULT usuario_atual(),
  criado_em   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id),
  FOREIGN KEY (empresa_id, os_id) REFERENCES os (empresa_id, id),
  FOREIGN KEY (empresa_id, criado_por) REFERENCES usuario (empresa_id, id),
  -- regra 12: o caminho no bucket começa pela empresa
  CHECK (caminho LIKE empresa_id::text || '/%')
);
CREATE INDEX os_foto_os ON os_foto (empresa_id, os_id, criado_em);
CREATE INDEX os_foto_criado_por ON os_foto (empresa_id, criado_por);

ALTER TABLE os_foto ENABLE ROW LEVEL SECURITY;
ALTER TABLE os_foto FORCE ROW LEVEL SECURITY;
CREATE POLICY os_foto_da_empresa ON os_foto
  USING (empresa_id = empresa_atual()) WITH CHECK (empresa_id = empresa_atual());

GRANT SELECT, DELETE ON os_foto TO gestorcell_app;
GRANT INSERT (empresa_id, os_id, caminho, tipo, tamanho) ON os_foto TO gestorcell_app;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0028_os_fotos') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
