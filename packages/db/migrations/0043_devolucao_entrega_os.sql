-- 0043 · Devolver dinheiro na venda que é a entrega de uma OS.
-- A venda da entrega continua sem cancelamento (o aparelho já foi entregue
-- e o histórico da OS fica como está), mas agora aceita devolução de valor
-- pela devolver_itens, como qualquer venda: o reembolso sai do caixa aberto
-- (dinheiro ou Pix) e não passa do que o cliente pagou. A diferença: a peça
-- usada no reparo não volta ao estoque (ficou no aparelho ou foi
-- descartada), então o custo dela continua como gasto. A OS segue
-- "Entregue" e ganha uma nota no histórico com o valor e o motivo.
-- Só relaxa uma recusa; o código no ar continua funcionando.

CREATE OR REPLACE FUNCTION devolver_itens(p jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa  uuid := exigir_empresa();
  v_venda    uuid := (p ->> 'venda_id')::uuid;
  v_motivo   text := left(btrim(coalesce(p ->> 'motivo', '')), 300);
  v_forma    text := p ->> 'forma';
  v_destino  text := coalesce(p ->> 'destino', 'em_revisao');
  v_v        record;
  v_os       record;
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
  v_custo_i  bigint;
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
  -- venda da entrega de uma OS: devolve o valor, mas a peça não volta ao estoque
  SELECT id, numero INTO v_os FROM os WHERE empresa_id = v_empresa AND venda_id = v_venda;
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
    -- custo da devolução = custo do que voltou ao estoque (na OS, nada volta)
    v_custo_i := CASE WHEN v_os.id IS NULL THEN v_i.custo_unitario * v_qtd ELSE 0 END;
    INSERT INTO devolucao_item (empresa_id, devolucao_id, venda_item_id, quantidade, valor, custo)
    VALUES (v_empresa, v_dev, v_i.id, v_qtd, v_valor, v_custo_i);
    v_total := v_total + v_valor;
    v_custo := v_custo + v_custo_i;
    IF v_os.id IS NOT NULL THEN
      NULL;
    ELSIF v_i.item_id IS NOT NULL THEN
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
  IF v_os.id IS NOT NULL THEN
    INSERT INTO os_historico (empresa_id, os_id, nota)
    VALUES (v_empresa, v_os.id,
            format('Valor devolvido ao cliente: R$ %s,%s em %s · %s · %s', v_total / 100, lpad((v_total % 100)::text, 2, '0'),
                   CASE WHEN v_forma = 'pix' THEN 'Pix' ELSE 'dinheiro' END, v_motivo, v_rotulo));
  END IF;
  INSERT INTO auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
  VALUES (v_empresa, usuario_atual(), 'devolver', 'venda', v_venda::text,
          jsonb_build_object('numero', v_v.numero, 'devolucao', v_dev, 'valor', v_total, 'motivo', v_motivo, 'os', v_os.numero));
  RETURN jsonb_build_object('devolucao_id', v_dev, 'valor', v_total, 'numero', v_v.numero);
END
$$;

-- A recusa do cancelamento agora aponta para o caminho certo.
CREATE OR REPLACE FUNCTION venda_da_os_nao_cancela() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.status = 'cancelada' AND OLD.status <> 'cancelada'
     AND EXISTS (SELECT 1 FROM os WHERE empresa_id = NEW.empresa_id AND venda_id = NEW.id) THEN
    RAISE EXCEPTION 'VENDA_DA_OS: esta venda é a entrega de uma OS e não se cancela; para devolver dinheiro ao cliente, use "Devolver valor" nesta venda'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0043_devolucao_entrega_os') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
