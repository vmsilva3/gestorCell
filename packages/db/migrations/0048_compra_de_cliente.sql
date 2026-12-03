-- 0048 · Compra de aparelho usado de um cliente, pela Entrada (fora de uma
-- venda). Vira uma entrada do tipo "cliente", ligada a quem vendeu (com CPF,
-- que vai no termo). Cada aparelho passa pelo mesmo checklist da troca (sem
-- conta iCloud/Google desvinculada, o banco recusa) e o pagamento sai do
-- caixa aberto, em dinheiro ou Pix (movimento "compra").
-- Desfazer: só com o mesmo caixa aberto e os aparelhos parados no estoque
-- (em revisão ou disponíveis); o dinheiro volta ao caixa ("compra_desfeita")
-- e os aparelhos são baixados. Fica registrado em compra_desfeita (só inclusão).
-- Só acrescenta: tipos novos, coluna que aceita nulo e tabelas novas; o
-- código no ar continua funcionando.

ALTER TABLE entrada DROP CONSTRAINT entrada_tipo_check;
ALTER TABLE entrada ADD CONSTRAINT entrada_tipo_check CHECK (tipo IN ('compra', 'troca', 'ajuste', 'cliente'));
ALTER TABLE entrada
  ADD COLUMN cliente_id uuid,
  ADD CONSTRAINT entrada_cliente_fk FOREIGN KEY (empresa_id, cliente_id) REFERENCES pessoa (empresa_id, id),
  ADD CONSTRAINT entrada_cliente_completa CHECK (tipo <> 'cliente' OR cliente_id IS NOT NULL);
CREATE INDEX entrada_cliente ON entrada (empresa_id, cliente_id) WHERE cliente_id IS NOT NULL;

ALTER TABLE caixa_movimento DROP CONSTRAINT caixa_movimento_tipo_check;
ALTER TABLE caixa_movimento ADD CONSTRAINT caixa_movimento_tipo_check
  CHECK (tipo IN ('abertura', 'suprimento', 'sangria', 'venda', 'estorno', 'sinal', 'recebimento', 'compra', 'compra_desfeita'));
ALTER TABLE caixa_movimento ADD CONSTRAINT caixa_movimento_compra_forma
  CHECK (tipo NOT IN ('compra', 'compra_desfeita') OR forma IN ('dinheiro', 'pix'));

-- Checklist da avaliação de cada aparelho comprado (mesmo da troca).
CREATE TABLE compra_cliente_item (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  empresa_id  uuid NOT NULL REFERENCES empresa (id),
  entrada_id  uuid NOT NULL,
  item_id     uuid NOT NULL,
  checklist   jsonb NOT NULL CHECK (jsonb_typeof(checklist) = 'object' AND length(checklist::text) <= 2000),
  FOREIGN KEY (empresa_id, entrada_id) REFERENCES entrada (empresa_id, id),
  FOREIGN KEY (empresa_id, item_id) REFERENCES item_serializado (empresa_id, id),
  UNIQUE (item_id),
  CONSTRAINT compra_cliente_item_conta_desvinculada CHECK (checklist ->> 'conta' = 'true')
);
CREATE INDEX compra_cliente_item_entrada ON compra_cliente_item (empresa_id, entrada_id);

-- Compra desfeita: uma linha por entrada, só inclusão.
CREATE TABLE compra_desfeita (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  empresa_id  uuid NOT NULL REFERENCES empresa (id),
  entrada_id  uuid NOT NULL,
  motivo      text NOT NULL CHECK (length(btrim(motivo)) BETWEEN 1 AND 300),
  usuario_id  uuid DEFAULT usuario_atual(),
  criado_em   timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (empresa_id, entrada_id) REFERENCES entrada (empresa_id, id),
  FOREIGN KEY (empresa_id, usuario_id) REFERENCES usuario (empresa_id, id),
  UNIQUE (empresa_id, entrada_id)
);

ALTER TABLE compra_cliente_item ENABLE ROW LEVEL SECURITY;
ALTER TABLE compra_cliente_item FORCE ROW LEVEL SECURITY;
CREATE POLICY compra_cliente_item_da_empresa ON compra_cliente_item
  USING (empresa_id = empresa_atual()) WITH CHECK (empresa_id = empresa_atual());
ALTER TABLE compra_desfeita ENABLE ROW LEVEL SECURITY;
ALTER TABLE compra_desfeita FORCE ROW LEVEL SECURITY;
CREATE POLICY compra_desfeita_da_empresa ON compra_desfeita
  USING (empresa_id = empresa_atual()) WITH CHECK (empresa_id = empresa_atual());
GRANT SELECT ON compra_cliente_item, compra_desfeita TO gestorcell_app;
GRANT INSERT (empresa_id, entrada_id, item_id, checklist) ON compra_cliente_item TO gestorcell_app;
GRANT INSERT (empresa_id, entrada_id, motivo) ON compra_desfeita TO gestorcell_app;

