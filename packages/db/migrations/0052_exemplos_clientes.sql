-- 0052 · Primeiro acesso (A11): a loja nova também ganha clientes de exemplo.
-- apagar_dados_exemplo passa a deixar o cliente de exemplo que a loja já usou
-- numa OS, venda em espera, orçamento ou compra de usado (antes só olhava a
-- venda e a conta, e o apagar daria erro de chave estrangeira). O que fica
-- deixa de ser exemplo. A auditoria registra quantos cadastros saíram
-- ('pessoas'). Só substitui a função: o código no ar continua funcionando.

CREATE OR REPLACE FUNCTION apagar_dados_exemplo() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa   uuid := exigir_empresa();
  v_fotos     text[];
  v_aparelhos integer;
  v_produtos  integer;
  v_entradas  integer;
  v_pessoas   integer;
BEGIN
  PERFORM set_config('gestorcell.apagando_exemplo', 'on', true);

  UPDATE inventario_leitura l SET item_id = NULL
   WHERE l.empresa_id = v_empresa
     AND l.item_id IN (SELECT id FROM item_serializado WHERE empresa_id = v_empresa AND exemplo);
  UPDATE inventario_leitura l SET produto_id = NULL
   WHERE l.empresa_id = v_empresa
     AND l.produto_id IN (SELECT id FROM produto WHERE empresa_id = v_empresa AND exemplo);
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
          jsonb_build_object('aparelhos', v_aparelhos, 'produtos', v_produtos, 'entradas', v_entradas, 'pessoas', v_pessoas, 'fotos', cardinality(v_fotos)));

  RETURN jsonb_build_object('aparelhos', v_aparelhos, 'produtos', v_produtos, 'fotos', to_jsonb(v_fotos));
END
$$;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0052_exemplos_clientes') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
