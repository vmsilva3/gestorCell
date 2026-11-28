-- 0021 · Troca na venda: o aparelho do cliente entra como parte do
-- pagamento (forma "troca"). Vira uma entrada do tipo troca, fica "Em
-- revisão" com custo igual ao valor pago por ele, e o checklist da
-- avaliação fica guardado. Sem conta (iCloud/Google) desvinculada, o banco
-- recusa. O recibo mostra a troca e o termo de responsabilidade.

ALTER TABLE venda_pagamento DROP CONSTRAINT venda_pagamento_forma_check;
ALTER TABLE venda_pagamento ADD CONSTRAINT venda_pagamento_forma_check
  CHECK (forma IN ('dinheiro', 'pix', 'debito', 'credito', 'troca'));

CREATE TABLE venda_troca (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  empresa_id  uuid NOT NULL REFERENCES empresa (id),
  venda_id    uuid NOT NULL,
  item_id     uuid NOT NULL,
  valor       bigint NOT NULL CHECK (valor > 0),
  checklist   jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(checklist) = 'object' AND length(checklist::text) <= 2000),
  observacao  text CHECK (length(observacao) <= 300),
  FOREIGN KEY (empresa_id, venda_id) REFERENCES venda (empresa_id, id),
  FOREIGN KEY (empresa_id, item_id) REFERENCES item_serializado (empresa_id, id),
  UNIQUE (item_id)
);
CREATE INDEX venda_troca_venda ON venda_troca (empresa_id, venda_id);
CREATE INDEX venda_troca_item ON venda_troca (empresa_id, item_id);

ALTER TABLE venda_troca ENABLE ROW LEVEL SECURITY;
ALTER TABLE venda_troca FORCE ROW LEVEL SECURITY;
CREATE POLICY venda_troca_da_empresa ON venda_troca
  USING (empresa_id = empresa_atual()) WITH CHECK (empresa_id = empresa_atual());
GRANT SELECT ON venda_troca TO gestorcell_app;
GRANT INSERT (empresa_id, venda_id, item_id, valor, checklist, observacao) ON venda_troca TO gestorcell_app;

-- p ganha: trocas: [{ modelo_id, imei1? | serial?, condicao, bateria?, valor, checklist: { conta, ... }, observacao? }]
CREATE OR REPLACE FUNCTION registrar_venda(p jsonb) RETURNS jsonb
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa  uuid := exigir_empresa();
  v_hoje     date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_venda    uuid;
  v_numero   bigint;
  v_rotulo   text;
  v_i        jsonb;
  v_pg       jsonb;
  v_desc     text;
  v_custo    bigint;
  v_status   text;
  v_qtd      integer;
  v_sub      bigint := 0;
  v_desconto bigint := 0;
  v_total    bigint := 0;
  v_pago     bigint := 0;
  v_taxas    bigint := 0;
  v_custos   bigint := 0;
  v_bps      integer;
  v_taxa     bigint;
  v_prazo    integer;
  v_maq      record;
  v_t        jsonb;
  v_entrada  uuid;
  v_item     uuid;
  v_trocas   bigint := 0;
  v_qtd_t    integer := 0;
