-- 0005 · Índices para as chaves estrangeiras (lint 0001 do Supabase).
-- Deixam rápidas as buscas "aparelhos desta entrada", "entradas deste
-- fornecedor/loja", "contas desta pessoa" e as checagens ao alterar cadastros.
CREATE INDEX entrada_fornecedor ON entrada (empresa_id, fornecedor_id) WHERE fornecedor_id IS NOT NULL;
CREATE INDEX entrada_loja ON entrada (empresa_id, loja_id, data DESC);
CREATE INDEX entrada_usuario ON entrada (empresa_id, usuario_id) WHERE usuario_id IS NOT NULL;
CREATE INDEX item_entrada ON item_serializado (empresa_id, entrada_id) WHERE entrada_id IS NOT NULL;
CREATE INDEX item_modelo ON item_serializado (modelo_id);
CREATE INDEX lancamento_pessoa ON lancamento (empresa_id, pessoa_id) WHERE pessoa_id IS NOT NULL;
CREATE INDEX modelo_marca ON modelo (marca_id);
CREATE INDEX usuario_perfil ON usuario (empresa_id, perfil_id);

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0005_indices_fks') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
