-- 0068 · Custos da venda: brinde e frete que a loja paga (24/12/2026).
-- Baixam o lucro da venda (e a comissão sobre o lucro) sem mudar o total
-- cobrado nem o recibo. O valor entra em venda.custo, então relatórios, Início,
-- comissão e "Quanto sobrou" já descontam. O custo pode ficar ligado a uma
-- conta a pagar: a parte ligada a uma venda concluída não conta de novo como
-- despesa do mês. Venda cancelada solta a conta, que volta a ser despesa.
-- Só acrescenta: o código no ar não usa a tabela nem as funções.

CREATE TABLE venda_custo (
  id             uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  empresa_id     uuid NOT NULL REFERENCES empresa (id),
  venda_id       uuid NOT NULL,
  tipo           text NOT NULL CHECK (tipo IN ('brinde', 'frete', 'outro')),
  descricao      text NOT NULL CHECK (length(btrim(descricao)) BETWEEN 2 AND 60),
  valor          bigint NOT NULL CHECK (valor BETWEEN 1 AND 100000000),
  lancamento_id  uuid,
  criado_por     uuid DEFAULT usuario_atual(),
  criado_em      timestamptz NOT NULL DEFAULT now(),
  -- remover não apaga: a linha fica, com quem tirou e quando
  removido_por   uuid,
  removido_em    timestamptz,
  UNIQUE (empresa_id, id),
  FOREIGN KEY (empresa_id, venda_id) REFERENCES venda (empresa_id, id),
  FOREIGN KEY (empresa_id, lancamento_id) REFERENCES lancamento (empresa_id, id),
  FOREIGN KEY (empresa_id, criado_por) REFERENCES usuario (empresa_id, id),
  FOREIGN KEY (empresa_id, removido_por) REFERENCES usuario (empresa_id, id)
);
CREATE INDEX venda_custo_venda ON venda_custo (empresa_id, venda_id);
CREATE INDEX venda_custo_lancamento ON venda_custo (empresa_id, lancamento_id) WHERE lancamento_id IS NOT NULL;
CREATE INDEX venda_custo_criado_por ON venda_custo (empresa_id, criado_por);
CREATE INDEX venda_custo_removido_por ON venda_custo (empresa_id, removido_por) WHERE removido_por IS NOT NULL;

ALTER TABLE venda_custo ENABLE ROW LEVEL SECURITY;
ALTER TABLE venda_custo FORCE ROW LEVEL SECURITY;
CREATE POLICY venda_custo_da_empresa ON venda_custo
  USING (empresa_id = empresa_atual()) WITH CHECK (empresa_id = empresa_atual());
-- a aplicação só lê; quem grava são as funções abaixo
GRANT SELECT ON venda_custo TO gestorcell_app;

-- Lança o custo numa venda concluída, na mesma transação da venda ou depois.
-- p_lancamento liga a uma conta a pagar já lançada; p_criar_vencimento cria a
-- conta com esse vencimento; os dois nulos, o custo fica sem conta.
CREATE FUNCTION adicionar_custo_venda(p_venda uuid, p_tipo text, p_descricao text, p_valor bigint, p_lancamento uuid, p_criar_vencimento date) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa uuid := exigir_empresa();
  v_v       venda%ROWTYPE;
  v_l       lancamento%ROWTYPE;
  v_livre   bigint;
  v_conta   uuid := p_lancamento;
  v_desc    text := btrim(coalesce(p_descricao, ''));
  v_id      uuid;
