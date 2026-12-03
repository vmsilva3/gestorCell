-- 0047 · Vender qualquer produto, não só celular (pedido do dono, até o beta).
-- Só acrescenta:
-- * produto.categoria aceita 'outro' ("Outro produto": caixa de som, bicicleta
--   sem número de série, etc.) além de acessório e peça;
-- * produto.grupo: a categoria da própria loja (até 40 letras, opcional);
-- * lista "Categorias de produto" em Configurações (sugestões para o grupo),
--   com seis itens padrão para cada loja. Nada que já existe muda.

ALTER TABLE produto DROP CONSTRAINT produto_categoria_check;
ALTER TABLE produto ADD CONSTRAINT produto_categoria_check CHECK (categoria IN ('acessorio', 'peca', 'outro'));
ALTER TABLE produto ADD COLUMN grupo text
  CONSTRAINT produto_grupo_valido CHECK (grupo IS NULL OR (length(grupo) BETWEEN 1 AND 40 AND grupo = btrim(grupo)));
GRANT INSERT (grupo), UPDATE (grupo) ON produto TO gestorcell_app;

ALTER TABLE lista_opcao DROP CONSTRAINT lista_opcao_tipo_check;
ALTER TABLE lista_opcao ADD CONSTRAINT lista_opcao_tipo_check
  CHECK (tipo IN ('origem_cliente', 'motivo_baixa', 'defeito', 'marcador', 'categoria_produto'));
ALTER TABLE lista_opcao ADD CONSTRAINT lista_categoria_produto_curta
  CHECK (tipo <> 'categoria_produto' OR (length(nome) <= 40 AND nome = btrim(nome)));

-- Padrões de toda loja nova (mesma função da 0046, agora com as categorias).
-- O teste listas.test.ts do core confere este bloco com o LISTAS_PADRAO.
CREATE OR REPLACE FUNCTION listas_padrao() RETURNS TABLE (tipo text, ordem integer, nome text)
LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp AS $$
  SELECT * FROM (VALUES
    -- listas:inicio
    ('origem_cliente', 1, 'Instagram'),
    ('origem_cliente', 2, 'Indicação'),
    ('origem_cliente', 3, 'Google'),
    ('origem_cliente', 4, 'WhatsApp'),
    ('origem_cliente', 5, 'Passou na loja'),
    ('origem_cliente', 6, 'Facebook'),
    ('origem_cliente', 7, 'Outro'),
    ('motivo_baixa', 1, 'Balanço'),
    ('motivo_baixa', 2, 'Perda'),
    ('motivo_baixa', 3, 'Roubo'),
    ('motivo_baixa', 4, 'Uso interno'),
    ('motivo_baixa', 5, 'Devolução ao fornecedor'),
    ('defeito', 1, 'Tela quebrada'),
    ('defeito', 2, 'Bateria'),
    ('defeito', 3, 'Não carrega'),
    ('defeito', 4, 'Câmera'),
    ('defeito', 5, 'Áudio'),
    ('defeito', 6, 'Botões'),
    ('defeito', 7, 'Face ID'),
    ('defeito', 8, 'Molhou'),
    ('defeito', 9, 'Não liga'),
    ('defeito', 10, 'Outro'),
    ('marcador', 1, 'Vitrine'),
    ('marcador', 2, 'Anunciado no Instagram'),
    ('marcador', 3, 'Bateria trocada'),
    ('marcador', 4, 'Tela trocada'),
    ('categoria_produto', 1, 'Capas e películas'),
    ('categoria_produto', 2, 'Carregadores e cabos'),
    ('categoria_produto', 3, 'Fones e caixas de som'),
    ('categoria_produto', 4, 'Informática'),
    ('categoria_produto', 5, 'Games'),
    ('categoria_produto', 6, 'Mobilidade elétrica')
    -- listas:fim
  ) AS v(tipo, ordem, nome)
$$;
REVOKE ALL ON FUNCTION listas_padrao() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION listas_padrao() TO gestorcell_app;

-- Lojas que já existem ganham só os itens da lista nova.
DO $$
DECLARE e record;
BEGIN
  FOR e IN SELECT id FROM empresa LOOP
    PERFORM set_config('app.empresa_id', e.id::text, true);
    INSERT INTO lista_opcao (empresa_id, tipo, ordem, nome)
    SELECT e.id, p.tipo, p.ordem, p.nome FROM listas_padrao() p WHERE p.tipo = 'categoria_produto'
    ON CONFLICT DO NOTHING;
  END LOOP;
  PERFORM set_config('app.empresa_id', '', true);
END
$$;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0047_produto_outro_e_categoria') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
