-- 0046 · Compra de aparelho usado de um cliente, pela Entrada (fora de uma
-- venda). Vira uma entrada do tipo "cliente", ligada a quem vendeu (com CPF,
-- que vai no termo), só com a conta (iCloud/Google) desvinculada, e o
-- pagamento sai do caixa aberto em dinheiro ou Pix (movimento "compra").
-- Só acrescenta: tipos novos e colunas que aceitam nulo; o código no ar
-- continua funcionando.

DO $$
DECLARE c text;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint
            WHERE conrelid = 'entrada'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%ajuste%' LOOP
    EXECUTE format('ALTER TABLE entrada DROP CONSTRAINT %I', c);
  END LOOP;
  FOR c IN SELECT conname FROM pg_constraint
            WHERE conrelid = 'caixa_movimento'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%recebimento%' LOOP
    EXECUTE format('ALTER TABLE caixa_movimento DROP CONSTRAINT %I', c);
  END LOOP;
END
$$;

ALTER TABLE entrada ADD CONSTRAINT entrada_tipo_check CHECK (tipo IN ('compra', 'troca', 'ajuste', 'cliente'));
ALTER TABLE entrada
  ADD COLUMN cliente_id uuid,
  ADD COLUMN conta_desvinculada boolean,
  ADD CONSTRAINT entrada_cliente_fk FOREIGN KEY (empresa_id, cliente_id) REFERENCES pessoa (empresa_id, id),
  ADD CONSTRAINT entrada_cliente_completa CHECK (tipo <> 'cliente' OR (cliente_id IS NOT NULL AND conta_desvinculada IS TRUE));
CREATE INDEX entrada_cliente ON entrada (empresa_id, cliente_id) WHERE cliente_id IS NOT NULL;

ALTER TABLE caixa_movimento ADD CONSTRAINT caixa_movimento_tipo_check
  CHECK (tipo IN ('abertura', 'suprimento', 'sangria', 'venda', 'estorno', 'sinal', 'recebimento', 'compra'));
ALTER TABLE caixa_movimento ADD CONSTRAINT caixa_movimento_compra_forma
  CHECK (tipo <> 'compra' OR forma IN ('dinheiro', 'pix'));

-- p = { loja_id, caixa_id, cliente_id, forma: 'dinheiro'|'pix', conta_desvinculada: true,
--       data, total, observacao?, status_inicial?,
--       itens: [{ modelo_id, imei1?, imei2?, serial?, condicao, bateria?, custo, preco? }] }
-- Entrada + aparelhos + saída do caixa, numa transação. O banco confere o total.
CREATE FUNCTION registrar_compra_cliente(p jsonb) RETURNS jsonb
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa uuid := exigir_empresa();
  v_status  text := coalesce(p ->> 'status_inicial', 'em_revisao');
  v_total   bigint := (p ->> 'total')::bigint;
  v_forma   text := p ->> 'forma';
  v_cliente pessoa%ROWTYPE;
  v_soma    bigint;
  v_qtd     integer;
  v_entrada uuid;
  v_numero  bigint;