BEGIN
  IF p_tipo IS NULL OR p_tipo NOT IN ('brinde', 'frete', 'outro') THEN
    RAISE EXCEPTION 'CUSTO_TIPO: escolha se o custo é brinde, frete ou outro' USING ERRCODE = '22023';
  END IF;
  IF length(v_desc) NOT BETWEEN 2 AND 60 THEN
    RAISE EXCEPTION 'CUSTO_DESCRICAO: escreva o que é o custo (2 a 60 letras)' USING ERRCODE = '22023';
  END IF;
  IF p_valor IS NULL OR p_valor NOT BETWEEN 1 AND 100000000 THEN
    RAISE EXCEPTION 'CUSTO_VALOR: informe um valor maior que zero' USING ERRCODE = '22023';
  END IF;
  IF p_lancamento IS NOT NULL AND p_criar_vencimento IS NOT NULL THEN
    RAISE EXCEPTION 'CUSTO_CONTA: escolha uma conta já lançada ou crie uma, não os dois' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_v FROM venda WHERE empresa_id = v_empresa AND id = p_venda FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'VENDA_NAO_ENCONTRADA: venda não encontrada' USING ERRCODE = '23503';
  END IF;
  IF v_v.status <> 'concluida' THEN
    RAISE EXCEPTION 'VENDA_JA_CANCELADA: esta venda foi cancelada; não dá para mudar os custos' USING ERRCODE = '23514';
  END IF;
  IF (SELECT count(*) FROM venda_custo WHERE empresa_id = v_empresa AND venda_id = p_venda AND removido_em IS NULL) >= 20 THEN
    RAISE EXCEPTION 'CUSTOS_DEMAIS: lance até 20 custos por venda' USING ERRCODE = '23514';
  END IF;

  IF p_lancamento IS NOT NULL THEN
    SELECT * INTO v_l FROM lancamento WHERE empresa_id = v_empresa AND id = p_lancamento FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'LANCAMENTO_NAO_ENCONTRADO: conta não encontrada' USING ERRCODE = '23503';
    END IF;
    -- compra de estoque já vira custo quando o item é vendido
    IF v_l.tipo <> 'pagar' OR v_l.origem NOT IN ('manual', 'migracao') OR v_l.exemplo THEN
      RAISE EXCEPTION 'CUSTO_CONTA_INVALIDA: escolha uma conta a pagar lançada na loja' USING ERRCODE = '23514';
    END IF;
    IF v_l.cancelado_em IS NOT NULL THEN
      RAISE EXCEPTION 'LANCAMENTO_CANCELADO: esta conta foi cancelada' USING ERRCODE = '23514';
    END IF;
    SELECT v_l.valor - coalesce(sum(c.valor), 0) INTO v_livre
      FROM venda_custo c JOIN venda v ON v.empresa_id = c.empresa_id AND v.id = c.venda_id AND v.status = 'concluida'
     WHERE c.empresa_id = v_empresa AND c.lancamento_id = p_lancamento AND c.removido_em IS NULL;
    IF p_valor > v_livre THEN
      RAISE EXCEPTION 'CUSTO_MAIOR_QUE_CONTA: o custo passa do valor que sobra nesta conta' USING ERRCODE = '23514';
    END IF;
  ELSIF p_criar_vencimento IS NOT NULL THEN
    INSERT INTO lancamento (empresa_id, tipo, descricao, valor, vencimento, origem, categoria, natureza)
    VALUES (v_empresa, 'pagar', v_desc || ' (VD ' || lpad(v_v.numero::text, 6, '0') || ')', p_valor, p_criar_vencimento, 'manual',
            CASE p_tipo WHEN 'frete' THEN 'Frete' ELSE 'Outras despesas' END, 'variavel')
    RETURNING id INTO v_conta;
    INSERT INTO auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
    VALUES (v_empresa, usuario_atual(), 'criar', 'lancamento', v_conta::text, jsonb_build_object('tipo', 'pagar', 'descricao', v_desc, 'valor', p_valor, 'venda', v_v.numero));
  END IF;

  INSERT INTO venda_custo (empresa_id, venda_id, tipo, descricao, valor, lancamento_id)
  VALUES (v_empresa, p_venda, p_tipo, v_desc, p_valor, v_conta) RETURNING id INTO v_id;
  UPDATE venda SET custo = custo + p_valor WHERE empresa_id = v_empresa AND id = p_venda;
  INSERT INTO auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
  VALUES (v_empresa, usuario_atual(), 'custo_adicionar', 'venda', p_venda::text,
          jsonb_build_object('custo', v_id, 'tipo', p_tipo, 'descricao', v_desc, 'valor', p_valor, 'conta', v_conta));
  RETURN v_id;
