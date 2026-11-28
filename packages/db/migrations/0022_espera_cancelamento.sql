-- 0022 · Venda em espera e cancelamento.
-- * venda_espera: o carrinho guardado para retomar depois (orçamento ou
--   pedido). Não reserva estoque: ao retomar, tudo é conferido de novo.
-- * cancelar_venda: com motivo, devolve os aparelhos ao estoque, os
--   acessórios ao saldo, estorna os pagamentos no caixa aberto, marca as
--   previsões de cartão como canceladas e devolve ao cliente o aparelho da
--   troca (sai do estoque como baixa). Só ela muda a venda: a aplicação não
--   tem UPDATE no status.

CREATE TABLE venda_espera (
  id             uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  empresa_id     uuid NOT NULL REFERENCES empresa (id),
  descricao      text NOT NULL CHECK (length(btrim(descricao)) BETWEEN 1 AND 120),
  cliente_id     uuid,
  total          bigint NOT NULL DEFAULT 0 CHECK (total >= 0),
  carrinho       jsonb NOT NULL CHECK (jsonb_typeof(carrinho) = 'object' AND length(carrinho::text) <= 50000),
  criado_por     uuid DEFAULT usuario_atual(),
  criado_em      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id),
  FOREIGN KEY (empresa_id, cliente_id) REFERENCES pessoa (empresa_id, id),
  FOREIGN KEY (empresa_id, criado_por) REFERENCES usuario (empresa_id, id)
);
CREATE INDEX venda_espera_quando ON venda_espera (empresa_id, criado_em DESC);
CREATE INDEX venda_espera_cliente ON venda_espera (empresa_id, cliente_id) WHERE cliente_id IS NOT NULL;
CREATE INDEX venda_espera_criado_por ON venda_espera (empresa_id, criado_por);
ALTER TABLE venda_espera ENABLE ROW LEVEL SECURITY;
ALTER TABLE venda_espera FORCE ROW LEVEL SECURITY;
CREATE POLICY venda_espera_da_empresa ON venda_espera
  USING (empresa_id = empresa_atual()) WITH CHECK (empresa_id = empresa_atual());
GRANT SELECT, DELETE ON venda_espera TO gestorcell_app;
GRANT INSERT (empresa_id, descricao, cliente_id, total, carrinho) ON venda_espera TO gestorcell_app;

ALTER TABLE venda
  ADD COLUMN cancelada_em timestamptz,
  ADD COLUMN cancelada_por uuid,
  ADD COLUMN motivo_cancelamento text CHECK (length(motivo_cancelamento) <= 300),
  ADD CONSTRAINT venda_cancelada_por_fk FOREIGN KEY (empresa_id, cancelada_por) REFERENCES usuario (empresa_id, id),
  ADD CONSTRAINT venda_cancelamento_check CHECK (
    (status = 'cancelada') = (cancelada_em IS NOT NULL)
    AND (status <> 'cancelada' OR length(btrim(coalesce(motivo_cancelamento, ''))) > 0));
CREATE INDEX venda_cancelada_por ON venda (empresa_id, cancelada_por) WHERE cancelada_por IS NOT NULL;

ALTER TABLE lancamento ADD COLUMN cancelado_em timestamptz;