-- p = { loja_id, cliente_id, cpf, forma: 'dinheiro'|'pix', data, total, observacao?, status_inicial?,
--       itens: [{ modelo_id, imei1?, imei2?, serial?, condicao, bateria?, custo, preco?, checklist: { conta: true, ... } }] }
-- Entrada, aparelhos, checklist e saída do caixa aberto da loja, numa transação.
-- O banco confere o total, o CPF e a conta desvinculada de cada aparelho.
CREATE FUNCTION registrar_compra_cliente(p jsonb) RETURNS jsonb
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa uuid := exigir_empresa();
  v_loja    uuid := (p ->> 'loja_id')::uuid;
  v_status  text := coalesce(p ->> 'status_inicial', 'em_revisao');
  v_total   bigint := (p ->> 'total')::bigint;
  v_forma   text := p ->> 'forma';
  v_cpf     text := p ->> 'cpf';
  v_cliente pessoa%ROWTYPE;
  v_outro   text;
  v_caixa   uuid;
  v_soma    bigint;
  v_qtd     integer;
  v_entrada uuid;
  v_numero  bigint;
  v_i       jsonb;
  v_item    uuid;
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
  IF v_total IS NULL OR v_total <= 0 THEN
    RAISE EXCEPTION 'COMPRA_SEM_VALOR: informe quanto a loja paga pelo aparelho' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p -> 'itens') AS i(x)
              WHERE jsonb_typeof(x -> 'checklist') IS DISTINCT FROM 'object' OR (x -> 'checklist' ->> 'conta') IS DISTINCT FROM 'true') THEN
    RAISE EXCEPTION 'COMPRA_BLOQUEADA: sem iCloud ou conta Google desvinculada a loja não compra o aparelho' USING ERRCODE = '23514';
  END IF;

  -- quem vende: cliente da empresa, com CPF (vai no termo)
  IF v_cpf IS NULL OR v_cpf !~ '^\d{11}$' THEN
    RAISE EXCEPTION 'COMPRA_SEM_CPF: informe o CPF de quem vende o aparelho; ele vai no termo' USING ERRCODE = '23514';
  END IF;
  SELECT * INTO v_cliente FROM pessoa
   WHERE empresa_id = v_empresa AND id = (p ->> 'cliente_id')::uuid AND eh_cliente FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'CLIENTE_NAO_ENCONTRADO: escolha ou cadastre quem está vendendo o aparelho' USING ERRCODE = '23503';
  END IF;
  IF v_cliente.documento IS NOT NULL AND v_cliente.documento <> v_cpf THEN
    RAISE EXCEPTION 'CPF_DIFERENTE: o cadastro de % tem outro CPF; confira o número ou corrija o cadastro do cliente', v_cliente.nome USING ERRCODE = '23514';
  END IF;
  IF v_cliente.documento IS NULL THEN
    SELECT nome INTO v_outro FROM pessoa WHERE empresa_id = v_empresa AND documento = v_cpf AND id <> v_cliente.id LIMIT 1;
    IF v_outro IS NOT NULL THEN
      RAISE EXCEPTION 'CPF_DE_OUTRO_CLIENTE: este CPF já está no cadastro de %; escolha esse cliente ou confira o número', v_outro USING ERRCODE = '23505';
    END IF;
    UPDATE pessoa SET documento = v_cpf WHERE empresa_id = v_empresa AND id = v_cliente.id;
  END IF;

  -- caixa aberto da loja (travado para não fechar no meio da compra)
  SELECT id INTO v_caixa FROM caixa
   WHERE empresa_id = v_empresa AND loja_id = v_loja AND status = 'aberto' LIMIT 1 FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'CAIXA_FECHADO: abra o caixa antes de comprar; o pagamento ao cliente sai dele' USING ERRCODE = '23514';
  END IF;

  SELECT count(*), coalesce(sum(custo), 0) INTO v_qtd, v_soma
    FROM jsonb_to_recordset(p -> 'itens') AS i(custo bigint);
  IF v_soma <> v_total THEN
    RAISE EXCEPTION 'TOTAL_NAO_CONFERE: itens % <> total %', v_soma, v_total USING ERRCODE = '22023';
  END IF;

  v_numero := proximo_numero('entrada');
  INSERT INTO entrada (empresa_id, loja_id, numero, tipo, cliente_id, data, custos_extras, total, observacao, usuario_id)
  VALUES (v_empresa, v_loja, v_numero, 'cliente', v_cliente.id, (p ->> 'data')::date, 0, v_total, p ->> 'observacao', usuario_atual())
  RETURNING id INTO v_entrada;

  FOR v_i IN SELECT x FROM jsonb_array_elements(p -> 'itens') AS i(x) LOOP
    INSERT INTO item_serializado (empresa_id, loja_id, modelo_id, entrada_id, imei1, imei2, serial, condicao,
                                  bateria, custo, custo_extra, preco, status)
    VALUES (v_empresa, v_loja, v_i ->> 'modelo_id', v_entrada, v_i ->> 'imei1', v_i ->> 'imei2', v_i ->> 'serial', v_i ->> 'condicao',
            (v_i ->> 'bateria')::smallint, (v_i ->> 'custo')::bigint, 0, (v_i ->> 'preco')::bigint, v_status)
    RETURNING id INTO v_item;
    INSERT INTO compra_cliente_item (empresa_id, entrada_id, item_id, checklist)
    VALUES (v_empresa, v_entrada, v_item, v_i -> 'checklist');
  END LOOP;

  INSERT INTO caixa_movimento (empresa_id, caixa_id, tipo, forma, valor, descricao, origem_id)
  VALUES (v_empresa, v_caixa, 'compra', v_forma, v_total,
          left(format('EN %s · %s', lpad(v_numero::text, 6, '0'), v_cliente.nome), 200), v_entrada);

  INSERT INTO auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
  VALUES (v_empresa, usuario_atual(), 'criar', 'entrada', v_entrada::text,
          jsonb_build_object('numero', v_numero, 'itens', v_qtd, 'total', v_total, 'tipo', 'cliente', 'forma', v_forma));

  RETURN jsonb_build_object('entrada_id', v_entrada, 'numero', v_numero, 'itens', v_qtd);