END
$$;
REVOKE ALL ON FUNCTION adicionar_custo_venda(uuid, text, text, bigint, uuid, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION adicionar_custo_venda(uuid, text, text, bigint, uuid, date) TO gestorcell_app;

-- Tira o custo da venda. A conta a pagar continua e volta a contar como despesa.
CREATE FUNCTION remover_custo_venda(p_venda uuid, p_custo uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa uuid := exigir_empresa();
  v_status  text;
  v_c       venda_custo%ROWTYPE;
BEGIN
  SELECT status INTO v_status FROM venda WHERE empresa_id = v_empresa AND id = p_venda FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'VENDA_NAO_ENCONTRADA: venda não encontrada' USING ERRCODE = '23503';
  END IF;
  IF v_status <> 'concluida' THEN
    RAISE EXCEPTION 'VENDA_JA_CANCELADA: esta venda foi cancelada; não dá para mudar os custos' USING ERRCODE = '23514';
  END IF;
  UPDATE venda_custo SET removido_em = now(), removido_por = usuario_atual()
   WHERE empresa_id = v_empresa AND venda_id = p_venda AND id = p_custo AND removido_em IS NULL
   RETURNING * INTO v_c;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'CUSTO_NAO_ENCONTRADO: este custo já foi removido; atualize a página' USING ERRCODE = '23503';
  END IF;
  UPDATE venda SET custo = custo - v_c.valor WHERE empresa_id = v_empresa AND id = p_venda;
  INSERT INTO auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
  VALUES (v_empresa, usuario_atual(), 'custo_remover', 'venda', p_venda::text,
          jsonb_build_object('custo', v_c.id, 'tipo', v_c.tipo, 'descricao', v_c.descricao, 'valor', v_c.valor, 'conta', v_c.lancamento_id));
END
$$;
REVOKE ALL ON FUNCTION remover_custo_venda(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION remover_custo_venda(uuid, uuid) TO gestorcell_app;

-- Conta ligada a uma venda não pode ser cancelada nem ficar menor que o custo
-- ligado: o lucro da venda descontaria um dinheiro que não saiu.
CREATE FUNCTION lancamento_custo_ligado() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  v_ligado bigint;
  v_numero bigint;
BEGIN
  SELECT sum(c.valor), min(v.numero) INTO v_ligado, v_numero
    FROM venda_custo c JOIN venda v ON v.empresa_id = c.empresa_id AND v.id = c.venda_id AND v.status = 'concluida'
   WHERE c.empresa_id = NEW.empresa_id AND c.lancamento_id = NEW.id AND c.removido_em IS NULL;
  IF v_ligado IS NULL THEN
    RETURN NEW;
  END IF;
  IF NEW.cancelado_em IS NOT NULL THEN
    RAISE EXCEPTION 'CONTA_LIGADA_A_VENDA: esta conta é custo da VD %; remova o custo na venda antes de cancelar', lpad(v_numero::text, 6, '0') USING ERRCODE = '23514';
  END IF;
  IF NEW.valor < v_ligado THEN
    RAISE EXCEPTION 'CONTA_LIGADA_A_VENDA: esta conta é custo da VD %; o valor não pode ser menor que o lançado na venda', lpad(v_numero::text, 6, '0') USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION lancamento_custo_ligado() FROM PUBLIC;
CREATE TRIGGER lancamento_custo_ligado BEFORE UPDATE OF valor, cancelado_em ON lancamento FOR EACH ROW
  WHEN (NEW.valor < OLD.valor OR (NEW.cancelado_em IS NOT NULL AND OLD.cancelado_em IS NULL))
  EXECUTE FUNCTION lancamento_custo_ligado();

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0068_custos_da_venda') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
