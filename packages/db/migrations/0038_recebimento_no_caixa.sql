-- 0038 · Recebimento do crediário no caixa do dia: o cliente paga a parcela
-- no balcão, em dinheiro ou Pix, e o valor entra no caixa aberto como
-- "recebimento" (no fechamento segue para as contas, como o resto do dia).
-- Sem passar pelo caixa (depósito, Pix direto) continua a baixa numa conta.
-- Só acrescenta; o código no ar continua funcionando.

DO $$
DECLARE c text;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint
            WHERE conrelid = 'caixa_movimento'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%abertura%' AND pg_get_constraintdef(oid) LIKE '%sinal%' LOOP
    EXECUTE format('ALTER TABLE caixa_movimento DROP CONSTRAINT %I', c);
  END LOOP;
END
$$;
ALTER TABLE caixa_movimento ADD CONSTRAINT caixa_movimento_tipo_check
  CHECK (tipo IN ('abertura', 'suprimento', 'sangria', 'venda', 'estorno', 'sinal', 'recebimento'));

-- Baixa de conta a receber pelo caixa aberto (dinheiro ou Pix), numa transação.
CREATE FUNCTION receber_no_caixa(p_id uuid, p_valor bigint, p_forma text, p_obs text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa uuid := exigir_empresa();
  v_l       lancamento%ROWTYPE;
  v_caixa   uuid;
  v_r       jsonb;
BEGIN
  IF p_forma IS NULL OR p_forma NOT IN ('dinheiro', 'pix') THEN
    RAISE EXCEPTION 'RECEBIMENTO_FORMA: no caixa, o recebimento é em dinheiro ou Pix' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_l FROM lancamento WHERE empresa_id = v_empresa AND id = p_id;
  IF NOT FOUND OR v_l.tipo <> 'receber' THEN
    RAISE EXCEPTION 'LANCAMENTO_NAO_ENCONTRADO: conta a receber não encontrada' USING ERRCODE = '23503';
  END IF;
  SELECT c.id INTO v_caixa FROM caixa c JOIN loja l ON l.empresa_id = c.empresa_id AND l.id = c.loja_id
   WHERE c.empresa_id = v_empresa AND c.status = 'aberto' ORDER BY l.criado_em LIMIT 1 FOR SHARE OF c;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'CAIXA_FECHADO: abra o caixa para receber no balcão, ou escolha uma conta' USING ERRCODE = '23514';
  END IF;
  v_r := baixar_lancamento(p_id, p_valor, (now() AT TIME ZONE 'America/Sao_Paulo')::date, p_obs);
  INSERT INTO caixa_movimento (empresa_id, caixa_id, tipo, forma, valor, descricao, origem_id)
  VALUES (v_empresa, v_caixa, 'recebimento', p_forma, p_valor, left('Recebimento · ' || v_l.descricao, 200), p_id);
  RETURN v_r;
END
$$;
REVOKE ALL ON FUNCTION receber_no_caixa(uuid, bigint, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION receber_no_caixa(uuid, bigint, text, text) TO gestorcell_app;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0038_recebimento_no_caixa') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
