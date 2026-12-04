-- 0053 · Apagar exemplos depois de usar um exemplo na assistência.
-- Antes, apagar_dados_exemplo dava erro de chave estrangeira e a loja ficava
-- presa com os exemplos quando:
--   1. a peça de exemplo estava no orçamento de uma OS (os_orcamento_item
--      exige a peça e não muda fora de "Orçamento"): agora a peça fica e
--      vira cadastro comum, com o estoque que tiver (como o cliente na 0052);
--   2. um aparelho de exemplo estava ligado a uma OS (os.item_id): agora o
--      aparelho sai e a OS perde só o vínculo (aparelho e IMEI continuam
--      escritos nela).
-- Troca e compra de usado sempre criam aparelho novo (nunca de exemplo) e
-- inventário e venda já perdiam o vínculo: não mudam. A auditoria registra
-- quantos produtos ficaram ('produtos_mantidos'). Só substitui a função.

CREATE OR REPLACE FUNCTION apagar_dados_exemplo() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa   uuid := exigir_empresa();
  v_fotos     text[];
  v_aparelhos integer;
  v_produtos  integer;
  v_entradas  integer;
  v_pessoas   integer;
  v_mantidos  integer;
BEGIN
  PERFORM set_config('gestorcell.apagando_exemplo', 'on', true);

  UPDATE inventario_leitura l SET item_id = NULL
   WHERE l.empresa_id = v_empresa
     AND l.item_id IN (SELECT id FROM item_serializado WHERE empresa_id = v_empresa AND exemplo);
  UPDATE inventario_leitura l SET produto_id = NULL
   WHERE l.empresa_id = v_empresa
     AND l.produto_id IN (SELECT id FROM produto WHERE empresa_id = v_empresa AND exemplo);
  UPDATE os o SET item_id = NULL
   WHERE o.empresa_id = v_empresa
     AND o.item_id IN (SELECT id FROM item_serializado WHERE empresa_id = v_empresa AND exemplo);
  UPDATE venda_item v SET item_id = NULL
   WHERE v.empresa_id = v_empresa
     AND v.item_id IN (SELECT id FROM item_serializado WHERE empresa_id = v_empresa AND exemplo);
  UPDATE venda_item v SET produto_id = NULL
   WHERE v.empresa_id = v_empresa
     AND v.produto_id IN (SELECT id FROM produto WHERE empresa_id = v_empresa AND exemplo);

  WITH f AS (
    DELETE FROM aparelho_foto
     WHERE empresa_id = v_empresa
       AND item_id IN (SELECT id FROM item_serializado WHERE empresa_id = v_empresa AND exemplo)
    RETURNING caminho)
  SELECT coalesce(array_agg(caminho), '{}') INTO v_fotos FROM f;

  DELETE FROM movimento_estoque
   WHERE empresa_id = v_empresa
     AND item_id IN (SELECT id FROM item_serializado WHERE empresa_id = v_empresa AND exemplo);
  DELETE FROM item_serializado WHERE empresa_id = v_empresa AND exemplo;
  GET DIAGNOSTICS v_aparelhos = ROW_COUNT;

  DELETE FROM lancamento WHERE empresa_id = v_empresa AND exemplo;
  DELETE FROM entrada e
   WHERE e.empresa_id = v_empresa AND e.exemplo
     AND NOT EXISTS (SELECT 1 FROM item_serializado i WHERE i.empresa_id = v_empresa AND i.entrada_id = e.id);
  GET DIAGNOSTICS v_entradas = ROW_COUNT;

  -- peça de exemplo que está no orçamento de uma OS fica e vira cadastro
  -- comum: o orçamento precisa dela e não muda por baixo
  UPDATE produto p SET exemplo = false
   WHERE p.empresa_id = v_empresa AND p.exemplo
     AND EXISTS (SELECT 1 FROM os_orcamento_item oi WHERE oi.empresa_id = v_empresa AND oi.produto_id = p.id);
  GET DIAGNOSTICS v_mantidos = ROW_COUNT;

  DELETE FROM produto_movimento
   WHERE empresa_id = v_empresa
     AND produto_id IN (SELECT id FROM produto WHERE empresa_id = v_empresa AND exemplo);
  DELETE FROM produto_saldo
   WHERE empresa_id = v_empresa
     AND produto_id IN (SELECT id FROM produto WHERE empresa_id = v_empresa AND exemplo);
  DELETE FROM produto WHERE empresa_id = v_empresa AND exemplo;
  GET DIAGNOSTICS v_produtos = ROW_COUNT;

  -- cliente ou fornecedor de exemplo que a loja já usou (venda, OS, venda em
  -- espera, orçamento, compra de usado ou conta) fica e vira cadastro comum:
  -- apagar não pode quebrar o que é da loja, e o aviso de exemplos some
  DELETE FROM pessoa p
   WHERE p.empresa_id = v_empresa AND p.exemplo
     AND NOT EXISTS (SELECT 1 FROM entrada e WHERE e.empresa_id = v_empresa AND (e.fornecedor_id = p.id OR e.cliente_id = p.id))
     AND NOT EXISTS (SELECT 1 FROM lancamento l WHERE l.empresa_id = v_empresa AND l.pessoa_id = p.id)
     AND NOT EXISTS (SELECT 1 FROM venda v WHERE v.empresa_id = v_empresa AND v.cliente_id = p.id)
     AND NOT EXISTS (SELECT 1 FROM os o WHERE o.empresa_id = v_empresa AND o.cliente_id = p.id)
     AND NOT EXISTS (SELECT 1 FROM venda_espera w WHERE w.empresa_id = v_empresa AND w.cliente_id = p.id)
     AND NOT EXISTS (SELECT 1 FROM orcamento_venda ov WHERE ov.empresa_id = v_empresa AND ov.cliente_id = p.id);
  GET DIAGNOSTICS v_pessoas = ROW_COUNT;
  UPDATE pessoa SET exemplo = false WHERE empresa_id = v_empresa AND exemplo;

  PERFORM set_config('gestorcell.apagando_exemplo', 'off', true);

  INSERT INTO auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
  VALUES (v_empresa, usuario_atual(), 'apagar_exemplos', 'empresa', v_empresa::text,
          jsonb_build_object('aparelhos', v_aparelhos, 'produtos', v_produtos, 'entradas', v_entradas, 'pessoas', v_pessoas, 'produtos_mantidos', v_mantidos, 'fotos', cardinality(v_fotos)));

  RETURN jsonb_build_object('aparelhos', v_aparelhos, 'produtos', v_produtos, 'fotos', to_jsonb(v_fotos));
END
$$;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0053_apagar_exemplos_os') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
