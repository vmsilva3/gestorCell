-- 0002 · Catálogo inicial: marcas e a linha de iPhones vendida no Brasil.
-- Fonte: linha pública da Apple. Nomes de cor em português como a Apple usa no
-- Brasil; revisar com lojistas no beta. Condição (lacrado/seminovo) é do
-- aparelho, não do catálogo.

INSERT INTO marca (nome) VALUES ('Apple'), ('Samsung'), ('Motorola'), ('Xiaomi');

CREATE TEMPORARY TABLE _linha (nome text, capacidades integer[], cores text[]) ON COMMIT DROP;
INSERT INTO _linha VALUES
  ('iPhone 11',          '{64,128,256}',           '{Preto,Branco,Verde,Amarelo,Roxo,Vermelho}'),
  ('iPhone 11 Pro',      '{64,256,512}',           '{Cinza-espacial,Prateado,Dourado,Verde-meia-noite}'),
  ('iPhone 11 Pro Max',  '{64,256,512}',           '{Cinza-espacial,Prateado,Dourado,Verde-meia-noite}'),
  ('iPhone SE 3',        '{64,128,256}',           '{Meia-noite,Estelar,Vermelho}'),
  ('iPhone 12 mini',     '{64,128,256}',           '{Preto,Branco,Azul,Verde,Roxo,Vermelho}'),
  ('iPhone 12',          '{64,128,256}',           '{Preto,Branco,Azul,Verde,Roxo,Vermelho}'),
  ('iPhone 12 Pro',      '{128,256,512}',          '{Grafite,Prateado,Dourado,Azul-Pacífico}'),
  ('iPhone 12 Pro Max',  '{128,256,512}',          '{Grafite,Prateado,Dourado,Azul-Pacífico}'),
  ('iPhone 13 mini',     '{128,256,512}',          '{Meia-noite,Estelar,Azul,Rosa,Verde,Vermelho}'),
  ('iPhone 13',          '{128,256,512}',          '{Meia-noite,Estelar,Azul,Rosa,Verde,Vermelho}'),
  ('iPhone 13 Pro',      '{128,256,512,1024}',     '{Grafite,Prateado,Dourado,Azul-Sierra,Verde-alpino}'),
  ('iPhone 13 Pro Max',  '{128,256,512,1024}',     '{Grafite,Prateado,Dourado,Azul-Sierra,Verde-alpino}'),
  ('iPhone 14',          '{128,256,512}',          '{Meia-noite,Estelar,Azul,Roxo,Amarelo,Vermelho}'),
  ('iPhone 14 Plus',     '{128,256,512}',          '{Meia-noite,Estelar,Azul,Roxo,Amarelo,Vermelho}'),
  ('iPhone 14 Pro',      '{128,256,512,1024}',     '{Preto-espacial,Prateado,Dourado,Roxo-profundo}'),
  ('iPhone 14 Pro Max',  '{128,256,512,1024}',     '{Preto-espacial,Prateado,Dourado,Roxo-profundo}'),
  ('iPhone 15',          '{128,256,512}',          '{Preto,Azul,Verde,Amarelo,Rosa}'),
  ('iPhone 15 Plus',     '{128,256,512}',          '{Preto,Azul,Verde,Amarelo,Rosa}'),
  ('iPhone 15 Pro',      '{128,256,512,1024}',     '{Titânio preto,Titânio branco,Titânio azul,Titânio natural}'),
  ('iPhone 15 Pro Max',  '{256,512,1024}',         '{Titânio preto,Titânio branco,Titânio azul,Titânio natural}'),
  ('iPhone 16e',         '{128,256,512}',          '{Preto,Branco}'),
  ('iPhone 16',          '{128,256,512}',          '{Preto,Branco,Rosa,Verde-acinzentado,Ultramarino}'),
  ('iPhone 16 Plus',     '{128,256,512}',          '{Preto,Branco,Rosa,Verde-acinzentado,Ultramarino}'),
  ('iPhone 16 Pro',      '{128,256,512,1024}',     '{Titânio preto,Titânio branco,Titânio natural,Titânio deserto}'),
  ('iPhone 16 Pro Max',  '{256,512,1024}',         '{Titânio preto,Titânio branco,Titânio natural,Titânio deserto}'),
  ('iPhone 17',          '{256,512}',              '{Preto,Branco,Azul-névoa,Sálvia,Lavanda}'),
  ('iPhone Air',         '{256,512,1024}',         '{Preto-espacial,Branco-nuvem,Dourado-claro,Azul-céu}'),
  ('iPhone 17 Pro',      '{256,512,1024}',         '{Prateado,Laranja-cósmico,Azul-profundo}'),
  ('iPhone 17 Pro Max',  '{256,512,1024,2048}',    '{Prateado,Laranja-cósmico,Azul-profundo}');

-- id legível e estável: iphone-15-pro-max-256-titanio-preto
CREATE FUNCTION slug(p text) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
  SELECT trim(both '-' FROM regexp_replace(lower(translate(p,
    'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ',
    'aaaaaeeeeiiiiooooouuuucaaaaaeeeeiiiiooooouuuuc')), '[^a-z0-9]+', '-', 'g'))
$$;

INSERT INTO modelo (id, marca_id, categoria, nome, capacidade_gb, cor)
SELECT slug(l.nome || ' ' || c.gb || ' ' || k.cor),
       (SELECT id FROM marca WHERE nome = 'Apple'),
       'celular',
       l.nome,
       c.gb,
       k.cor
  FROM _linha l
 CROSS JOIN LATERAL unnest(l.capacidades) AS c(gb)
 CROSS JOIN LATERAL unnest(l.cores) AS k(cor);

GRANT EXECUTE ON FUNCTION slug(text) TO gestorcell_app;
