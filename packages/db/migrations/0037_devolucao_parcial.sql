-- 0037 · Devolução parcial: o cliente devolve parte dos itens de uma venda.
-- devolver_itens (SECURITY DEFINER) faz tudo numa transação: confere as
-- quantidades, calcula o valor de cada item pelo que foi pago (total da
-- linha com o desconto rateado, a última unidade fecha os centavos, como o
-- core faz), devolve aparelhos (em revisão ou disponível) e acessórios ao
-- estoque e lança o reembolso no caixa aberto (dinheiro ou Pix). O
-- reembolso não passa do que entrou em dinheiro, Pix, cartão ou sinal.
-- Devolução é somente inclusão. Venda com devolução não se cancela (o resto
-- se devolve). Só acrescenta; o código no ar continua funcionando.

ALTER TABLE venda_item ADD CONSTRAINT venda_item_empresa_id_unico UNIQUE (empresa_id, id);

CREATE TABLE devolucao (
  id          uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  empresa_id  uuid NOT NULL REFERENCES empresa (id),
  venda_id    uuid NOT NULL,
  motivo      text NOT NULL CHECK (length(btrim(motivo)) BETWEEN 1 AND 300),
  forma       text NOT NULL CHECK (forma IN ('dinheiro', 'pix')),
  destino     text NOT NULL CHECK (destino IN ('em_revisao', 'disponivel')),
  valor       bigint NOT NULL CHECK (valor >= 0),
  custo       bigint NOT NULL CHECK (custo >= 0),
  caixa_id    uuid NOT NULL,
  criado_por  uuid DEFAULT usuario_atual(),
  criado_em   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id),
  FOREIGN KEY (empresa_id, venda_id) REFERENCES venda (empresa_id, id),
  FOREIGN KEY (empresa_id, caixa_id) REFERENCES caixa (empresa_id, id),
  FOREIGN KEY (empresa_id, criado_por) REFERENCES usuario (empresa_id, id)
);
CREATE INDEX devolucao_venda ON devolucao (empresa_id, venda_id);
CREATE INDEX devolucao_quando ON devolucao (empresa_id, criado_em);
CREATE INDEX devolucao_caixa ON devolucao (empresa_id, caixa_id);
CREATE INDEX devolucao_criado_por ON devolucao (empresa_id, criado_por);

CREATE TABLE devolucao_item (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  empresa_id     uuid NOT NULL REFERENCES empresa (id),
  devolucao_id   uuid NOT NULL,
  venda_item_id  bigint NOT NULL,
  quantidade     integer NOT NULL CHECK (quantidade > 0),
  valor          bigint NOT NULL CHECK (valor >= 0),
  custo          bigint NOT NULL CHECK (custo >= 0),
  FOREIGN KEY (empresa_id, devolucao_id) REFERENCES devolucao (empresa_id, id),
  FOREIGN KEY (empresa_id, venda_item_id) REFERENCES venda_item (empresa_id, id)
);
CREATE INDEX devolucao_item_devolucao ON devolucao_item (empresa_id, devolucao_id);
CREATE INDEX devolucao_item_venda_item ON devolucao_item (empresa_id, venda_item_id);

ALTER TABLE devolucao ENABLE ROW LEVEL SECURITY;
ALTER TABLE devolucao FORCE ROW LEVEL SECURITY;
CREATE POLICY devolucao_da_empresa ON devolucao USING (empresa_id = empresa_atual()) WITH CHECK (empresa_id = empresa_atual());
ALTER TABLE devolucao_item ENABLE ROW LEVEL SECURITY;
ALTER TABLE devolucao_item FORCE ROW LEVEL SECURITY;
CREATE POLICY devolucao_item_da_empresa ON devolucao_item USING (empresa_id = empresa_atual()) WITH CHECK (empresa_id = empresa_atual());
GRANT SELECT ON devolucao, devolucao_item TO gestorcell_app;

