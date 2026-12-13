-- 0060 · Editar conta a pagar e a receber, e cancelar conta importada.
-- Digitada na loja (à mão ou importada do sistema anterior): muda tudo, menos
-- valor e vencimento depois de paga. Gerada por entrada, venda ou OS: só
-- vencimento (em aberto), categoria e observação. Parcela de crediário de uma
-- venda e conta cancelada não mudam. As baixas não são tocadas e a auditoria
-- guarda o antes e o depois. Só acrescenta: o código no ar continua funcionando.

-- p_mud traz só o que mudou, com o nome das colunas. Com p_proximas, vale
-- também para as parcelas ou meses seguintes que não tiveram baixa; o
-- vencimento novo anda um mês a cada parcela. Devolve quantas contas mudaram.
CREATE FUNCTION editar_lancamento(p_id uuid, p_mud jsonb, p_proximas boolean DEFAULT false) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa uuid := exigir_empresa();
  v_l       lancamento%ROWTYPE;
  v_a       lancamento%ROWTYPE;
  v_d       lancamento%ROWTYPE;
  v_campos  text[];
  v_antes   jsonb;
  v_depois  jsonb;
  v_n       integer := 0;
BEGIN
  SELECT * INTO v_l FROM lancamento WHERE empresa_id = v_empresa AND id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'LANCAMENTO_NAO_ENCONTRADO: conta não encontrada' USING ERRCODE = '23503';
  END IF;
  IF v_l.cancelado_em IS NOT NULL THEN
    RAISE EXCEPTION 'LANCAMENTO_CANCELADO: esta conta foi cancelada' USING ERRCODE = '23514';
  END IF;
  IF v_l.origem IN ('manual', 'migracao') THEN
    v_campos := ARRAY['descricao', 'pessoa_id', 'categoria', 'natureza', 'observacao'];
    IF v_l.pago_em IS NULL THEN v_campos := v_campos || ARRAY['valor', 'vencimento']; END IF;
  ELSIF v_l.crediario THEN
    RAISE EXCEPTION 'LANCAMENTO_AUTOMATICO: parcela de crediário de uma venda; corrija pela venda' USING ERRCODE = '23514';
  ELSE
    v_campos := ARRAY['categoria', 'observacao'];
    IF v_l.pago_em IS NULL THEN v_campos := v_campos || 'vencimento'::text; END IF;
  END IF;
  IF p_mud IS NULL OR jsonb_typeof(p_mud) <> 'object' OR p_mud = '{}'::jsonb THEN
    RETURN 0;
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_object_keys(p_mud) k WHERE k <> ALL (v_campos)) THEN
    RAISE EXCEPTION 'LANCAMENTO_CAMPO_TRAVADO: esta conta não deixa mudar esse campo' USING ERRCODE = '23514';
  END IF;
  IF p_proximas AND (v_l.grupo_id IS NULL OR v_l.origem <> 'manual') THEN
    RAISE EXCEPTION 'LANCAMENTO_SEM_PROXIMAS: esta conta não é parcelada nem mensal' USING ERRCODE = '23514';
  END IF;
  IF p_mud ? 'descricao' AND coalesce(length(btrim(p_mud ->> 'descricao')), 0) NOT BETWEEN 2 AND 150 THEN
    RAISE EXCEPTION 'DESCRICAO_INVALIDA: descreva a conta (2 a 150 letras)' USING ERRCODE = '22023';
  END IF;
  IF p_mud ? 'valor' AND coalesce((p_mud ->> 'valor')::bigint, 0) <= 0 THEN
    RAISE EXCEPTION 'VALOR_INVALIDO: o valor precisa ser maior que zero' USING ERRCODE = '22023';
  END IF;
  IF p_mud ? 'vencimento' AND p_mud ->> 'vencimento' IS NULL THEN
    RAISE EXCEPTION 'VENCIMENTO_INVALIDO: informe o vencimento' USING ERRCODE = '22023';
  END IF;
  IF p_mud ? 'pessoa_id' AND p_mud ->> 'pessoa_id' IS NULL AND v_l.crediario THEN
    RAISE EXCEPTION 'LANCAMENTO_SEM_CLIENTE: parcela de crediário precisa de um cliente' USING ERRCODE = '23514';
  END IF;

  FOR v_a IN
    SELECT * FROM lancamento
     WHERE empresa_id = v_empresa
       AND (id = p_id OR (p_proximas AND grupo_id = v_l.grupo_id AND parcela > v_l.parcela
                          AND valor_pago = 0 AND cancelado_em IS NULL))
     ORDER BY parcela, id FOR UPDATE
  LOOP
    -- valor igual ao já pago deixaria a conta quitada sem data de pagamento
    IF p_mud ? 'valor' AND v_a.valor_pago > 0 AND (p_mud ->> 'valor')::bigint <= v_a.valor_pago THEN
      RAISE EXCEPTION 'VALOR_MENOR_QUE_PAGO: o valor precisa ser maior que o já pago' USING ERRCODE = '23514';
    END IF;
    UPDATE lancamento SET
      descricao  = CASE WHEN p_mud ? 'descricao'
                        THEN btrim(p_mud ->> 'descricao') || CASE WHEN v_a.grupo_id IS NULL THEN '' ELSE format(' (%s/%s)', v_a.parcela, v_a.parcelas) END
                        ELSE descricao END,
      valor      = CASE WHEN p_mud ? 'valor' THEN (p_mud ->> 'valor')::bigint ELSE valor END,
      vencimento = CASE WHEN p_mud ? 'vencimento'
                        THEN ((p_mud ->> 'vencimento')::date + make_interval(months => coalesce(v_a.parcela - v_l.parcela, 0)))::date
                        ELSE vencimento END,
      pessoa_id  = CASE WHEN p_mud ? 'pessoa_id' THEN (p_mud ->> 'pessoa_id')::uuid ELSE pessoa_id END,
      categoria  = CASE WHEN p_mud ? 'categoria' THEN nullif(btrim(p_mud ->> 'categoria'), '') ELSE categoria END,
      natureza   = CASE WHEN p_mud ? 'natureza' THEN p_mud ->> 'natureza' ELSE natureza END,
      observacao = CASE WHEN p_mud ? 'observacao' THEN nullif(btrim(p_mud ->> 'observacao'), '') ELSE observacao END
     WHERE empresa_id = v_empresa AND id = v_a.id
     RETURNING * INTO v_d;
    SELECT jsonb_object_agg(k, to_jsonb(v_a) -> k), jsonb_object_agg(k, to_jsonb(v_d) -> k)
      INTO v_antes, v_depois FROM jsonb_object_keys(p_mud) k;
    INSERT INTO auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
    VALUES (v_empresa, usuario_atual(), 'editar', 'lancamento', v_a.id::text, jsonb_build_object('antes', v_antes, 'depois', v_depois));
    v_n := v_n + 1;
  END LOOP;
  RETURN v_n;
