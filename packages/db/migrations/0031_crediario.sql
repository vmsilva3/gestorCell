-- 0031 · Crediário: forma de pagamento da venda que vira parcelas mensais a
-- receber do cliente, dentro do limite dele (pessoa.limite_crediario). Não
-- passa pelo caixa. Multa e juros da parcela atrasada são configuráveis e
-- calculados no core; a loja recebe a parcela pela baixa (com a conta).
-- Cancelar a venda cancela as parcelas, se nenhuma foi paga.

ALTER TABLE pessoa ADD COLUMN limite_crediario bigint CHECK (limite_crediario >= 0);
ALTER TABLE lancamento ADD COLUMN crediario boolean NOT NULL DEFAULT false;
CREATE INDEX lancamento_crediario ON lancamento (empresa_id, pessoa_id, vencimento) WHERE crediario AND pago_em IS NULL AND cancelado_em IS NULL;

ALTER TABLE empresa
  ADD COLUMN crediario_multa_bps     integer NOT NULL DEFAULT 200 CHECK (crediario_multa_bps BETWEEN 0 AND 200),
  ADD COLUMN crediario_juros_mes_bps integer NOT NULL DEFAULT 100 CHECK (crediario_juros_mes_bps BETWEEN 0 AND 1000);
GRANT UPDATE (crediario_multa_bps, crediario_juros_mes_bps) ON empresa TO gestorcell_app;

ALTER TABLE venda_pagamento DROP CONSTRAINT venda_pagamento_forma_check;
ALTER TABLE venda_pagamento ADD CONSTRAINT venda_pagamento_forma_check
  CHECK (forma IN ('dinheiro', 'pix', 'debito', 'credito', 'troca', 'sinal', 'crediario'));
-- parcelas: no crédito e agora no crediário
DO $$
DECLARE c text;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint
            WHERE conrelid = 'venda_pagamento'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%parcelas = 1%' LOOP
    EXECUTE format('ALTER TABLE venda_pagamento DROP CONSTRAINT %I', c);
  END LOOP;
END
$$;
ALTER TABLE venda_pagamento ADD CONSTRAINT venda_pagamento_parcelas_forma CHECK (forma IN ('credito', 'crediario') OR parcelas = 1);

