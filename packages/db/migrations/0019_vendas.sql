-- 0019 · Vendas (PDV): venda, itens e pagamentos, gravados juntos pela
-- função registrar_venda, que confere de novo todos os totais (regra 8),
-- usa o custo do banco (não o da tela), marca os aparelhos como vendidos
-- com a garantia, tira os acessórios do estoque, lança no caixa aberto e
-- gera a previsão de recebimento dos cartões. Também: limite de desconto e
-- dias de garantia por condição, configuráveis por empresa.

ALTER TABLE empresa
  ADD COLUMN desconto_maximo_bps integer NOT NULL DEFAULT 1000 CHECK (desconto_maximo_bps BETWEEN 0 AND 10000),
  ADD COLUMN garantia_lacrado_dias smallint NOT NULL DEFAULT 365 CHECK (garantia_lacrado_dias BETWEEN 0 AND 3650),
  ADD COLUMN garantia_seminovo_dias smallint NOT NULL DEFAULT 90 CHECK (garantia_seminovo_dias BETWEEN 0 AND 3650),
  ADD COLUMN garantia_usado_dias smallint NOT NULL DEFAULT 90 CHECK (garantia_usado_dias BETWEEN 0 AND 3650),
  ADD COLUMN garantia_produto_dias smallint NOT NULL DEFAULT 90 CHECK (garantia_produto_dias BETWEEN 0 AND 3650);

CREATE TABLE venda (
  id           uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  empresa_id   uuid NOT NULL REFERENCES empresa (id),
  loja_id      uuid NOT NULL,
  numero       bigint NOT NULL,
  status       text NOT NULL DEFAULT 'concluida' CHECK (status IN ('concluida', 'cancelada')),
  cliente_id   uuid,
  vendedor_id  uuid DEFAULT usuario_atual(),
  caixa_id     uuid NOT NULL,
  subtotal     bigint NOT NULL CHECK (subtotal >= 0),
  desconto     bigint NOT NULL DEFAULT 0 CHECK (desconto >= 0 AND desconto <= subtotal),
  total        bigint NOT NULL CHECK (total = subtotal - desconto),
  taxas        bigint NOT NULL DEFAULT 0 CHECK (taxas >= 0),
  custo        bigint NOT NULL DEFAULT 0 CHECK (custo >= 0),
  observacao   text CHECK (length(observacao) <= 500),
  criado_em    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id),
  UNIQUE (empresa_id, numero),
  FOREIGN KEY (empresa_id, loja_id) REFERENCES loja (empresa_id, id),
  FOREIGN KEY (empresa_id, cliente_id) REFERENCES pessoa (empresa_id, id),
  FOREIGN KEY (empresa_id, vendedor_id) REFERENCES usuario (empresa_id, id),
  FOREIGN KEY (empresa_id, caixa_id) REFERENCES caixa (empresa_id, id)
);
CREATE INDEX venda_quando ON venda (empresa_id, criado_em DESC);
CREATE INDEX venda_cliente ON venda (empresa_id, cliente_id) WHERE cliente_id IS NOT NULL;
CREATE INDEX venda_vendedor ON venda (empresa_id, vendedor_id);
CREATE INDEX venda_caixa ON venda (empresa_id, caixa_id);
CREATE INDEX venda_loja ON venda (empresa_id, loja_id);

CREATE TABLE venda_item (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  empresa_id      uuid NOT NULL REFERENCES empresa (id),
  venda_id        uuid NOT NULL,
  -- aparelho ou produto; os dois ficam nulos só se o exemplo for apagado depois
  item_id         uuid,
  produto_id      uuid,
  descricao       text NOT NULL CHECK (length(btrim(descricao)) BETWEEN 1 AND 200),
  quantidade      integer NOT NULL CHECK (quantidade BETWEEN 1 AND 99999),
  preco_unitario  bigint NOT NULL CHECK (preco_unitario >= 0),
  desconto        bigint NOT NULL DEFAULT 0 CHECK (desconto >= 0 AND desconto <= preco_unitario * quantidade),
  total           bigint NOT NULL CHECK (total = preco_unitario * quantidade - desconto),
  custo_unitario  bigint NOT NULL CHECK (custo_unitario >= 0),
  garantia_fim    date,
  FOREIGN KEY (empresa_id, venda_id) REFERENCES venda (empresa_id, id),
  FOREIGN KEY (empresa_id, item_id) REFERENCES item_serializado (empresa_id, id),
  FOREIGN KEY (empresa_id, produto_id) REFERENCES produto (empresa_id, id),
  CHECK (num_nonnulls(item_id, produto_id) <= 1),
  CHECK (item_id IS NULL OR quantidade = 1)
);
CREATE INDEX venda_item_venda ON venda_item (empresa_id, venda_id);
CREATE INDEX venda_item_item ON venda_item (empresa_id, item_id) WHERE item_id IS NOT NULL;
CREATE INDEX venda_item_produto ON venda_item (empresa_id, produto_id) WHERE produto_id IS NOT NULL;

