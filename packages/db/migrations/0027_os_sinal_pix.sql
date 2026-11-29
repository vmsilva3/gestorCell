-- 0027 · Pix do sinal: chave Pix da loja e percentual do sinal; o link do
-- cliente mostra o sinal com o Pix copia e cola. A loja registra o sinal
-- recebido (entra no caixa) ou devolve (estorno); na entrega, o sinal abate
-- do total como pagamento já feito (não entra de novo no caixa).

ALTER TABLE empresa
  ADD COLUMN pix_chave  text CHECK (length(pix_chave) BETWEEN 5 AND 77),
  ADD COLUMN pix_nome   text CHECK (length(pix_nome) <= 25),
  ADD COLUMN pix_cidade text CHECK (length(pix_cidade) <= 15),
  ADD COLUMN sinal_bps  integer NOT NULL DEFAULT 0 CHECK (sinal_bps BETWEEN 0 AND 10000);
GRANT UPDATE (pix_chave, pix_nome, pix_cidade, sinal_bps) ON empresa TO gestorcell_app;

ALTER TABLE os
  ADD COLUMN sinal_valor bigint CHECK (sinal_valor > 0),
  ADD COLUMN sinal_forma text CHECK (sinal_forma IN ('dinheiro', 'pix')),
  ADD COLUMN sinal_em    timestamptz,
  ADD CONSTRAINT os_sinal_completo CHECK ((sinal_valor IS NULL) = (sinal_forma IS NULL) AND (sinal_valor IS NULL) = (sinal_em IS NULL));

ALTER TABLE caixa_movimento DROP CONSTRAINT caixa_movimento_tipo_check;
ALTER TABLE caixa_movimento ADD CONSTRAINT caixa_movimento_tipo_check
  CHECK (tipo IN ('abertura', 'suprimento', 'sangria', 'venda', 'estorno', 'sinal'));
ALTER TABLE venda_pagamento DROP CONSTRAINT venda_pagamento_forma_check;
ALTER TABLE venda_pagamento ADD CONSTRAINT venda_pagamento_forma_check
  CHECK (forma IN ('dinheiro', 'pix', 'debito', 'credito', 'troca', 'sinal'));

