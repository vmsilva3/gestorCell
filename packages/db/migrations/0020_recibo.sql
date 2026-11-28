-- 0020 · Recibo e termo de garantia. A venda ganha um token aleatório
-- (gerado quando a loja pede o link) para o cliente abrir o recibo sem
-- login: a função recibo_publico liga o token só para aquela leitura e uma
-- política deixa ler a venda que tem esse token. A empresa ganha endereço,
-- WhatsApp e o texto do termo de garantia (vazio = texto padrão do sistema).

ALTER TABLE empresa
  ADD COLUMN endereco text CHECK (length(endereco) <= 200),
  ADD COLUMN whatsapp text CHECK (whatsapp ~ '^\d{10,13}$'),
  ADD COLUMN termo_garantia text CHECK (length(termo_garantia) <= 4000);

ALTER TABLE venda
  ADD COLUMN recibo_token text UNIQUE CHECK (recibo_token ~ '^[A-Za-z0-9_-]{32,64}$');
GRANT UPDATE (recibo_token) ON venda TO gestorcell_app;

-- Leitura pelo link: só a venda cujo token está ligado nesta transação.
CREATE POLICY venda_por_recibo ON venda FOR SELECT TO gestorcell_app
  USING (recibo_token IS NOT NULL AND recibo_token = nullif(current_setting('app.recibo_token', true), ''));

-- Recibo para o link público. Roda como a aplicação (sem privilégio extra):
-- acha a empresa pelo token, liga a empresa só nesta transação e monta o
-- recibo. Não devolve custo nem dados internos.
CREATE FUNCTION recibo_publico(p_token text) RETURNS jsonb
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
    'vendedor', u.nome,
    'subtotal', v.subtotal, 'desconto', v.desconto, 'total', v.total,
    'itens', (SELECT coalesce(jsonb_agg(jsonb_build_object('descricao', i.descricao, 'quantidade', i.quantidade,
                'preco', i.preco_unitario, 'desconto', i.desconto, 'total', i.total,
                'garantia', to_char(i.garantia_fim, 'DD/MM/YYYY')) ORDER BY i.id), '[]')
                FROM venda_item i WHERE i.venda_id = v.id),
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
REVOKE ALL ON FUNCTION recibo_publico(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION recibo_publico(text) TO gestorcell_app;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0020_recibo') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