BEGIN
  IF jsonb_typeof(p -> 'itens') <> 'array' OR jsonb_array_length(p -> 'itens') = 0 THEN
    RAISE EXCEPTION 'VENDA_VAZIA: adicione pelo menos um item à venda' USING ERRCODE = '22023';
  END IF;
  IF coalesce(jsonb_array_length(CASE WHEN jsonb_typeof(p -> 'pagamentos') = 'array' THEN p -> 'pagamentos' END), 0)
     + coalesce(jsonb_array_length(CASE WHEN jsonb_typeof(p -> 'trocas') = 'array' THEN p -> 'trocas' END), 0) = 0 THEN
    RAISE EXCEPTION 'VENDA_SEM_PAGAMENTO: informe como o cliente pagou' USING ERRCODE = '22023';
  END IF;
  -- caixa aberto da loja (travado para não fechar no meio da venda)
  PERFORM 1 FROM caixa WHERE empresa_id = v_empresa AND id = (p ->> 'caixa_id')::uuid
     AND loja_id = (p ->> 'loja_id')::uuid AND status = 'aberto' FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'CAIXA_FECHADO: abra o caixa antes de vender' USING ERRCODE = '23514';
  END IF;

  v_numero := proximo_numero('venda');
  v_rotulo := 'Venda VD ' || lpad(v_numero::text, 6, '0');
  INSERT INTO venda (empresa_id, loja_id, numero, cliente_id, caixa_id, subtotal, desconto, total, observacao)
  VALUES (v_empresa, (p ->> 'loja_id')::uuid, v_numero, (p ->> 'cliente_id')::uuid, (p ->> 'caixa_id')::uuid,
          (p ->> 'subtotal')::bigint, (p ->> 'desconto')::bigint, (p ->> 'total')::bigint, nullif(btrim(p ->> 'observacao'), ''))
  RETURNING id INTO v_venda;

  FOR v_i IN SELECT * FROM jsonb_array_elements(p -> 'itens') LOOP
    v_qtd := (v_i ->> 'quantidade')::integer;
    IF v_i ? 'item_id' AND v_i ->> 'item_id' IS NOT NULL THEN
      SELECT i.custo + i.custo_extra, i.status,
             m.nome || coalesce(' ' || CASE WHEN m.capacidade_gb >= 1024 THEN (m.capacidade_gb / 1024) || ' TB' ELSE m.capacidade_gb || ' GB' END, '')
                    || coalesce(' ' || m.cor, '') || coalesce(' · IMEI ' || i.imei1, ' · série ' || i.serial, '')
        INTO v_custo, v_status, v_desc
        FROM item_serializado i JOIN modelo m ON m.id = i.modelo_id
       WHERE i.empresa_id = v_empresa AND i.id = (v_i ->> 'item_id')::uuid FOR UPDATE OF i;
      IF NOT FOUND THEN RAISE EXCEPTION 'APARELHO_NAO_ENCONTRADO: um aparelho da venda não existe mais' USING ERRCODE = '23503'; END IF;
      IF v_status NOT IN ('disponivel', 'reservado') THEN
        RAISE EXCEPTION 'APARELHO_INDISPONIVEL: % está como "%"; tire da venda', v_desc, v_status USING ERRCODE = '23514';
      END IF;
      INSERT INTO venda_item (empresa_id, venda_id, item_id, descricao, quantidade, preco_unitario, desconto, total, custo_unitario, garantia_fim)
      VALUES (v_empresa, v_venda, (v_i ->> 'item_id')::uuid, v_desc, v_qtd, (v_i ->> 'preco_unitario')::bigint,
              (v_i ->> 'desconto')::bigint, (v_i ->> 'total')::bigint, v_custo, (v_i ->> 'garantia_fim')::date);
      UPDATE item_serializado SET status = 'vendido', garantia_fim = (v_i ->> 'garantia_fim')::date
       WHERE empresa_id = v_empresa AND id = (v_i ->> 'item_id')::uuid;
    ELSE
      SELECT custo_medio, nome INTO v_custo, v_desc FROM produto
       WHERE empresa_id = v_empresa AND id = (v_i ->> 'produto_id')::uuid AND ativo;
      IF NOT FOUND THEN RAISE EXCEPTION 'PRODUTO_NAO_ENCONTRADO: um produto da venda não existe ou foi desativado' USING ERRCODE = '23503'; END IF;
      INSERT INTO venda_item (empresa_id, venda_id, produto_id, descricao, quantidade, preco_unitario, desconto, total, custo_unitario, garantia_fim)
      VALUES (v_empresa, v_venda, (v_i ->> 'produto_id')::uuid, v_desc, v_qtd, (v_i ->> 'preco_unitario')::bigint,
              (v_i ->> 'desconto')::bigint, (v_i ->> 'total')::bigint, v_custo, (v_i ->> 'garantia_fim')::date);
      -- o gatilho do produto recusa saldo negativo (SALDO_INSUFICIENTE)
      INSERT INTO produto_movimento (empresa_id, loja_id, produto_id, tipo, quantidade, motivo)
      VALUES (v_empresa, (p ->> 'loja_id')::uuid, (v_i ->> 'produto_id')::uuid, 'venda', -v_qtd, v_rotulo);
    END IF;
    v_sub := v_sub + (v_i ->> 'preco_unitario')::bigint * v_qtd;
    v_desconto := v_desconto + (v_i ->> 'desconto')::bigint;
    v_total := v_total + (v_i ->> 'total')::bigint;
    v_custos := v_custos + v_custo * v_qtd;
  END LOOP;

  IF v_sub <> (p ->> 'subtotal')::bigint OR v_desconto <> (p ->> 'desconto')::bigint OR v_total <> (p ->> 'total')::bigint THEN
    RAISE EXCEPTION 'TOTAL_NAO_CONFERE: itens somam % - % = %, venda diz % - % = %',
      v_sub, v_desconto, v_total, p ->> 'subtotal', p ->> 'desconto', p ->> 'total' USING ERRCODE = '22023';
  END IF;

  -- Troca: o aparelho do cliente entra pela entrada do tipo troca, em revisão,
  -- com custo igual ao valor pago por ele, e vira um pagamento da venda.
  IF jsonb_typeof(p -> 'trocas') = 'array' AND jsonb_array_length(p -> 'trocas') > 0 THEN
    IF nullif(p ->> 'cliente_id', '') IS NULL THEN
      RAISE EXCEPTION 'TROCA_SEM_CLIENTE: informe o cliente para registrar a troca e o termo' USING ERRCODE = '22023';
    END IF;
    SELECT coalesce(sum((t ->> 'valor')::bigint), 0), count(*) INTO v_trocas, v_qtd_t FROM jsonb_array_elements(p -> 'trocas') t;
    INSERT INTO entrada (empresa_id, loja_id, numero, tipo, fornecedor_id, data, custos_extras, total, observacao, usuario_id)
    VALUES (v_empresa, (p ->> 'loja_id')::uuid, proximo_numero('entrada'), 'troca', (p ->> 'cliente_id')::uuid, v_hoje, 0, v_trocas,
            'Troca na ' || v_rotulo, usuario_atual())
    RETURNING id INTO v_entrada;
    FOR v_t IN SELECT * FROM jsonb_array_elements(p -> 'trocas') LOOP
      IF coalesce((v_t #>> '{checklist,conta}')::boolean, false) IS NOT TRUE THEN
        RAISE EXCEPTION 'TROCA_BLOQUEADA: aparelho com conta vinculada não entra na troca' USING ERRCODE = '22023';
      END IF;
      IF coalesce((v_t ->> 'valor')::bigint, 0) <= 0 THEN
        RAISE EXCEPTION 'TROCA_SEM_VALOR: informe o valor do aparelho da troca' USING ERRCODE = '22023';
      END IF;
      INSERT INTO item_serializado (empresa_id, loja_id, modelo_id, entrada_id, imei1, serial, condicao, bateria, custo, custo_extra, status, observacao)
      VALUES (v_empresa, (p ->> 'loja_id')::uuid, v_t ->> 'modelo_id', v_entrada, nullif(v_t ->> 'imei1', ''), nullif(v_t ->> 'serial', ''),
              v_t ->> 'condicao', (v_t ->> 'bateria')::smallint, (v_t ->> 'valor')::bigint, 0, 'em_revisao',
              left('Troca na ' || v_rotulo || coalesce(' · ' || nullif(btrim(v_t ->> 'observacao'), ''), ''), 500))
      RETURNING id INTO v_item;
      INSERT INTO venda_troca (empresa_id, venda_id, item_id, valor, checklist, observacao)
      VALUES (v_empresa, v_venda, v_item, (v_t ->> 'valor')::bigint, coalesce(v_t -> 'checklist', '{}'), nullif(btrim(v_t ->> 'observacao'), ''));
      INSERT INTO venda_pagamento (empresa_id, venda_id, forma, valor, parcelas, taxa_bps, taxa, liquido, previsao)
      VALUES (v_empresa, v_venda, 'troca', (v_t ->> 'valor')::bigint, 1, 0, 0, (v_t ->> 'valor')::bigint, v_hoje);
    END LOOP;
    v_pago := v_trocas;
  END IF;

  FOR v_pg IN SELECT * FROM jsonb_array_elements(coalesce(p -> 'pagamentos', '[]')) LOOP
    v_bps := 0; v_taxa := 0; v_prazo := 0;
    IF v_pg ->> 'forma' = 'troca' THEN
      RAISE EXCEPTION 'PAGAMENTO_INVALIDO: a troca vai na lista de trocas, não nos pagamentos' USING ERRCODE = '22023';
    END IF;
    IF v_pg ->> 'forma' IN ('debito', 'credito') THEN
      SELECT * INTO v_maq FROM maquininha WHERE empresa_id = v_empresa AND id = (v_pg ->> 'maquininha_id')::uuid;
      IF NOT FOUND THEN RAISE EXCEPTION 'MAQUININHA_NAO_ENCONTRADA: escolha a maquininha do cartão' USING ERRCODE = '23503'; END IF;
      IF v_pg ->> 'forma' = 'debito' THEN
        v_bps := v_maq.debito_bps; v_prazo := v_maq.prazo_debito_dias;
      ELSE
        v_bps := v_maq.credito_bps[coalesce((v_pg ->> 'parcelas')::integer, 1)];
        v_prazo := v_maq.prazo_credito_dias;
        IF v_bps IS NULL THEN
          RAISE EXCEPTION 'PARCELAS_SEM_TAXA: a maquininha % não parcela em %x', v_maq.nome, v_pg ->> 'parcelas' USING ERRCODE = '22023';
        END IF;
      END IF;
      -- mesma conta do core (percentualDe): arredonda metade para cima
      v_taxa := ((v_pg ->> 'valor')::bigint * v_bps * 2 + 10000) / 20000;
      IF coalesce((v_pg ->> 'taxa')::bigint, -1) <> v_taxa OR coalesce((v_pg ->> 'taxa_bps')::integer, -1) <> v_bps THEN
        RAISE EXCEPTION 'TAXA_NAO_CONFERE: a taxa da maquininha mudou; confira o pagamento' USING ERRCODE = '22023';
      END IF;
    END IF;
    INSERT INTO venda_pagamento (empresa_id, venda_id, forma, valor, parcelas, maquininha_id, taxa_bps, taxa, liquido, previsao)
    VALUES (v_empresa, v_venda, v_pg ->> 'forma', (v_pg ->> 'valor')::bigint, coalesce((v_pg ->> 'parcelas')::smallint, 1),
            (v_pg ->> 'maquininha_id')::uuid, v_bps, v_taxa, (v_pg ->> 'valor')::bigint - v_taxa, v_hoje + v_prazo);
    INSERT INTO caixa_movimento (empresa_id, caixa_id, tipo, forma, valor, descricao, origem_id)
    VALUES (v_empresa, (p ->> 'caixa_id')::uuid, 'venda', v_pg ->> 'forma', (v_pg ->> 'valor')::bigint, v_rotulo, v_venda);
    IF v_pg ->> 'forma' IN ('debito', 'credito') THEN
      INSERT INTO lancamento (empresa_id, tipo, descricao, pessoa_id, valor, vencimento, origem, origem_id)
      VALUES (v_empresa, 'receber',
              format('%s · %s%s · %s', v_rotulo, CASE WHEN v_pg ->> 'forma' = 'debito' THEN 'Débito' ELSE 'Crédito' END,
                     CASE WHEN coalesce((v_pg ->> 'parcelas')::integer, 1) > 1 THEN ' ' || (v_pg ->> 'parcelas') || 'x' ELSE '' END, v_maq.nome),
              (p ->> 'cliente_id')::uuid, (v_pg ->> 'valor')::bigint - v_taxa, v_hoje + v_prazo, 'venda', v_venda);
    END IF;
    v_pago := v_pago + (v_pg ->> 'valor')::bigint;
    v_taxas := v_taxas + v_taxa;
  END LOOP;

  IF v_pago <> v_total THEN
    RAISE EXCEPTION 'PAGAMENTO_NAO_CONFERE: pagamentos somam %, a venda é %', v_pago, v_total USING ERRCODE = '22023';
  END IF;

  UPDATE venda SET taxas = v_taxas, custo = v_custos WHERE id = v_venda;
  INSERT INTO auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
  VALUES (v_empresa, usuario_atual(), 'criar', 'venda', v_venda::text,
          jsonb_build_object('numero', v_numero, 'total', v_total, 'itens', jsonb_array_length(p -> 'itens'), 'trocas', v_qtd_t));
  RETURN jsonb_build_object('venda_id', v_venda, 'numero', v_numero);
END
$$;

CREATE OR REPLACE FUNCTION recibo_publico(p_token text) RETURNS jsonb
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa uuid;
  v_venda   uuid;
  v_r       jsonb;
BEGIN
  IF p_token IS NULL OR p_token !~ '^[A-Za-z0-9_-]{32,64}$' THEN
    RETURN NULL;
  END IF;
  PERFORM set_config('app.recibo_token', p_token, true);
  SELECT empresa_id, id INTO v_empresa, v_venda FROM venda WHERE recibo_token = p_token;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  PERFORM set_config('app.empresa_id', v_empresa::text, true);
  SELECT jsonb_build_object(
    'loja', jsonb_build_object('nome', e.nome, 'cnpj', e.cnpj, 'endereco', e.endereco, 'whatsapp', e.whatsapp, 'termo', e.termo_garantia),
    'numero', v.numero,
    'status', v.status,
    'quando', to_char(v.criado_em AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI'),
    'cliente', c.nome,
    'cliente_documento', c.documento,
    'vendedor', u.nome,
    'subtotal', v.subtotal, 'desconto', v.desconto, 'total', v.total,
    'itens', (SELECT coalesce(jsonb_agg(jsonb_build_object('descricao', i.descricao, 'quantidade', i.quantidade,
                'preco', i.preco_unitario, 'desconto', i.desconto, 'total', i.total,
                'garantia', to_char(i.garantia_fim, 'DD/MM/YYYY')) ORDER BY i.id), '[]')
                FROM venda_item i WHERE i.venda_id = v.id),
    'trocas', (SELECT coalesce(jsonb_agg(jsonb_build_object('descricao',
                m.nome || coalesce(' ' || CASE WHEN m.capacidade_gb >= 1024 THEN (m.capacidade_gb / 1024) || ' TB' ELSE m.capacidade_gb || ' GB' END, '') || coalesce(' ' || m.cor, ''),
                'identificacao', coalesce('IMEI ' || i.imei1, 'Série ' || i.serial), 'valor', t.valor) ORDER BY t.id), '[]')
                FROM venda_troca t JOIN item_serializado i ON i.empresa_id = t.empresa_id AND i.id = t.item_id JOIN modelo m ON m.id = i.modelo_id
               WHERE t.venda_id = v.id),
    'pagamentos', (SELECT coalesce(jsonb_agg(jsonb_build_object('forma', p.forma, 'valor', p.valor, 'parcelas', p.parcelas) ORDER BY p.id), '[]')
                FROM venda_pagamento p WHERE p.venda_id = v.id))
    INTO v_r
    FROM venda v
    JOIN empresa e ON e.id = v.empresa_id
    LEFT JOIN pessoa c ON c.empresa_id = v.empresa_id AND c.id = v.cliente_id
    LEFT JOIN usuario u ON u.empresa_id = v.empresa_id AND u.id = v.vendedor_id
   WHERE v.id = v_venda;
  PERFORM set_config('app.empresa_id', '', true);
  PERFORM set_config('app.recibo_token', '', true);
  RETURN v_r;
END
$$;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0021_troca') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