BEGIN
  IF jsonb_typeof(p -> 'itens') <> 'array' OR jsonb_array_length(p -> 'itens') = 0 THEN
    RAISE EXCEPTION 'ENTRADA_VAZIA: adicione pelo menos um aparelho' USING ERRCODE = '22023';
  END IF;
  IF v_status NOT IN ('disponivel', 'em_revisao') THEN
    RAISE EXCEPTION 'STATUS_INICIAL_INVALIDO' USING ERRCODE = '22023';
  END IF;
  IF v_forma IS NULL OR v_forma NOT IN ('dinheiro', 'pix') THEN
    RAISE EXCEPTION 'COMPRA_FORMA: pague o cliente em dinheiro ou Pix, pelo caixa' USING ERRCODE = '22023';
  END IF;
  IF coalesce((p ->> 'conta_desvinculada')::boolean, false) IS NOT TRUE THEN
    RAISE EXCEPTION 'CONTA_VINCULADA: confirme que o aparelho está desvinculado do iCloud ou da conta Google antes de comprar' USING ERRCODE = '23514';
  END IF;
  IF v_total IS NULL OR v_total <= 0 THEN
    RAISE EXCEPTION 'COMPRA_SEM_VALOR: informe quanto a loja paga pelo aparelho' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_cliente FROM pessoa WHERE id = (p ->> 'cliente_id')::uuid AND eh_cliente;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'CLIENTE_NAO_ENCONTRADO: escolha ou cadastre quem está vendendo o aparelho' USING ERRCODE = '23503';
  END IF;
  IF v_cliente.documento IS NULL OR length(v_cliente.documento) <> 11 THEN
    RAISE EXCEPTION 'COMPRA_SEM_CPF: informe o CPF de quem vende o aparelho; ele vai no termo' USING ERRCODE = '23514';
  END IF;

  -- caixa aberto da loja (travado para não fechar no meio da compra)
  PERFORM 1 FROM caixa WHERE empresa_id = v_empresa AND id = (p ->> 'caixa_id')::uuid
     AND loja_id = (p ->> 'loja_id')::uuid AND status = 'aberto' FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'CAIXA_FECHADO: abra o caixa antes de comprar; o pagamento ao cliente sai dele' USING ERRCODE = '23514';
  END IF;

  SELECT count(*), coalesce(sum(custo), 0) INTO v_qtd, v_soma
    FROM jsonb_to_recordset(p -> 'itens') AS i(custo bigint);
  IF v_soma <> v_total THEN
    RAISE EXCEPTION 'TOTAL_NAO_CONFERE: itens % <> total %', v_soma, v_total USING ERRCODE = '22023';
  END IF;

  v_numero := proximo_numero('entrada');
  INSERT INTO entrada (empresa_id, loja_id, numero, tipo, cliente_id, conta_desvinculada, data, custos_extras, total, observacao, usuario_id)
  VALUES (v_empresa, (p ->> 'loja_id')::uuid, v_numero, 'cliente', v_cliente.id, true,
          (p ->> 'data')::date, 0, v_total, p ->> 'observacao', usuario_atual())
  RETURNING id INTO v_entrada;

  INSERT INTO item_serializado (empresa_id, loja_id, modelo_id, entrada_id, imei1, imei2, serial, condicao,
                                bateria, custo, custo_extra, preco, status)
  SELECT v_empresa, (p ->> 'loja_id')::uuid, i.modelo_id, v_entrada, i.imei1, i.imei2, i.serial, i.condicao,
         i.bateria, i.custo, 0, i.preco, v_status
    FROM jsonb_to_recordset(p -> 'itens') AS i(modelo_id text, imei1 text, imei2 text, serial text, condicao text,
                                              bateria smallint, custo bigint, preco bigint);

  INSERT INTO caixa_movimento (empresa_id, caixa_id, tipo, forma, valor, descricao, origem_id)
  VALUES (v_empresa, (p ->> 'caixa_id')::uuid, 'compra', v_forma, v_total,
          left(format('Compra de aparelho · EN %s · %s', lpad(v_numero::text, 6, '0'), v_cliente.nome), 200), v_entrada);

  INSERT INTO auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
  VALUES (v_empresa, usuario_atual(), 'criar', 'entrada', v_entrada::text,
          jsonb_build_object('numero', v_numero, 'itens', v_qtd, 'total', v_total, 'tipo', 'cliente', 'forma', v_forma));

  RETURN jsonb_build_object('entrada_id', v_entrada, 'numero', v_numero, 'itens', v_qtd);
END
$$;
REVOKE ALL ON FUNCTION registrar_compra_cliente(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION registrar_compra_cliente(jsonb) TO gestorcell_app;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0046_compra_de_cliente') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
