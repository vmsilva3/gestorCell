-- 0039 · Orçamento de venda: o carrinho do PDV vira um orçamento com número
-- (OV), validade e link para o cliente (sem login). O cliente vê itens,
-- troca, total e parcelado e toca em "Quero comprar"; a loja vê o aviso.
-- "Virar venda" abre o PDV com o carrinho (preço e estoque conferidos de
-- novo) e, ao finalizar, o orçamento fica ligado à venda. Não reserva
-- estoque. O resumo mostrado ao cliente é montado no servidor. Só acrescenta.

DO $$
DECLARE c text;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint
            WHERE conrelid = 'contador'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%chave%' LOOP
    EXECUTE format('ALTER TABLE contador DROP CONSTRAINT %I', c);
  END LOOP;
END
$$;
ALTER TABLE contador ADD CONSTRAINT contador_chave_check CHECK (chave IN ('venda', 'os', 'entrada', 'orcamento'));

CREATE TABLE orcamento_venda (
  id           uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  empresa_id   uuid NOT NULL REFERENCES empresa (id),
  numero       bigint NOT NULL,
  cliente_id   uuid,
  carrinho     jsonb NOT NULL CHECK (jsonb_typeof(carrinho) = 'object' AND length(carrinho::text) <= 50000),
  resumo       jsonb NOT NULL CHECK (jsonb_typeof(resumo) = 'object' AND length(resumo::text) <= 20000),
  total        bigint NOT NULL CHECK (total >= 0),
  validade     date NOT NULL,
  token        text NOT NULL UNIQUE CHECK (token ~ '^[A-Za-z0-9_-]{32,64}$'),
  status       text NOT NULL DEFAULT 'aberto' CHECK (status IN ('aberto', 'aceito', 'vendido', 'cancelado')),
  aceito_em    timestamptz,
  venda_id     uuid,
  criado_por   uuid DEFAULT usuario_atual(),
  criado_em    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id),
  UNIQUE (empresa_id, numero),
  FOREIGN KEY (empresa_id, cliente_id) REFERENCES pessoa (empresa_id, id),
  FOREIGN KEY (empresa_id, venda_id) REFERENCES venda (empresa_id, id),
  FOREIGN KEY (empresa_id, criado_por) REFERENCES usuario (empresa_id, id),
  CHECK ((status = 'vendido') = (venda_id IS NOT NULL))
);
CREATE INDEX orcamento_venda_quando ON orcamento_venda (empresa_id, criado_em DESC);
CREATE INDEX orcamento_venda_cliente ON orcamento_venda (empresa_id, cliente_id) WHERE cliente_id IS NOT NULL;
CREATE INDEX orcamento_venda_venda ON orcamento_venda (empresa_id, venda_id) WHERE venda_id IS NOT NULL;
CREATE INDEX orcamento_venda_criado_por ON orcamento_venda (empresa_id, criado_por);

ALTER TABLE orcamento_venda ENABLE ROW LEVEL SECURITY;
ALTER TABLE orcamento_venda FORCE ROW LEVEL SECURITY;
CREATE POLICY orcamento_venda_da_empresa ON orcamento_venda USING (empresa_id = empresa_atual()) WITH CHECK (empresa_id = empresa_atual());
-- link do cliente: só o orçamento do token ligado naquela chamada (padrão da OS)
CREATE POLICY orcamento_venda_por_token ON orcamento_venda FOR SELECT TO gestorcell_app
  USING (token = nullif(current_setting('app.orcamento_token', true), ''));
GRANT SELECT ON orcamento_venda TO gestorcell_app;
GRANT INSERT (empresa_id, numero, cliente_id, carrinho, resumo, total, validade, token) ON orcamento_venda TO gestorcell_app;
GRANT UPDATE (status, aceito_em, venda_id) ON orcamento_venda TO gestorcell_app;

-- Situação só anda para a frente: aberto → aceito → vendido; cancelar antes de vender.
CREATE FUNCTION orcamento_venda_situacao() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
       (OLD.status = 'aberto' AND NEW.status IN ('aceito', 'vendido', 'cancelado'))
    OR (OLD.status = 'aceito' AND NEW.status IN ('vendido', 'cancelado'))) THEN
    RAISE EXCEPTION 'ORCAMENTO_SITUACAO: o orçamento já está "%"', OLD.status USING ERRCODE = '23514';
  END IF;
  IF NEW.status = 'aceito' AND OLD.status = 'aberto' THEN
    NEW.aceito_em := coalesce(NEW.aceito_em, now());
  END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION orcamento_venda_situacao() FROM PUBLIC;
CREATE TRIGGER orcamento_venda_situacao BEFORE UPDATE ON orcamento_venda FOR EACH ROW EXECUTE FUNCTION orcamento_venda_situacao();

-- Orçamento pelo link (sem login): o resumo montado pela loja, a loja e a situação.
CREATE FUNCTION orcamento_publico(p_token text) RETURNS jsonb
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
    'numero', o.numero, 'status', o.status, 'validade', to_char(o.validade, 'YYYY-MM-DD'),
    'vencido', o.validade < (now() AT TIME ZONE 'America/Sao_Paulo')::date,
    'cliente', c.nome, 'resumo', o.resumo)
    INTO v_r
    FROM orcamento_venda o JOIN empresa e ON e.id = o.empresa_id
    LEFT JOIN pessoa c ON c.empresa_id = o.empresa_id AND c.id = o.cliente_id
   WHERE o.id = v_id;
  PERFORM set_config('app.empresa_id', '', true);
  RETURN v_r;
END
$$;
REVOKE ALL ON FUNCTION orcamento_publico(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION orcamento_publico(text) TO gestorcell_app;

-- Cliente toca em "Quero comprar": só orçamento aberto e dentro da validade.
CREATE FUNCTION aceitar_orcamento_publico(p_token text) RETURNS void
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa uuid;
  v_id      uuid;
  v_status  text;
  v_validade date;
BEGIN
  IF p_token IS NULL OR p_token !~ '^[A-Za-z0-9_-]{32,64}$' THEN
    RAISE EXCEPTION 'ORCAMENTO_NAO_ENCONTRADO: link inválido' USING ERRCODE = '23503';
  END IF;
  PERFORM set_config('app.orcamento_token', p_token, true);
  SELECT empresa_id, id, status, validade INTO v_empresa, v_id, v_status, v_validade FROM orcamento_venda WHERE token = p_token;
  PERFORM set_config('app.orcamento_token', '', true);
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'ORCAMENTO_NAO_ENCONTRADO: link inválido' USING ERRCODE = '23503';
  END IF;
  IF v_status = 'aceito' THEN
    RETURN;
  END IF;
  IF v_status <> 'aberto' THEN
    RAISE EXCEPTION 'ORCAMENTO_FECHADO: este orçamento não está mais aberto; fale com a loja' USING ERRCODE = '23514';
  END IF;
  IF v_validade < (now() AT TIME ZONE 'America/Sao_Paulo')::date THEN
    RAISE EXCEPTION 'ORCAMENTO_VENCIDO: este orçamento venceu; peça um novo à loja' USING ERRCODE = '23514';
  END IF;
  PERFORM set_config('app.empresa_id', v_empresa::text, true);
  UPDATE orcamento_venda SET status = 'aceito', aceito_em = now() WHERE id = v_id;
  PERFORM set_config('app.empresa_id', '', true);
END
$$;
REVOKE ALL ON FUNCTION aceitar_orcamento_publico(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION aceitar_orcamento_publico(text) TO gestorcell_app;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0039_orcamento_venda') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