CREATE FUNCTION cancelar_venda(p_venda uuid, p_motivo text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa  uuid := exigir_empresa();
  v_hoje     date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_v        record;
  v_rotulo   text;
  v_caixa    uuid;
  v_i        record;
  v_pg       record;
  v_t        record;
  v_motivo   text := left(btrim(coalesce(p_motivo, '')), 300);
  v_estorno  bigint := 0;
BEGIN
  IF v_motivo = '' THEN
    RAISE EXCEPTION 'MOTIVO_OBRIGATORIO: diga o motivo do cancelamento' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_v FROM venda WHERE empresa_id = v_empresa AND id = p_venda FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'VENDA_NAO_ENCONTRADA: venda não encontrada' USING ERRCODE = '23503';
  END IF;
  IF v_v.status <> 'concluida' THEN
    RAISE EXCEPTION 'VENDA_JA_CANCELADA: esta venda já foi cancelada' USING ERRCODE = '23514';
  END IF;
  v_rotulo := 'VD ' || lpad(v_v.numero::text, 6, '0');

  -- estorno de dinheiro, Pix e cartão sai do caixa aberto agora
  IF EXISTS (SELECT 1 FROM venda_pagamento WHERE empresa_id = v_empresa AND venda_id = p_venda AND forma <> 'troca') THEN
    SELECT id INTO v_caixa FROM caixa WHERE empresa_id = v_empresa AND loja_id = v_v.loja_id AND status = 'aberto' FOR SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'CAIXA_FECHADO: abra o caixa para registrar o estorno do cancelamento' USING ERRCODE = '23514';
    END IF;
  END IF;

  -- aparelho recebido na troca volta para o cliente (se ainda estiver na loja)
  FOR v_t IN SELECT t.item_id, i.status FROM venda_troca t JOIN item_serializado i ON i.empresa_id = t.empresa_id AND i.id = t.item_id
              WHERE t.empresa_id = v_empresa AND t.venda_id = p_venda FOR UPDATE OF i LOOP
    IF v_t.status NOT IN ('em_revisao', 'disponivel', 'em_conserto', 'reservado') THEN
      RAISE EXCEPTION 'TROCA_JA_SAIU: o aparelho recebido na troca já está como "%"; não dá para devolver ao cliente', v_t.status
        USING ERRCODE = '23514';
    END IF;
    IF v_t.status = 'reservado' THEN
      UPDATE item_serializado SET status = 'disponivel' WHERE empresa_id = v_empresa AND id = v_t.item_id;
    END IF;
    UPDATE item_serializado SET status = 'baixado', motivo_baixa = 'Devolvido ao cliente: cancelamento da ' || v_rotulo
     WHERE empresa_id = v_empresa AND id = v_t.item_id;
  END LOOP;

  -- itens voltam ao estoque
  FOR v_i IN SELECT * FROM venda_item WHERE empresa_id = v_empresa AND venda_id = p_venda LOOP
    IF v_i.item_id IS NOT NULL THEN
      UPDATE item_serializado SET status = 'devolvido' WHERE empresa_id = v_empresa AND id = v_i.item_id AND status = 'vendido';
      UPDATE item_serializado SET status = 'disponivel', garantia_fim = NULL WHERE empresa_id = v_empresa AND id = v_i.item_id AND status = 'devolvido';
    ELSIF v_i.produto_id IS NOT NULL THEN
      INSERT INTO produto_movimento (empresa_id, loja_id, produto_id, tipo, quantidade, custo_unitario, motivo)
      VALUES (v_empresa, v_v.loja_id, v_i.produto_id, 'entrada', v_i.quantidade, v_i.custo_unitario, 'Cancelamento da ' || v_rotulo);
    END IF;
  END LOOP;

  FOR v_pg IN SELECT * FROM venda_pagamento WHERE empresa_id = v_empresa AND venda_id = p_venda AND forma <> 'troca' LOOP
    INSERT INTO caixa_movimento (empresa_id, caixa_id, tipo, forma, valor, descricao, origem_id)
    VALUES (v_empresa, v_caixa, 'estorno', v_pg.forma, v_pg.valor, 'Cancelamento da ' || v_rotulo, p_venda);
    v_estorno := v_estorno + v_pg.valor;
  END LOOP;
  UPDATE lancamento SET cancelado_em = now()
   WHERE empresa_id = v_empresa AND origem = 'venda' AND origem_id = p_venda AND cancelado_em IS NULL;

  UPDATE venda SET status = 'cancelada', cancelada_em = now(), cancelada_por = usuario_atual(), motivo_cancelamento = v_motivo
   WHERE empresa_id = v_empresa AND id = p_venda;
  INSERT INTO auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
  VALUES (v_empresa, usuario_atual(), 'cancelar', 'venda', p_venda::text, jsonb_build_object('numero', v_v.numero, 'motivo', v_motivo, 'estorno', v_estorno));
  RETURN jsonb_build_object('numero', v_v.numero, 'estorno', v_estorno);
END
$$;
REVOKE ALL ON FUNCTION cancelar_venda(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION cancelar_venda(uuid, text) TO gestorcell_app;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0022_espera_cancelamento') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
