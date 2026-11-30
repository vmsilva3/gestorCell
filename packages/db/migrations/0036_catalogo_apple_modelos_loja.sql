-- 0036 · Catálogo: a linha Apple além do iPhone (iPad, Mac, Apple Watch e
-- AirPods), as marcas mais vendidas no Brasil e o modelo cadastrado pela
-- própria loja. O modelo da loja tem empresa_id e só ela enxerga (RLS); o
-- catálogo oficial (empresa_id nulo) é de todos. Capacidade de Mac e iPad é
-- o armazenamento (SSD); Wi-Fi ou celular e memória ficam na observação do
-- aparelho. Cores em português como a Apple usa no Brasil; revisar com
-- lojistas. Só acrescenta; o código no ar continua funcionando.

INSERT INTO marca (nome)
SELECT m FROM unnest(ARRAY['Google', 'Realme', 'Asus', 'LG', 'Nokia', 'OnePlus', 'Huawei', 'Honor', 'Infinix', 'Tecno',
                           'Lenovo', 'Positivo', 'Multilaser', 'Outra']) AS m
 WHERE NOT EXISTS (SELECT 1 FROM marca WHERE nome = m);

CREATE TEMPORARY TABLE _linha (categoria text, nome text, capacidades integer[], cores text[]) ON COMMIT DROP;
INSERT INTO _linha VALUES
  -- iPad
  ('tablet', 'iPad 9ª geração',              '{64,256}',                 '{Cinza-espacial,Prateado}'),
  ('tablet', 'iPad 10ª geração',             '{64,256}',                 '{Azul,Rosa,Amarelo,Prateado}'),
  ('tablet', 'iPad (A16)',                   '{128,256,512}',            '{Azul,Rosa,Amarelo,Prateado}'),
  ('tablet', 'iPad mini 6',                  '{64,256}',                 '{Cinza-espacial,Rosa,Roxo,Estelar}'),
  ('tablet', 'iPad mini (A17 Pro)',          '{128,256,512}',            '{Cinza-espacial,Azul,Roxo,Estelar}'),
  ('tablet', 'iPad Air 5 (M1)',              '{64,256}',                 '{Cinza-espacial,Estelar,Rosa,Roxo,Azul}'),
  ('tablet', 'iPad Air 11 (M2)',             '{128,256,512,1024}',       '{Cinza-espacial,Azul,Roxo,Estelar}'),
  ('tablet', 'iPad Air 13 (M2)',             '{128,256,512,1024}',       '{Cinza-espacial,Azul,Roxo,Estelar}'),
  ('tablet', 'iPad Air 11 (M3)',             '{128,256,512,1024}',       '{Cinza-espacial,Azul,Roxo,Estelar}'),
  ('tablet', 'iPad Air 13 (M3)',             '{128,256,512,1024}',       '{Cinza-espacial,Azul,Roxo,Estelar}'),
  ('tablet', 'iPad Pro 11 (M2)',             '{128,256,512,1024,2048}',  '{Cinza-espacial,Prateado}'),
  ('tablet', 'iPad Pro 12,9 (M2)',           '{128,256,512,1024,2048}',  '{Cinza-espacial,Prateado}'),
  ('tablet', 'iPad Pro 11 (M4)',             '{256,512,1024,2048}',      '{Preto-espacial,Prateado}'),
  ('tablet', 'iPad Pro 13 (M4)',             '{256,512,1024,2048}',      '{Preto-espacial,Prateado}'),
  ('tablet', 'iPad Pro 11 (M5)',             '{256,512,1024,2048}',      '{Preto-espacial,Prateado}'),
  ('tablet', 'iPad Pro 13 (M5)',             '{256,512,1024,2048}',      '{Preto-espacial,Prateado}'),
  -- Mac
  ('notebook', 'MacBook Air 13 (M1)',        '{256,512,1024,2048}',      '{Cinza-espacial,Prateado,Dourado}'),
  ('notebook', 'MacBook Air 13 (M2)',        '{256,512,1024,2048}',      '{Meia-noite,Estelar,Cinza-espacial,Prateado}'),
  ('notebook', 'MacBook Air 15 (M2)',        '{256,512,1024,2048}',      '{Meia-noite,Estelar,Cinza-espacial,Prateado}'),
  ('notebook', 'MacBook Air 13 (M3)',        '{256,512,1024,2048}',      '{Meia-noite,Estelar,Cinza-espacial,Prateado}'),
  ('notebook', 'MacBook Air 15 (M3)',        '{256,512,1024,2048}',      '{Meia-noite,Estelar,Cinza-espacial,Prateado}'),
  ('notebook', 'MacBook Air 13 (M4)',        '{256,512,1024,2048}',      '{Azul-céu,Prateado,Estelar,Meia-noite}'),
  ('notebook', 'MacBook Air 15 (M4)',        '{256,512,1024,2048}',      '{Azul-céu,Prateado,Estelar,Meia-noite}'),
  ('notebook', 'MacBook Pro 13 (M1)',        '{256,512,1024,2048}',      '{Cinza-espacial,Prateado}'),
  ('notebook', 'MacBook Pro 13 (M2)',        '{256,512,1024,2048}',      '{Cinza-espacial,Prateado}'),
  ('notebook', 'MacBook Pro 14 (M1 Pro ou Max)', '{512,1024,2048,4096,8192}', '{Cinza-espacial,Prateado}'),
  ('notebook', 'MacBook Pro 16 (M1 Pro ou Max)', '{512,1024,2048,4096,8192}', '{Cinza-espacial,Prateado}'),
  ('notebook', 'MacBook Pro 14 (M2 Pro ou Max)', '{512,1024,2048,4096,8192}', '{Cinza-espacial,Prateado}'),
  ('notebook', 'MacBook Pro 16 (M2 Pro ou Max)', '{512,1024,2048,4096,8192}', '{Cinza-espacial,Prateado}'),
  ('notebook', 'MacBook Pro 14 (M3)',        '{512,1024,2048}',          '{Cinza-espacial,Prateado}'),
  ('notebook', 'MacBook Pro 14 (M3 Pro ou Max)', '{512,1024,2048,4096,8192}', '{Preto-espacial,Prateado}'),
  ('notebook', 'MacBook Pro 16 (M3 Pro ou Max)', '{512,1024,2048,4096,8192}', '{Preto-espacial,Prateado}'),
  ('notebook', 'MacBook Pro 14 (M4)',        '{512,1024,2048}',          '{Preto-espacial,Prateado}'),
  ('notebook', 'MacBook Pro 14 (M4 Pro ou Max)', '{512,1024,2048,4096,8192}', '{Preto-espacial,Prateado}'),
  ('notebook', 'MacBook Pro 16 (M4 Pro ou Max)', '{512,1024,2048,4096,8192}', '{Preto-espacial,Prateado}'),
  ('notebook', 'MacBook Pro 14 (M5)',        '{512,1024,2048,4096}',     '{Preto-espacial,Prateado}'),
  -- Apple Watch (tamanho da caixa no nome; a cor da caixa e da pulseira varia demais)
  ('relogio', 'Apple Watch SE 2ª geração 40 mm', NULL, NULL),
  ('relogio', 'Apple Watch SE 2ª geração 44 mm', NULL, NULL),
  ('relogio', 'Apple Watch SE 3ª geração 40 mm', NULL, NULL),
  ('relogio', 'Apple Watch SE 3ª geração 44 mm', NULL, NULL),
  ('relogio', 'Apple Watch Series 7 41 mm', NULL, NULL),
  ('relogio', 'Apple Watch Series 7 45 mm', NULL, NULL),
  ('relogio', 'Apple Watch Series 8 41 mm', NULL, NULL),
  ('relogio', 'Apple Watch Series 8 45 mm', NULL, NULL),
  ('relogio', 'Apple Watch Series 9 41 mm', NULL, NULL),
  ('relogio', 'Apple Watch Series 9 45 mm', NULL, NULL),
  ('relogio', 'Apple Watch Series 10 42 mm', NULL, NULL),
  ('relogio', 'Apple Watch Series 10 46 mm', NULL, NULL),
  ('relogio', 'Apple Watch Series 11 42 mm', NULL, NULL),
  ('relogio', 'Apple Watch Series 11 46 mm', NULL, NULL),
  ('relogio', 'Apple Watch Ultra 49 mm', NULL, NULL),
  ('relogio', 'Apple Watch Ultra 2 49 mm', NULL, NULL),
  ('relogio', 'Apple Watch Ultra 3 49 mm', NULL, NULL),
  -- AirPods
  ('outro', 'AirPods 2ª geração', NULL, NULL),
  ('outro', 'AirPods 3ª geração', NULL, NULL),
  ('outro', 'AirPods 4', NULL, NULL),
  ('outro', 'AirPods 4 com cancelamento de ruído', NULL, NULL),
  ('outro', 'AirPods Pro', NULL, NULL),
  ('outro', 'AirPods Pro 2 (Lightning)', NULL, NULL),
  ('outro', 'AirPods Pro 2 (USB-C)', NULL, NULL),
  ('outro', 'AirPods Pro 3', NULL, NULL),
  ('outro', 'AirPods Max', NULL, NULL),
  ('outro', 'AirPods Max (USB-C)', NULL, NULL);