CREATE TABLE venda_pagamento (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  empresa_id     uuid NOT NULL REFERENCES empresa (id),
  venda_id       uuid NOT NULL,
  forma          text NOT NULL CHECK (forma IN ('dinheiro', 'pix', 'debito', 'credito')),
  valor          bigint NOT NULL CHECK (valor > 0),
  parcelas       smallint NOT NULL DEFAULT 1 CHECK (parcelas BETWEEN 1 AND 21),
  maquininha_id  uuid,
  taxa_bps       integer NOT NULL DEFAULT 0 CHECK (taxa_bps BETWEEN 0 AND 9999),
  taxa           bigint NOT NULL DEFAULT 0 CHECK (taxa >= 0),
  liquido        bigint NOT NULL CHECK (liquido = valor - taxa),
  previsao       date NOT NULL,
  FOREIGN KEY (empresa_id, venda_id) REFERENCES venda (empresa_id, id),
  FOREIGN KEY (empresa_id, maquininha_id) REFERENCES maquininha (empresa_id, id),
  CHECK ((forma IN ('debito', 'credito')) = (maquininha_id IS NOT NULL)),
  CHECK (forma = 'credito' OR parcelas = 1)
);
CREATE INDEX venda_pagamento_venda ON venda_pagamento (empresa_id, venda_id);
CREATE INDEX venda_pagamento_maquininha ON venda_pagamento (empresa_id, maquininha_id) WHERE maquininha_id IS NOT NULL;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['venda', 'venda_item', 'venda_pagamento'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON %I USING (empresa_id = empresa_atual()) WITH CHECK (empresa_id = empresa_atual())',
                   t || '_da_empresa', t);
  END LOOP;
END
$$;

GRANT SELECT ON venda, venda_item, venda_pagamento TO gestorcell_app;
GRANT INSERT (empresa_id, loja_id, numero, cliente_id, caixa_id, subtotal, desconto, total, taxas, custo, observacao) ON venda TO gestorcell_app;
GRANT INSERT (empresa_id, venda_id, item_id, produto_id, descricao, quantidade, preco_unitario, desconto, total, custo_unitario, garantia_fim) ON venda_item TO gestorcell_app;
GRANT INSERT (empresa_id, venda_id, forma, valor, parcelas, maquininha_id, taxa_bps, taxa, liquido, previsao) ON venda_pagamento TO gestorcell_app;

-- p = { loja_id, caixa_id, cliente_id?, observacao?, subtotal, desconto, total,
--       itens: [{ item_id? | produto_id?, quantidade, preco_unitario, desconto, total, garantia_fim? }],
--       pagamentos: [{ forma, valor, parcelas?, maquininha_id?, taxa_bps?, taxa? }] }
CREATE FUNCTION registrar_venda(p jsonb) RETURNS jsonb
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
BEGIN
  IF jsonb_typeof(p -> 'itens') <> 'array' OR jsonb_array_length(p -> 'itens') = 0 THEN
    RAISE EXCEPTION 'VENDA_VAZIA: adicione pelo menos um item à venda' USING ERRCODE = '22023';
  END IF;
  IF jsonb_typeof(p -> 'pagamentos') <> 'array' OR jsonb_array_length(p -> 'pagamentos') = 0 THEN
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

  FOR v_pg IN SELECT * FROM jsonb_array_elements(p -> 'pagamentos') LOOP
    v_bps := 0; v_taxa := 0; v_prazo := 0;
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
          jsonb_build_object('numero', v_numero, 'total', v_total, 'itens', jsonb_array_length(p -> 'itens')));
  RETURN jsonb_build_object('venda_id', v_venda, 'numero', v_numero);