END
$$;
REVOKE ALL ON FUNCTION registrar_compra_cliente(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION registrar_compra_cliente(jsonb) TO gestorcell_app;

-- Desfaz a compra: o dinheiro volta ao mesmo caixa (ainda aberto) e os
-- aparelhos (em revisão ou disponíveis) são baixados com o motivo.
CREATE FUNCTION desfazer_compra_cliente(p_entrada uuid, p_motivo text) RETURNS jsonb
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa uuid := exigir_empresa();
  v_motivo  text := btrim(coalesce(p_motivo, ''));
  v_en      entrada%ROWTYPE;
  v_mov     caixa_movimento%ROWTYPE;
  v_qtd     integer;
BEGIN
  IF v_motivo = '' OR length(v_motivo) > 300 THEN
    RAISE EXCEPTION 'MOTIVO_OBRIGATORIO: diga por que a compra está sendo desfeita (até 300 letras)' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_en FROM entrada WHERE empresa_id = v_empresa AND id = p_entrada AND tipo = 'cliente' FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'COMPRA_NAO_ENCONTRADA: compra de cliente não encontrada' USING ERRCODE = '23503';
  END IF;
  IF EXISTS (SELECT 1 FROM compra_desfeita WHERE empresa_id = v_empresa AND entrada_id = p_entrada) THEN
    RAISE EXCEPTION 'COMPRA_JA_DESFEITA: esta compra já foi desfeita' USING ERRCODE = '23514';
  END IF;
  SELECT m.* INTO v_mov FROM caixa_movimento m
   WHERE m.empresa_id = v_empresa AND m.origem_id = p_entrada AND m.tipo = 'compra' LIMIT 1;
  PERFORM 1 FROM caixa WHERE empresa_id = v_empresa AND id = v_mov.caixa_id AND status = 'aberto' FOR SHARE;
  IF v_mov.id IS NULL OR NOT FOUND THEN
    RAISE EXCEPTION 'CAIXA_JA_FECHADO: o caixa em que a compra foi paga já foi fechado; acerte com uma baixa do aparelho e um suprimento no caixa' USING ERRCODE = '23514';
  END IF;
  PERFORM 1 FROM item_serializado WHERE empresa_id = v_empresa AND entrada_id = p_entrada FOR UPDATE;
  IF EXISTS (SELECT 1 FROM item_serializado WHERE empresa_id = v_empresa AND entrada_id = p_entrada
              AND status NOT IN ('em_revisao', 'disponivel')) THEN
    RAISE EXCEPTION 'COMPRA_COM_APARELHO_MOVIDO: algum aparelho desta compra já foi vendido, reservado, mandado para conserto ou baixado' USING ERRCODE = '23514';
  END IF;

  UPDATE item_serializado SET status = 'baixado', motivo_baixa = left('Compra desfeita: ' || v_motivo, 300)
   WHERE empresa_id = v_empresa AND entrada_id = p_entrada;
  GET DIAGNOSTICS v_qtd = ROW_COUNT;

  INSERT INTO caixa_movimento (empresa_id, caixa_id, tipo, forma, valor, descricao, origem_id)
  VALUES (v_empresa, v_mov.caixa_id, 'compra_desfeita', v_mov.forma, v_mov.valor,
          left(format('EN %s · %s', lpad(v_en.numero::text, 6, '0'), v_motivo), 200), p_entrada);
  INSERT INTO compra_desfeita (empresa_id, entrada_id, motivo) VALUES (v_empresa, p_entrada, v_motivo);
  INSERT INTO auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
  VALUES (v_empresa, usuario_atual(), 'desfazer_compra', 'entrada', p_entrada::text,
          jsonb_build_object('numero', v_en.numero, 'itens', v_qtd, 'valor', v_mov.valor, 'motivo', v_motivo));
  RETURN jsonb_build_object('entrada_id', p_entrada, 'numero', v_en.numero, 'itens', v_qtd, 'valor', v_mov.valor);
END
$$;
REVOKE ALL ON FUNCTION desfazer_compra_cliente(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION desfazer_compra_cliente(uuid, text) TO gestorcell_app;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0048_compra_de_cliente') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