INSERT INTO modelo (id, marca_id, categoria, nome, capacidade_gb, cor)
SELECT slug(l.nome || coalesce(' ' || c.gb, '') || coalesce(' ' || k.cor, '')),
       (SELECT id FROM marca WHERE nome = 'Apple'), l.categoria, l.nome, c.gb, k.cor
  FROM _linha l
  LEFT JOIN LATERAL unnest(l.capacidades) AS c(gb) ON true
  LEFT JOIN LATERAL unnest(l.cores) AS k(cor) ON true
ON CONFLICT (id) DO NOTHING;

-- Modelo cadastrado pela loja: só ela enxerga. O catálogo oficial é de todos.
ALTER TABLE modelo ADD COLUMN empresa_id uuid REFERENCES empresa (id);
CREATE INDEX modelo_da_empresa ON modelo (empresa_id) WHERE empresa_id IS NOT NULL;
ALTER TABLE modelo ENABLE ROW LEVEL SECURITY;
ALTER TABLE modelo FORCE ROW LEVEL SECURITY;
CREATE POLICY modelo_visivel ON modelo FOR SELECT USING (empresa_id IS NULL OR empresa_id = empresa_atual());
CREATE POLICY modelo_da_loja ON modelo FOR INSERT TO gestorcell_app WITH CHECK (empresa_id = empresa_atual());
-- catálogo oficial: só as próximas migrações (dono das tabelas) acrescentam
CREATE POLICY modelo_catalogo ON modelo FOR INSERT TO CURRENT_USER WITH CHECK (empresa_id IS NULL);
GRANT INSERT (id, marca_id, categoria, nome, capacidade_gb, cor, empresa_id) ON modelo TO gestorcell_app;