END
$$;
REVOKE ALL ON FUNCTION editar_lancamento(uuid, jsonb, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION editar_lancamento(uuid, jsonb, boolean) TO gestorcell_app;

-- Cancelar passa a valer também para a conta importada do sistema anterior.
CREATE OR REPLACE FUNCTION cancelar_lancamento(p_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa uuid := exigir_empresa();
  v_l       lancamento%ROWTYPE;
BEGIN
  SELECT * INTO v_l FROM lancamento WHERE empresa_id = v_empresa AND id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'LANCAMENTO_NAO_ENCONTRADO: conta não encontrada' USING ERRCODE = '23503';
  END IF;
  IF v_l.origem NOT IN ('manual', 'migracao') THEN
    RAISE EXCEPTION 'LANCAMENTO_AUTOMATICO: esta conta veio de uma venda ou entrada; cancele por lá' USING ERRCODE = '23514';
  END IF;
  IF v_l.valor_pago > 0 OR v_l.cancelado_em IS NOT NULL THEN
    RAISE EXCEPTION 'LANCAMENTO_COM_BAIXA: só cancela conta sem baixa' USING ERRCODE = '23514';
  END IF;
  UPDATE lancamento SET cancelado_em = now() WHERE empresa_id = v_empresa AND id = p_id;
  INSERT INTO auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
  VALUES (v_empresa, usuario_atual(), 'cancelar', 'lancamento', p_id::text, jsonb_build_object('descricao', v_l.descricao, 'valor', v_l.valor));
END
$$;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0060_editar_conta') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
