-- 0015 · Fotos do aparelho. O arquivo fica no Supabase Storage, num bucket
-- privado ("fotos"), com caminho começando pelo empresa_id; aqui fica só o
-- registro. Só o servidor (chave secreta) lê e grava no bucket: anon e
-- authenticated não têm política no storage.objects, e as fotos aparecem
-- por link assinado de curta duração.

CREATE TABLE aparelho_foto (
  id          uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  empresa_id  uuid NOT NULL REFERENCES empresa (id),
  item_id     uuid NOT NULL,
  caminho     text NOT NULL UNIQUE CHECK (length(caminho) <= 200),
  tipo        text NOT NULL CHECK (tipo IN ('image/jpeg', 'image/png', 'image/webp')),
  tamanho     integer NOT NULL CHECK (tamanho BETWEEN 1 AND 5242880),
  criado_por  uuid DEFAULT usuario_atual(),
  criado_em   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id),
  FOREIGN KEY (empresa_id, item_id) REFERENCES item_serializado (empresa_id, id),
  FOREIGN KEY (empresa_id, criado_por) REFERENCES usuario (empresa_id, id),
  -- regra 12: o caminho no bucket começa pela empresa
  CHECK (caminho LIKE empresa_id::text || '/%')
);
CREATE INDEX aparelho_foto_item ON aparelho_foto (empresa_id, item_id, criado_em);
CREATE INDEX aparelho_foto_criado_por ON aparelho_foto (empresa_id, criado_por);

ALTER TABLE aparelho_foto ENABLE ROW LEVEL SECURITY;
ALTER TABLE aparelho_foto FORCE ROW LEVEL SECURITY;
CREATE POLICY aparelho_foto_da_empresa ON aparelho_foto
  USING (empresa_id = empresa_atual()) WITH CHECK (empresa_id = empresa_atual());

GRANT SELECT, DELETE ON aparelho_foto TO gestorcell_app;
GRANT INSERT (empresa_id, item_id, caminho, tipo, tamanho) ON aparelho_foto TO gestorcell_app;

-- Bucket privado. Só existe onde há Supabase Storage (produção e o
-- Supabase local do ponta a ponta); no Postgres puro dos testes, pula.
DO $$
BEGIN
  IF to_regclass('storage.buckets') IS NOT NULL THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES ('fotos', 'fotos', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
    ON CONFLICT (id) DO NOTHING;
  END IF;
END
$$;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0015_fotos_aparelho') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