-- Cadastra um modelo da loja (ou devolve o que já existe com o mesmo nome,
-- capacidade e cor, no catálogo ou na loja).
-- p = { marca, categoria, nome, capacidade_gb?, cor? }
CREATE FUNCTION criar_modelo_loja(p jsonb) RETURNS text
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa uuid := exigir_empresa();
  v_nome    text := regexp_replace(btrim(coalesce(p ->> 'nome', '')), '\s+', ' ', 'g');
  v_cor     text := nullif(regexp_replace(btrim(coalesce(p ->> 'cor', '')), '\s+', ' ', 'g'), '');
  v_gb      integer := nullif(p ->> 'capacidade_gb', '')::integer;
  v_cat     text := coalesce(p ->> 'categoria', 'celular');
  v_marca   smallint;
  v_id      text;
BEGIN
  IF length(v_nome) < 2 OR length(v_nome) > 80 THEN
    RAISE EXCEPTION 'MODELO_NOME: informe o nome do modelo (de 2 a 80 letras)' USING ERRCODE = '22023';
  END IF;
  IF v_cor IS NOT NULL AND length(v_cor) > 40 THEN
    RAISE EXCEPTION 'MODELO_COR: a cor tem no máximo 40 letras' USING ERRCODE = '22023';
  END IF;
  IF v_gb IS NOT NULL AND (v_gb < 1 OR v_gb > 16384) THEN
    RAISE EXCEPTION 'MODELO_CAPACIDADE: a capacidade vai de 1 GB a 16 TB' USING ERRCODE = '22023';
  END IF;
  IF v_cat NOT IN ('celular', 'tablet', 'notebook', 'relogio', 'outro') THEN
    RAISE EXCEPTION 'MODELO_CATEGORIA: escolha o tipo do aparelho' USING ERRCODE = '22023';
  END IF;
  SELECT id INTO v_marca FROM marca WHERE nome = p ->> 'marca';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'MODELO_MARCA: escolha a marca da lista' USING ERRCODE = '22023';
  END IF;
  SELECT id INTO v_id FROM modelo
   WHERE lower(nome) = lower(v_nome) AND capacidade_gb IS NOT DISTINCT FROM v_gb AND lower(coalesce(cor, '')) = lower(coalesce(v_cor, ''))
     AND (empresa_id IS NULL OR empresa_id = v_empresa)
   ORDER BY empresa_id NULLS FIRST LIMIT 1;
  IF FOUND THEN
    RETURN v_id;
  END IF;
  v_id := 'loja-' || replace(gen_random_uuid()::text, '-', '');
  INSERT INTO modelo (id, marca_id, categoria, nome, capacidade_gb, cor, empresa_id)
  VALUES (v_id, v_marca, v_cat, v_nome, v_gb, v_cor, v_empresa);
  INSERT INTO auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
  VALUES (v_empresa, usuario_atual(), 'criar', 'modelo', v_id, jsonb_build_object('nome', v_nome, 'capacidade_gb', v_gb, 'cor', v_cor));
  RETURN v_id;
END
$$;
REVOKE ALL ON FUNCTION criar_modelo_loja(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION criar_modelo_loja(jsonb) TO gestorcell_app;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0036_catalogo_apple_modelos_loja') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
