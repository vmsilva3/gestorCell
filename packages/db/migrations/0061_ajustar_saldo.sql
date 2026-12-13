-- 0061 · Ajustar o saldo de uma conta (caixa, banco, maquininha): lança uma
-- entrada ou saída avulsa, com motivo, no extrato da conta (somente inclusão)
-- e na auditoria. Serve para acertar o saldo com o que existe de verdade, por
-- exemplo o dinheiro que a loja já tinha antes do sistema.
-- Só acrescenta: o código que está no ar continua funcionando.

DO $$
DECLARE
  c text;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint
            WHERE conrelid = 'conta_movimento'::regclass AND contype = 'c'
              AND pg_get_constraintdef(oid) LIKE '%saldo_inicial%' LOOP
    EXECUTE format('ALTER TABLE conta_movimento DROP CONSTRAINT %I', c);
  END LOOP;
END
$$;
ALTER TABLE conta_movimento
  ADD CONSTRAINT conta_movimento_origem_check CHECK (origem IN ('saldo_inicial', 'baixa', 'transferencia', 'caixa', 'ajuste'));

-- p_valor com sinal: positivo aumenta o saldo, negativo diminui.
CREATE FUNCTION ajustar_saldo_conta(p_conta uuid, p_valor bigint, p_data date, p_motivo text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa uuid := exigir_empresa();
  v_nome    text;
  v_motivo  text := regexp_replace(btrim(coalesce(p_motivo, '')), '\s+', ' ', 'g');
  v_id      bigint;
BEGIN
  IF p_valor IS NULL OR p_valor = 0 THEN
    RAISE EXCEPTION 'AJUSTE_VALOR: informe o valor do ajuste' USING ERRCODE = '22023';
  END IF;
  IF length(v_motivo) NOT BETWEEN 3 AND 150 THEN
    RAISE EXCEPTION 'AJUSTE_MOTIVO: diga o motivo do ajuste (3 a 150 letras)' USING ERRCODE = '22023';
  END IF;
  IF p_data IS NULL OR p_data > (now() AT TIME ZONE 'America/Sao_Paulo')::date THEN
    RAISE EXCEPTION 'AJUSTE_DATA: a data do ajuste não pode ser no futuro' USING ERRCODE = '22023';
  END IF;
  SELECT nome INTO v_nome FROM conta_financeira WHERE empresa_id = v_empresa AND id = p_conta AND ativa;
  IF v_nome IS NULL THEN
    RAISE EXCEPTION 'CONTA_NAO_ENCONTRADA: escolha uma conta ativa da loja' USING ERRCODE = '23503';
  END IF;
  INSERT INTO conta_movimento (empresa_id, conta_id, origem, valor, descricao, data)
  VALUES (v_empresa, p_conta, 'ajuste', p_valor, 'Ajuste: ' || v_motivo, p_data)
  RETURNING id INTO v_id;
  INSERT INTO auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
  VALUES (v_empresa, usuario_atual(), 'ajustar_saldo', 'conta_financeira', p_conta::text,
          jsonb_build_object('valor', p_valor, 'motivo', v_motivo, 'movimento', v_id));
END
$$;
REVOKE ALL ON FUNCTION ajustar_saldo_conta(uuid, bigint, date, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ajustar_saldo_conta(uuid, bigint, date, text) TO gestorcell_app;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0061_ajustar_saldo') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