-- Sinal recebido pela loja (dinheiro ou Pix conferido): entra no caixa aberto.
CREATE FUNCTION registrar_sinal_os(p_os uuid, p_valor bigint, p_forma text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa uuid := exigir_empresa();
  v_o       os%ROWTYPE;
  v_caixa   uuid;
BEGIN
  SELECT * INTO v_o FROM os WHERE empresa_id = v_empresa AND id = p_os FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'OS_NAO_ENCONTRADA: OS não encontrada' USING ERRCODE = '23503';
  END IF;
  IF v_o.status IN ('entregue', 'sem_conserto') THEN
    RAISE EXCEPTION 'SINAL_FORA_DE_HORA: esta OS não recebe mais sinal' USING ERRCODE = '23514';
  END IF;
  IF v_o.sinal_valor IS NOT NULL THEN
    RAISE EXCEPTION 'SINAL_JA_REGISTRADO: esta OS já tem sinal; devolva antes de registrar outro' USING ERRCODE = '23514';
  END IF;
  IF v_o.orcamento_total IS NULL OR v_o.orcamento_enviado_em IS NULL THEN
    RAISE EXCEPTION 'SINAL_SEM_ORCAMENTO: envie o orçamento antes de receber o sinal' USING ERRCODE = '23514';
  END IF;
  IF p_valor IS NULL OR p_valor <= 0 OR p_valor > v_o.orcamento_total THEN
    RAISE EXCEPTION 'SINAL_INVALIDO: o sinal precisa ser maior que zero e até o valor do orçamento' USING ERRCODE = '22023';
  END IF;
  IF p_forma NOT IN ('dinheiro', 'pix') THEN
    RAISE EXCEPTION 'SINAL_INVALIDO: sinal em dinheiro ou Pix' USING ERRCODE = '22023';
  END IF;
  SELECT id INTO v_caixa FROM caixa WHERE empresa_id = v_empresa AND loja_id = v_o.loja_id AND status = 'aberto' FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'CAIXA_FECHADO: abra o caixa para registrar o sinal' USING ERRCODE = '23514';
  END IF;
  INSERT INTO caixa_movimento (empresa_id, caixa_id, tipo, forma, valor, descricao, origem_id)
  VALUES (v_empresa, v_caixa, 'sinal', p_forma, p_valor, 'Sinal da OS ' || lpad(v_o.numero::text, 6, '0'), p_os);
  UPDATE os SET sinal_valor = p_valor, sinal_forma = p_forma, sinal_em = now() WHERE empresa_id = v_empresa AND id = p_os;
  INSERT INTO os_historico (empresa_id, os_id, nota)
  VALUES (v_empresa, p_os, 'Sinal recebido: R$ ' || replace(to_char(p_valor / 100.0, 'FM999999990.00'), '.', ',')
                           || CASE p_forma WHEN 'pix' THEN ' (Pix)' ELSE ' (dinheiro)' END);
  INSERT INTO auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
  VALUES (v_empresa, usuario_atual(), 'sinal', 'os', p_os::text, jsonb_build_object('valor', p_valor, 'forma', p_forma));
END
$$;
REVOKE ALL ON FUNCTION registrar_sinal_os(uuid, bigint, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION registrar_sinal_os(uuid, bigint, text) TO gestorcell_app;

-- Devolve o sinal ao cliente (desistiu ou sem conserto): estorno no caixa aberto.
CREATE FUNCTION devolver_sinal_os(p_os uuid, p_motivo text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa uuid := exigir_empresa();
  v_o       os%ROWTYPE;
  v_caixa   uuid;
  v_motivo  text := left(btrim(coalesce(p_motivo, '')), 300);
BEGIN
  IF v_motivo = '' THEN
    RAISE EXCEPTION 'MOTIVO_OBRIGATORIO: diga por que o sinal foi devolvido' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_o FROM os WHERE empresa_id = v_empresa AND id = p_os FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'OS_NAO_ENCONTRADA: OS não encontrada' USING ERRCODE = '23503';
  END IF;
  IF v_o.sinal_valor IS NULL OR v_o.status = 'entregue' THEN
    RAISE EXCEPTION 'SINAL_INEXISTENTE: esta OS não tem sinal para devolver' USING ERRCODE = '23514';
  END IF;
  SELECT id INTO v_caixa FROM caixa WHERE empresa_id = v_empresa AND loja_id = v_o.loja_id AND status = 'aberto' FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'CAIXA_FECHADO: abra o caixa para devolver o sinal' USING ERRCODE = '23514';
  END IF;
  INSERT INTO caixa_movimento (empresa_id, caixa_id, tipo, forma, valor, descricao, origem_id)
  VALUES (v_empresa, v_caixa, 'estorno', v_o.sinal_forma, v_o.sinal_valor, left('Sinal devolvido da OS ' || lpad(v_o.numero::text, 6, '0') || ' · ' || v_motivo, 200), p_os);
  UPDATE os SET sinal_valor = NULL, sinal_forma = NULL, sinal_em = NULL WHERE empresa_id = v_empresa AND id = p_os;
  INSERT INTO os_historico (empresa_id, os_id, nota)
  VALUES (v_empresa, p_os, left('Sinal devolvido: R$ ' || replace(to_char(v_o.sinal_valor / 100.0, 'FM999999990.00'), '.', ',') || ' · ' || v_motivo, 1000));
  INSERT INTO auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
  VALUES (v_empresa, usuario_atual(), 'devolver_sinal', 'os', p_os::text, jsonb_build_object('valor', v_o.sinal_valor, 'motivo', v_motivo));
END
$$;
REVOKE ALL ON FUNCTION devolver_sinal_os(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION devolver_sinal_os(uuid, text) TO gestorcell_app;

-- Sinal na venda: aceito só dentro da entrega da OS.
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

-- Entrega confere o sinal registrado na OS.
CREATE OR REPLACE FUNCTION entregar_os(p_os uuid, p_venda jsonb, p_laudo text, p_garantia_dias integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa uuid := exigir_empresa();
  v_o       os%ROWTYPE;
  v_n_itens integer;
  v_r       jsonb;
  v_venda   uuid;
  v_numero  bigint;
  v_dias    integer := coalesce(p_garantia_dias, 0);
  v_fim     date;
  v_hoje    date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_dif     integer;
  v_sinal   bigint;
BEGIN
  SELECT * INTO v_o FROM os WHERE empresa_id = v_empresa AND id = p_os FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'OS_NAO_ENCONTRADA: OS não encontrada' USING ERRCODE = '23503';
  END IF;
  IF v_o.status NOT IN ('pronto', 'sem_conserto') THEN
    RAISE EXCEPTION 'OS_NAO_PRONTA: só entrega OS Pronta ou Sem conserto' USING ERRCODE = '23514';
  END IF;
  IF v_dias < 0 OR v_dias > 3650 THEN
    RAISE EXCEPTION 'GARANTIA_INVALIDA: garantia do reparo em dias, de 0 a 3650' USING ERRCODE = '22023';
  END IF;
  SELECT count(*) INTO v_n_itens FROM os_orcamento_item WHERE empresa_id = v_empresa AND os_id = p_os;
  v_sinal := coalesce(v_o.sinal_valor, 0);
  IF v_sinal > 0 AND v_o.status = 'sem_conserto' THEN
    RAISE EXCEPTION 'OS_COM_SINAL: devolva o sinal ao cliente antes de entregar sem conserto' USING ERRCODE = '23514';
  END IF;

  IF p_venda IS NOT NULL THEN
    IF v_o.status <> 'pronto' THEN
      RAISE EXCEPTION 'OS_SEM_COBRANCA: OS sem conserto é entregue sem cobrar o orçamento' USING ERRCODE = '23514';
    END IF;
    -- os itens da venda são os do orçamento, na mesma ordem, quantidade e preço
    IF jsonb_typeof(p_venda -> 'itens') <> 'array' OR jsonb_array_length(p_venda -> 'itens') <> v_n_itens THEN
      RAISE EXCEPTION 'ENTREGA_ITENS_DIVERGENTES: os itens da cobrança não são os do orçamento; abra a OS de novo' USING ERRCODE = '22023';
    END IF;
    SELECT count(*) INTO v_dif
      FROM (SELECT i.*, row_number() OVER (ORDER BY i.criado_em, i.id) AS n FROM os_orcamento_item i
             WHERE i.empresa_id = v_empresa AND i.os_id = p_os) o
      JOIN LATERAL (SELECT e AS j FROM jsonb_array_elements(p_venda -> 'itens') WITH ORDINALITY AS x(e, n) WHERE x.n = o.n) v ON true
     WHERE (v.j ->> 'quantidade')::integer IS DISTINCT FROM o.quantidade
        OR (v.j ->> 'preco_unitario')::bigint IS DISTINCT FROM o.preco_unitario
        OR nullif(v.j ->> 'produto_id', '')::uuid IS DISTINCT FROM o.produto_id
        OR (o.produto_id IS NULL AND (v.j ->> 'descricao') IS DISTINCT FROM o.descricao)
        OR nullif(v.j ->> 'item_id', '') IS NOT NULL;
    IF v_dif > 0 THEN
      RAISE EXCEPTION 'ENTREGA_ITENS_DIVERGENTES: os itens da cobrança não são os do orçamento; abra a OS de novo' USING ERRCODE = '22023';
    END IF;
    -- o sinal pago antes entra como pagamento, com o valor que a loja registrou
    IF (SELECT coalesce(sum((p ->> 'valor')::bigint), 0) FROM jsonb_array_elements(coalesce(p_venda -> 'pagamentos', '[]')) p
         WHERE p ->> 'forma' = 'sinal') <> v_sinal THEN
      RAISE EXCEPTION 'ENTREGA_SINAL_DIVERGENTE: o sinal da cobrança não é o registrado na OS; abra a OS de novo' USING ERRCODE = '22023';
    END IF;
    IF jsonb_typeof(p_venda -> 'trocas') = 'array' AND jsonb_array_length(p_venda -> 'trocas') > 0 THEN
      RAISE EXCEPTION 'PAGAMENTO_INVALIDO: troca de aparelho não entra na entrega da OS' USING ERRCODE = '22023';
    END IF;
    PERFORM set_config('gestorcell.faturando_os', 'on', true);
    v_r := registrar_venda(p_venda || jsonb_build_object('cliente_id', v_o.cliente_id,
                           'observacao', 'Entrega da OS ' || lpad(v_o.numero::text, 6, '0')));
    PERFORM set_config('gestorcell.faturando_os', '', true);
    v_venda := (v_r ->> 'venda_id')::uuid;
    v_numero := (v_r ->> 'numero')::bigint;
  ELSIF v_o.status = 'pronto' AND v_n_itens > 0
        AND (SELECT sum(preco_unitario * quantidade) FROM os_orcamento_item WHERE empresa_id = v_empresa AND os_id = p_os) > 0 THEN
    RAISE EXCEPTION 'ENTREGA_SEM_PAGAMENTO: informe como o cliente pagou o reparo' USING ERRCODE = '22023';
  END IF;

  v_fim := CASE WHEN v_dias > 0 AND v_o.status = 'pronto' THEN v_hoje + v_dias END;
  PERFORM set_config('gestorcell.nota_status',
    'Entregue ao cliente' || coalesce(' · VD ' || lpad(v_numero::text, 6, '0'), ''), true);
  PERFORM set_config('gestorcell.entregando_os', 'on', true);
  UPDATE os SET status = 'entregue', venda_id = v_venda, laudo = nullif(left(btrim(coalesce(p_laudo, '')), 1000), ''),
                garantia_reparo_dias = CASE WHEN v_o.status = 'pronto' THEN v_dias ELSE 0 END, garantia_reparo_fim = v_fim,
                entregue_em = now(), entregue_por = usuario_atual()
   WHERE empresa_id = v_empresa AND id = p_os;
  PERFORM set_config('gestorcell.entregando_os', '', true);
  PERFORM set_config('gestorcell.nota_status', '', true);
  INSERT INTO auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
  VALUES (v_empresa, usuario_atual(), 'entregar', 'os', p_os::text,
          jsonb_build_object('numero', v_o.numero, 'venda', v_numero, 'garantia_dias', v_dias));
  RETURN jsonb_build_object('venda_id', v_venda, 'venda_numero', v_numero, 'garantia_fim', v_fim);
END
$$;

-- O link do cliente passa a mostrar o sinal (pago ou a pagar pelo Pix).
CREATE OR REPLACE FUNCTION os_publica(p_token text) RETURNS jsonb
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa uuid;
  v_os      uuid;
  v_r       jsonb;
BEGIN
  IF p_token IS NULL OR p_token !~ '^[A-Za-z0-9_-]{32,64}$' THEN
    RETURN NULL;
  END IF;
  PERFORM set_config('app.os_token', p_token, true);
  SELECT empresa_id, id INTO v_empresa, v_os FROM os WHERE acompanhar_token = p_token;
  IF NOT FOUND THEN
    PERFORM set_config('app.os_token', '', true);
    RETURN NULL;
  END IF;
  PERFORM set_config('app.empresa_id', v_empresa::text, true);
  SELECT jsonb_build_object(
    'loja', jsonb_build_object('nome', e.nome, 'cnpj', e.cnpj, 'endereco', e.endereco, 'whatsapp', e.whatsapp, 'dias_retirada', e.os_dias_retirada),
    'numero', o.numero, 'tipo', o.tipo, 'status', o.status,
    'quando', to_char(o.criado_em AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI'),
    'cliente', c.nome, 'aparelho', o.aparelho, 'imei', o.imei, 'serial', o.serial,
    'defeitos', to_jsonb(o.defeitos), 'relato', o.relato, 'checklist', o.checklist, 'acessorios', o.acessorios,
    'risco', o.risco, 'previsao', to_char(o.previsao, 'DD/MM/YYYY'), 'tem_senha', o.senha_tipo <> 'nenhuma',
    'historico', (SELECT coalesce(jsonb_agg(jsonb_build_object('status', h.status_para,
                    'quando', to_char(h.criado_em AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI')) ORDER BY h.id), '[]')
                  FROM os_historico h WHERE h.os_id = o.id AND h.status_para IS NOT NULL),
    'orcamento', CASE WHEN o.orcamento_enviado_em IS NOT NULL THEN os_orcamento_json(o.id) END,
    'entrega', os_entrega_json(o.id),
    'sinal', CASE WHEN o.sinal_valor IS NOT NULL THEN jsonb_build_object('valor', o.sinal_valor, 'forma', o.sinal_forma,
               'quando', to_char(o.sinal_em AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI')) END,
    'pix', CASE WHEN e.pix_chave IS NOT NULL AND e.sinal_bps > 0 THEN jsonb_build_object('chave', e.pix_chave,
             'nome', coalesce(e.pix_nome, left(e.nome, 25)), 'cidade', coalesce(e.pix_cidade, ''), 'sinal_bps', e.sinal_bps) END)
    INTO v_r
    FROM os o JOIN empresa e ON e.id = o.empresa_id JOIN pessoa c ON c.empresa_id = o.empresa_id AND c.id = o.cliente_id
   WHERE o.id = v_os;
  PERFORM set_config('app.empresa_id', '', true);
  PERFORM set_config('app.os_token', '', true);
  RETURN v_r;
END
$$;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0027_os_sinal_pix') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
