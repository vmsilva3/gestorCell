-- 0040 · Venda cancelada: o link do orçamento que virou essa venda mostra
-- "cancelado" (antes continuava "Compra concluída"). Só muda o que a função
-- devolve; a linha do orçamento continua ligada à venda, como histórico.
CREATE OR REPLACE FUNCTION orcamento_publico(p_token text) RETURNS jsonb
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa uuid;
  v_id      uuid;
  v_r       jsonb;
BEGIN
  IF p_token IS NULL OR p_token !~ '^[A-Za-z0-9_-]{32,64}$' THEN
    RETURN NULL;
  END IF;
  PERFORM set_config('app.orcamento_token', p_token, true);
  SELECT empresa_id, id INTO v_empresa, v_id FROM orcamento_venda WHERE token = p_token;
  PERFORM set_config('app.orcamento_token', '', true);
  IF v_id IS NULL THEN
    RETURN NULL;
  END IF;
  PERFORM set_config('app.empresa_id', v_empresa::text, true);
  SELECT jsonb_build_object(
    'loja', jsonb_build_object('nome', e.nome, 'whatsapp', e.whatsapp, 'endereco', e.endereco),
    'numero', o.numero,
    'status', CASE WHEN v.status = 'cancelada' THEN 'cancelado' ELSE o.status END,
    'validade', to_char(o.validade, 'YYYY-MM-DD'),
    'vencido', o.validade < (now() AT TIME ZONE 'America/Sao_Paulo')::date,
    'cliente', c.nome, 'resumo', o.resumo)
    INTO v_r
    FROM orcamento_venda o JOIN empresa e ON e.id = o.empresa_id
    LEFT JOIN pessoa c ON c.empresa_id = o.empresa_id AND c.id = o.cliente_id
    LEFT JOIN venda v ON v.empresa_id = o.empresa_id AND v.id = o.venda_id
   WHERE o.id = v_id;
  PERFORM set_config('app.empresa_id', '', true);
  RETURN v_r;
END
$$;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0040_orcamento_venda_cancelada') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