-- p = { venda_id, motivo, forma: dinheiro|pix, destino: em_revisao|disponivel,
--       itens: [{ venda_item_id, quantidade }] }
CREATE FUNCTION devolver_itens(p jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa  uuid := exigir_empresa();
  v_venda    uuid := (p ->> 'venda_id')::uuid;
  v_motivo   text := left(btrim(coalesce(p ->> 'motivo', '')), 300);
  v_forma    text := p ->> 'forma';
  v_destino  text := coalesce(p ->> 'destino', 'em_revisao');
  v_v        record;
  v_rotulo   text;
  v_caixa    uuid;
  v_dev      uuid;
  v_e        jsonb;
  v_i        record;
  v_qtd      integer;
  v_resta    integer;
  v_ja_qtd   integer;
  v_ja_valor bigint;
  v_valor    bigint;
  v_total    bigint := 0;
  v_custo    bigint := 0;
  v_pago     bigint;
  v_devolvido bigint;
BEGIN
  IF v_motivo = '' THEN
    RAISE EXCEPTION 'MOTIVO_OBRIGATORIO: diga o motivo da devolução' USING ERRCODE = '22023';
  END IF;
  IF v_forma IS NULL OR v_forma NOT IN ('dinheiro', 'pix') THEN
    RAISE EXCEPTION 'DEVOLUCAO_FORMA: o reembolso sai em dinheiro ou Pix' USING ERRCODE = '22023';
  END IF;
  IF v_destino NOT IN ('em_revisao', 'disponivel') THEN
    RAISE EXCEPTION 'DEVOLUCAO_DESTINO: o aparelho volta em revisão ou disponível' USING ERRCODE = '22023';
  END IF;
  IF jsonb_typeof(p -> 'itens') <> 'array' OR jsonb_array_length(p -> 'itens') = 0 THEN
    RAISE EXCEPTION 'DEVOLUCAO_VAZIA: escolha o que o cliente está devolvendo' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_v FROM venda WHERE empresa_id = v_empresa AND id = v_venda FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'VENDA_NAO_ENCONTRADA: venda não encontrada' USING ERRCODE = '23503';
  END IF;
  IF v_v.status <> 'concluida' THEN
    RAISE EXCEPTION 'VENDA_JA_CANCELADA: esta venda foi cancelada' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (SELECT 1 FROM os WHERE empresa_id = v_empresa AND venda_id = v_venda) THEN
    RAISE EXCEPTION 'VENDA_DA_OS: a venda da entrega de uma OS não tem devolução de item' USING ERRCODE = '23514';
  END IF;
  SELECT id INTO v_caixa FROM caixa WHERE empresa_id = v_empresa AND loja_id = v_v.loja_id AND status = 'aberto' FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'CAIXA_FECHADO: abra o caixa para registrar o reembolso da devolução' USING ERRCODE = '23514';
  END IF;
  v_rotulo := 'VD ' || lpad(v_v.numero::text, 6, '0');

  INSERT INTO devolucao (empresa_id, venda_id, motivo, forma, destino, valor, custo, caixa_id)
  VALUES (v_empresa, v_venda, v_motivo, v_forma, v_destino, 0, 0, v_caixa) RETURNING id INTO v_dev;

  FOR v_e IN SELECT * FROM jsonb_array_elements(p -> 'itens') LOOP
    v_qtd := (v_e ->> 'quantidade')::integer;
    SELECT * INTO v_i FROM venda_item WHERE empresa_id = v_empresa AND venda_id = v_venda AND id = (v_e ->> 'venda_item_id')::bigint FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'DEVOLUCAO_ITEM: o item não é desta venda' USING ERRCODE = '23503';
    END IF;
    IF EXISTS (SELECT 1 FROM devolucao_item WHERE empresa_id = v_empresa AND devolucao_id = v_dev AND venda_item_id = v_i.id) THEN
      RAISE EXCEPTION 'DEVOLUCAO_ITEM_REPETIDO: o mesmo item apareceu duas vezes' USING ERRCODE = '22023';
    END IF;
    SELECT coalesce(sum(di.quantidade), 0), coalesce(sum(di.valor), 0) INTO v_ja_qtd, v_ja_valor
      FROM devolucao_item di WHERE di.empresa_id = v_empresa AND di.venda_item_id = v_i.id;
    v_resta := v_i.quantidade - v_ja_qtd;
    IF v_qtd IS NULL OR v_qtd < 1 THEN
      RAISE EXCEPTION 'DEVOLUCAO_QUANTIDADE: informe quantas unidades voltam' USING ERRCODE = '22023';
    END IF;
    IF v_qtd > v_resta THEN
      RAISE EXCEPTION 'DEVOLUCAO_ACIMA: só restam % unidade(s) de "%" para devolver', v_resta, v_i.descricao USING ERRCODE = '23514';
    END IF;
    v_valor := CASE WHEN v_qtd = v_resta THEN v_i.total - v_ja_valor
                    ELSE floor((v_i.total * v_qtd + floor(v_i.quantidade / 2)) / v_i.quantidade)::bigint END;
    INSERT INTO devolucao_item (empresa_id, devolucao_id, venda_item_id, quantidade, valor, custo)
    VALUES (v_empresa, v_dev, v_i.id, v_qtd, v_valor, v_i.custo_unitario * v_qtd);
    v_total := v_total + v_valor;
    v_custo := v_custo + v_i.custo_unitario * v_qtd;
    IF v_i.item_id IS NOT NULL THEN
      UPDATE item_serializado SET status = 'devolvido' WHERE empresa_id = v_empresa AND id = v_i.item_id AND status = 'vendido';
      UPDATE item_serializado SET status = v_destino, garantia_fim = NULL WHERE empresa_id = v_empresa AND id = v_i.item_id AND status = 'devolvido';
    ELSIF v_i.produto_id IS NOT NULL THEN
      INSERT INTO produto_movimento (empresa_id, loja_id, produto_id, tipo, quantidade, custo_unitario, motivo)
      VALUES (v_empresa, v_v.loja_id, v_i.produto_id, 'entrada', v_qtd, v_i.custo_unitario, 'Devolução da ' || v_rotulo);
    END IF;
  END LOOP;

  -- o reembolso não passa do que o cliente pagou em dinheiro, Pix, cartão ou sinal
  SELECT coalesce(sum(valor), 0) INTO v_pago FROM venda_pagamento
   WHERE empresa_id = v_empresa AND venda_id = v_venda AND forma IN ('dinheiro', 'pix', 'debito', 'credito', 'sinal');
  SELECT coalesce(sum(valor), 0) INTO v_devolvido FROM devolucao WHERE empresa_id = v_empresa AND venda_id = v_venda AND id <> v_dev;
  IF v_devolvido + v_total > v_pago THEN
    RAISE EXCEPTION 'DEVOLUCAO_ACIMA_DO_PAGO: a devolução passa do que o cliente pagou em dinheiro, Pix ou cartão; venda no crediário ou com troca, cancele a venda'
      USING ERRCODE = '23514';
  END IF;

  UPDATE devolucao SET valor = v_total, custo = v_custo WHERE id = v_dev;
  IF v_total > 0 THEN
    INSERT INTO caixa_movimento (empresa_id, caixa_id, tipo, forma, valor, descricao, origem_id)
    VALUES (v_empresa, v_caixa, 'estorno', v_forma, v_total, 'Devolução da ' || v_rotulo, v_venda);
  END IF;
  INSERT INTO auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
  VALUES (v_empresa, usuario_atual(), 'devolver', 'venda', v_venda::text,
          jsonb_build_object('numero', v_v.numero, 'devolucao', v_dev, 'valor', v_total, 'motivo', v_motivo));
  RETURN jsonb_build_object('devolucao_id', v_dev, 'valor', v_total, 'numero', v_v.numero);
END
$$;
REVOKE ALL ON FUNCTION devolver_itens(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION devolver_itens(jsonb) TO gestorcell_app;

-- Venda com devolução não se cancela inteira (os itens já devolvidos voltariam duas vezes).
CREATE FUNCTION venda_sem_cancelar_com_devolucao() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.status = 'cancelada' AND OLD.status <> 'cancelada'
     AND EXISTS (SELECT 1 FROM devolucao WHERE empresa_id = NEW.empresa_id AND venda_id = NEW.id) THEN
    RAISE EXCEPTION 'VENDA_COM_DEVOLUCAO: esta venda já tem devolução; devolva os itens que restam em vez de cancelar' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION venda_sem_cancelar_com_devolucao() FROM PUBLIC;
CREATE TRIGGER venda_com_devolucao BEFORE UPDATE OF status ON venda FOR EACH ROW EXECUTE FUNCTION venda_sem_cancelar_com_devolucao();

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0037_devolucao_parcial') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