END
$$;
REVOKE ALL ON FUNCTION registrar_venda(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION registrar_venda(jsonb) TO gestorcell_app;
-- a função grava taxas e custo depois de somar
GRANT UPDATE (taxas, custo) ON venda TO gestorcell_app;

-- Apagar exemplos: a venda de um aparelho ou produto de exemplo continua,
-- só perde o vínculo (a descrição fica).
CREATE OR REPLACE FUNCTION apagar_dados_exemplo() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa   uuid := exigir_empresa();
  v_fotos     text[];
  v_aparelhos integer;
  v_produtos  integer;
  v_entradas  integer;
BEGIN
  PERFORM set_config('gestorcell.apagando_exemplo', 'on', true);

  UPDATE inventario_leitura l SET item_id = NULL
   WHERE l.empresa_id = v_empresa
     AND l.item_id IN (SELECT id FROM item_serializado WHERE empresa_id = v_empresa AND exemplo);
  UPDATE inventario_leitura l SET produto_id = NULL
   WHERE l.empresa_id = v_empresa
     AND l.produto_id IN (SELECT id FROM produto WHERE empresa_id = v_empresa AND exemplo);
  UPDATE venda_item v SET item_id = NULL
   WHERE v.empresa_id = v_empresa
     AND v.item_id IN (SELECT id FROM item_serializado WHERE empresa_id = v_empresa AND exemplo);
  UPDATE venda_item v SET produto_id = NULL
   WHERE v.empresa_id = v_empresa
     AND v.produto_id IN (SELECT id FROM produto WHERE empresa_id = v_empresa AND exemplo);

  WITH f AS (
    DELETE FROM aparelho_foto
     WHERE empresa_id = v_empresa
       AND item_id IN (SELECT id FROM item_serializado WHERE empresa_id = v_empresa AND exemplo)
    RETURNING caminho)
  SELECT coalesce(array_agg(caminho), '{}') INTO v_fotos FROM f;

  DELETE FROM movimento_estoque
   WHERE empresa_id = v_empresa
     AND item_id IN (SELECT id FROM item_serializado WHERE empresa_id = v_empresa AND exemplo);
  DELETE FROM item_serializado WHERE empresa_id = v_empresa AND exemplo;
  GET DIAGNOSTICS v_aparelhos = ROW_COUNT;

  DELETE FROM lancamento WHERE empresa_id = v_empresa AND exemplo;
  DELETE FROM entrada e
   WHERE e.empresa_id = v_empresa AND e.exemplo
     AND NOT EXISTS (SELECT 1 FROM item_serializado i WHERE i.empresa_id = v_empresa AND i.entrada_id = e.id);
  GET DIAGNOSTICS v_entradas = ROW_COUNT;

  DELETE FROM produto_movimento
   WHERE empresa_id = v_empresa
     AND produto_id IN (SELECT id FROM produto WHERE empresa_id = v_empresa AND exemplo);
  DELETE FROM produto_saldo
   WHERE empresa_id = v_empresa
     AND produto_id IN (SELECT id FROM produto WHERE empresa_id = v_empresa AND exemplo);
  DELETE FROM produto WHERE empresa_id = v_empresa AND exemplo;
  GET DIAGNOSTICS v_produtos = ROW_COUNT;

  DELETE FROM pessoa p
   WHERE p.empresa_id = v_empresa AND p.exemplo
     AND NOT EXISTS (SELECT 1 FROM entrada e WHERE e.empresa_id = v_empresa AND e.fornecedor_id = p.id)
     AND NOT EXISTS (SELECT 1 FROM lancamento l WHERE l.empresa_id = v_empresa AND l.pessoa_id = p.id)
     AND NOT EXISTS (SELECT 1 FROM venda v WHERE v.empresa_id = v_empresa AND v.cliente_id = p.id);

  PERFORM set_config('gestorcell.apagando_exemplo', 'off', true);

  INSERT INTO auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
  VALUES (v_empresa, usuario_atual(), 'apagar_exemplos', 'empresa', v_empresa::text,
          jsonb_build_object('aparelhos', v_aparelhos, 'produtos', v_produtos, 'entradas', v_entradas, 'fotos', cardinality(v_fotos)));

  RETURN jsonb_build_object('aparelhos', v_aparelhos, 'produtos', v_produtos, 'fotos', to_jsonb(v_fotos));
END
$$;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0019_vendas') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
