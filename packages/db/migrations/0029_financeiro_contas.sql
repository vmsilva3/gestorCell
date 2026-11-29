-- 0029 · Contas a pagar e a receber: lançamento manual (único, parcelado ou
-- recorrente), categoria do plano de contas simples (fixa ou variável) e
-- baixa parcial. As baixas ficam numa tabela somente de inclusão; a conta
-- fica paga quando a soma das baixas chega ao valor.

ALTER TABLE lancamento
  ADD COLUMN categoria   text CHECK (length(btrim(categoria)) BETWEEN 1 AND 60),
  ADD COLUMN natureza    text CHECK (natureza IN ('fixa', 'variavel')),
  ADD COLUMN grupo_id    uuid,
  ADD COLUMN parcela     smallint CHECK (parcela BETWEEN 1 AND 48),
  ADD COLUMN parcelas    smallint CHECK (parcelas BETWEEN 1 AND 48),
  ADD COLUMN observacao  text CHECK (length(observacao) <= 300),
  ADD COLUMN valor_pago  bigint NOT NULL DEFAULT 0,
  ADD COLUMN criado_por  uuid DEFAULT usuario_atual(),
  ADD CONSTRAINT lancamento_criado_por_fk FOREIGN KEY (empresa_id, criado_por) REFERENCES usuario (empresa_id, id);

-- o que já estava pago antes desta migração fica com o valor todo pago
UPDATE lancamento SET valor_pago = valor WHERE pago_em IS NOT NULL;

-- quem grava a conta já paga (entrada paga na hora) não precisa saber do valor pago
CREATE FUNCTION lancamento_valor_pago() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.pago_em IS NOT NULL AND NEW.valor_pago = 0 THEN
    NEW.valor_pago := NEW.valor;
  END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION lancamento_valor_pago() FROM PUBLIC;
CREATE TRIGGER lancamento_pago_inteiro BEFORE INSERT ON lancamento FOR EACH ROW EXECUTE FUNCTION lancamento_valor_pago();

ALTER TABLE lancamento
  ADD CONSTRAINT lancamento_valor_pago_faixa CHECK (valor_pago BETWEEN 0 AND valor),
  ADD CONSTRAINT lancamento_pago_completo CHECK ((pago_em IS NOT NULL) = (valor_pago = valor)),
  ADD CONSTRAINT lancamento_parcela_de CHECK ((parcela IS NULL) = (parcelas IS NULL) AND (parcela IS NULL OR parcela <= parcelas));
CREATE INDEX lancamento_grupo ON lancamento (empresa_id, grupo_id) WHERE grupo_id IS NOT NULL;
CREATE INDEX lancamento_criado_por ON lancamento (empresa_id, criado_por) WHERE criado_por IS NOT NULL;
CREATE INDEX lancamento_vencimento ON lancamento (empresa_id, vencimento);

CREATE TABLE lancamento_baixa (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  empresa_id     uuid NOT NULL REFERENCES empresa (id),
  lancamento_id  uuid NOT NULL,
  valor          bigint NOT NULL CHECK (valor > 0),
  data           date NOT NULL,
  observacao     text CHECK (length(observacao) <= 300),
  usuario_id     uuid DEFAULT usuario_atual(),
  criado_em      timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (empresa_id, lancamento_id) REFERENCES lancamento (empresa_id, id),
  FOREIGN KEY (empresa_id, usuario_id) REFERENCES usuario (empresa_id, id)
);
CREATE INDEX lancamento_baixa_lancamento ON lancamento_baixa (empresa_id, lancamento_id, criado_em);
CREATE INDEX lancamento_baixa_usuario ON lancamento_baixa (empresa_id, usuario_id);
CREATE TRIGGER lancamento_baixa_somente_inclusao BEFORE UPDATE OR DELETE ON lancamento_baixa
  FOR EACH ROW EXECUTE FUNCTION bloquear_alteracao();
ALTER TABLE lancamento_baixa ENABLE ROW LEVEL SECURITY;
ALTER TABLE lancamento_baixa FORCE ROW LEVEL SECURITY;
CREATE POLICY lancamento_baixa_da_empresa ON lancamento_baixa
  USING (empresa_id = empresa_atual()) WITH CHECK (empresa_id = empresa_atual());
GRANT SELECT ON lancamento_baixa TO gestorcell_app;

-- Baixa (total ou parcial): registra e atualiza o valor pago da conta.
CREATE FUNCTION baixar_lancamento(p_id uuid, p_valor bigint, p_data date, p_obs text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa uuid := exigir_empresa();
  v_l       lancamento%ROWTYPE;
  v_pago    bigint;
BEGIN
  SELECT * INTO v_l FROM lancamento WHERE empresa_id = v_empresa AND id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'LANCAMENTO_NAO_ENCONTRADO: conta não encontrada' USING ERRCODE = '23503';
  END IF;
  IF v_l.cancelado_em IS NOT NULL THEN
    RAISE EXCEPTION 'LANCAMENTO_CANCELADO: esta conta foi cancelada' USING ERRCODE = '23514';
  END IF;
  IF v_l.pago_em IS NOT NULL THEN
    RAISE EXCEPTION 'LANCAMENTO_PAGO: esta conta já está paga' USING ERRCODE = '23514';
  END IF;
  IF p_valor IS NULL OR p_valor <= 0 OR p_valor > v_l.valor - v_l.valor_pago THEN
    RAISE EXCEPTION 'BAIXA_INVALIDA: a baixa precisa ser maior que zero e até o que falta (%)', v_l.valor - v_l.valor_pago USING ERRCODE = '22023';
  END IF;
  IF p_data IS NULL OR p_data > (now() AT TIME ZONE 'America/Sao_Paulo')::date THEN
    RAISE EXCEPTION 'BAIXA_DATA: a data da baixa não pode ser no futuro' USING ERRCODE = '22023';
  END IF;
  INSERT INTO lancamento_baixa (empresa_id, lancamento_id, valor, data, observacao)
  VALUES (v_empresa, p_id, p_valor, p_data, nullif(left(btrim(coalesce(p_obs, '')), 300), ''));
  v_pago := v_l.valor_pago + p_valor;
  UPDATE lancamento SET valor_pago = v_pago, pago_em = CASE WHEN v_pago = v_l.valor THEN p_data END
   WHERE empresa_id = v_empresa AND id = p_id;
  INSERT INTO auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
  VALUES (v_empresa, usuario_atual(), 'baixar', 'lancamento', p_id::text, jsonb_build_object('valor', p_valor, 'data', p_data));
  RETURN jsonb_build_object('valor_pago', v_pago, 'quitado', v_pago = v_l.valor);
END
$$;
REVOKE ALL ON FUNCTION baixar_lancamento(uuid, bigint, date, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION baixar_lancamento(uuid, bigint, date, text) TO gestorcell_app;

-- Cancela uma conta lançada à mão que ainda não teve baixa.
CREATE FUNCTION cancelar_lancamento(p_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa uuid := exigir_empresa();
  v_l       lancamento%ROWTYPE;
BEGIN
  SELECT * INTO v_l FROM lancamento WHERE empresa_id = v_empresa AND id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'LANCAMENTO_NAO_ENCONTRADO: conta não encontrada' USING ERRCODE = '23503';
  END IF;
  IF v_l.origem <> 'manual' THEN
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
REVOKE ALL ON FUNCTION cancelar_lancamento(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION cancelar_lancamento(uuid) TO gestorcell_app;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0029_financeiro_contas') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
