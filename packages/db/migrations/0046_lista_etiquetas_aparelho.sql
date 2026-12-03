-- 0046 · Lista "Etiquetas de aparelho" em Configurações (tela de Listas do
-- protótipo): sugestões para os marcadores do aparelho (0045). Só acrescenta:
-- um tipo novo de lista, com quatro itens padrão para cada loja. Nenhum item
-- que já existe muda. Marcador tem até 30 letras, como em marcadores_validos.

ALTER TABLE lista_opcao DROP CONSTRAINT lista_opcao_tipo_check;
ALTER TABLE lista_opcao ADD CONSTRAINT lista_opcao_tipo_check
  CHECK (tipo IN ('origem_cliente', 'motivo_baixa', 'defeito', 'marcador'));
ALTER TABLE lista_opcao ADD CONSTRAINT lista_marcador_curto
  CHECK (tipo <> 'marcador' OR (length(nome) <= 30 AND nome = btrim(nome)));

-- Padrões de toda loja nova (mesma função da 0010, agora com os marcadores).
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
    ('marcador', 4, 'Tela trocada')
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
    SELECT e.id, p.tipo, p.ordem, p.nome FROM listas_padrao() p WHERE p.tipo = 'marcador'
    ON CONFLICT DO NOTHING;
  END LOOP;
  PERFORM set_config('app.empresa_id', '', true);
END
$$;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0046_lista_etiquetas_aparelho') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