-- Crediário na venda (registrar_venda com a forma "crediario").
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
  v_venc     date;
  v_limite   bigint;
  v_devendo  bigint;
  v_base     bigint;
  v_grupo    uuid;
  v_n        integer;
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
    ELSIF nullif(v_i ->> 'produto_id', '') IS NULL THEN
      -- linha de serviço (sem estoque): só na entrega da OS (entregar_os liga a marca, rodando como dono)
      IF current_setting('gestorcell.faturando_os', true) IS DISTINCT FROM 'on' OR current_user = session_user THEN
        RAISE EXCEPTION 'PRODUTO_NAO_ENCONTRADO: um produto da venda não existe ou foi desativado' USING ERRCODE = '23503';
      END IF;
      v_custo := 0;
      v_desc := left(btrim(coalesce(v_i ->> 'descricao', '')), 200);
      IF v_desc = '' THEN RAISE EXCEPTION 'SERVICO_SEM_DESCRICAO: serviço sem descrição' USING ERRCODE = '22023'; END IF;
      INSERT INTO venda_item (empresa_id, venda_id, descricao, quantidade, preco_unitario, desconto, total, custo_unitario, garantia_fim)
      VALUES (v_empresa, v_venda, v_desc, v_qtd, (v_i ->> 'preco_unitario')::bigint,
              (v_i ->> 'desconto')::bigint, (v_i ->> 'total')::bigint, 0, (v_i ->> 'garantia_fim')::date);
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
    -- sinal pago antes (já entrou no caixa quando a loja registrou): só na entrega da OS
    IF v_pg ->> 'forma' = 'sinal' THEN
      IF current_setting('gestorcell.faturando_os', true) IS DISTINCT FROM 'on' OR current_user = session_user THEN
        RAISE EXCEPTION 'PAGAMENTO_INVALIDO: sinal só entra na entrega da OS' USING ERRCODE = '22023';
      END IF;
      INSERT INTO venda_pagamento (empresa_id, venda_id, forma, valor, parcelas, taxa_bps, taxa, liquido, previsao)
      VALUES (v_empresa, v_venda, 'sinal', (v_pg ->> 'valor')::bigint, 1, 0, 0, (v_pg ->> 'valor')::bigint, v_hoje);
      v_pago := v_pago + (v_pg ->> 'valor')::bigint;
      CONTINUE;
    END IF;
    -- crediário: parcelas mensais a receber do cliente, dentro do limite; não passa pelo caixa
    IF v_pg ->> 'forma' = 'crediario' THEN
      v_qtd := coalesce((v_pg ->> 'parcelas')::integer, 1);
      v_venc := (v_pg ->> 'vencimento')::date;
      IF nullif(p ->> 'cliente_id', '') IS NULL THEN
        RAISE EXCEPTION 'CREDIARIO_SEM_CLIENTE: escolha o cliente do crediário' USING ERRCODE = '22023';
      END IF;
      IF v_qtd < 1 OR v_qtd > 24 THEN
        RAISE EXCEPTION 'PARCELAS_INVALIDAS: crediário de 1 a 24 parcelas' USING ERRCODE = '22023';
      END IF;
      IF v_venc IS NULL OR v_venc < v_hoje THEN
        RAISE EXCEPTION 'CREDIARIO_VENCIMENTO: o primeiro vencimento não pode ser antes de hoje' USING ERRCODE = '22023';
      END IF;
      SELECT limite_crediario INTO v_limite FROM pessoa WHERE empresa_id = v_empresa AND id = (p ->> 'cliente_id')::uuid FOR UPDATE;
      SELECT coalesce(sum(valor - valor_pago), 0) INTO v_devendo FROM lancamento
       WHERE empresa_id = v_empresa AND pessoa_id = (p ->> 'cliente_id')::uuid AND crediario AND pago_em IS NULL AND cancelado_em IS NULL;
      IF v_limite IS NULL THEN
        RAISE EXCEPTION 'CREDIARIO_SEM_LIMITE: este cliente não tem limite de crediário; defina em Financeiro › Crediário' USING ERRCODE = '23514';
      END IF;
      IF v_devendo + (v_pg ->> 'valor')::bigint > v_limite THEN
        RAISE EXCEPTION 'CREDIARIO_LIMITE: passa do limite do cliente; disponível R$ %',
          replace(to_char(greatest(v_limite - v_devendo, 0) / 100.0, 'FM999999990.00'), '.', ',') USING ERRCODE = '23514';
      END IF;
      INSERT INTO venda_pagamento (empresa_id, venda_id, forma, valor, parcelas, taxa_bps, taxa, liquido, previsao)
      VALUES (v_empresa, v_venda, 'crediario', (v_pg ->> 'valor')::bigint, v_qtd, 0, 0, (v_pg ->> 'valor')::bigint, v_venc);
      v_base := (v_pg ->> 'valor')::bigint / v_qtd;
      IF v_base <= 0 THEN
        RAISE EXCEPTION 'PARCELAS_INVALIDAS: valor pequeno demais para tantas parcelas' USING ERRCODE = '22023';
      END IF;
      v_grupo := gen_random_uuid();
      FOR v_n IN 1..v_qtd LOOP
        INSERT INTO lancamento (empresa_id, tipo, descricao, pessoa_id, valor, vencimento, origem, origem_id, categoria, natureza,
                                grupo_id, parcela, parcelas, crediario)
        VALUES (v_empresa, 'receber', format('%s · Crediário %s/%s', v_rotulo, v_n, v_qtd), (p ->> 'cliente_id')::uuid,
                v_base + CASE WHEN v_n = 1 THEN (v_pg ->> 'valor')::bigint - v_base * v_qtd ELSE 0 END,
                (v_venc + make_interval(months => v_n - 1))::date, 'venda', v_venda, 'Crediário', 'variavel', v_grupo, v_n, v_qtd, true);
      END LOOP;
      v_pago := v_pago + (v_pg ->> 'valor')::bigint;
      CONTINUE;
    END IF;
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

-- Cancelar venda com crediário: sem estorno no caixa (não entrou); recusa se já recebeu parcela.
CREATE OR REPLACE FUNCTION cancelar_venda(p_venda uuid, p_motivo text) RETURNS jsonb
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
  -- parcela do crediário já recebida: devolver é outra conversa (o dinheiro já entrou)
  IF EXISTS (SELECT 1 FROM lancamento WHERE empresa_id = v_empresa AND origem = 'venda' AND origem_id = p_venda AND crediario AND valor_pago > 0) THEN
    RAISE EXCEPTION 'CREDIARIO_COM_PAGAMENTO: o cliente já pagou parcela deste crediário; não dá para cancelar a venda' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (SELECT 1 FROM venda_pagamento WHERE empresa_id = v_empresa AND venda_id = p_venda AND forma NOT IN ('troca', 'crediario', 'sinal')) THEN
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

  FOR v_pg IN SELECT * FROM venda_pagamento WHERE empresa_id = v_empresa AND venda_id = p_venda AND forma NOT IN ('troca', 'crediario', 'sinal') LOOP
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

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0031_crediario') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
