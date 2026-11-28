-- 0018 · Caixa da loja: abrir com o troco, suprimento, sangria e fechar com
-- conferência por forma de pagamento. Um caixa aberto por loja. Os
-- movimentos são somente inclusão e só entram com o caixa aberto; caixa
-- fechado não muda mais. As vendas (etapa 2-3) lançam movimentos aqui.

CREATE TABLE caixa (
  id                uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  empresa_id        uuid NOT NULL REFERENCES empresa (id),
  loja_id           uuid NOT NULL,
  status            text NOT NULL DEFAULT 'aberto' CHECK (status IN ('aberto', 'fechado')),
  aberto_por        uuid DEFAULT usuario_atual(),
  aberto_em         timestamptz NOT NULL DEFAULT now(),
  fechado_por       uuid,
  fechado_em        timestamptz,
  -- conferência do fechamento, por forma: { dinheiro, pix, debito, credito } em centavos
  esperado          jsonb,
  contado           jsonb,
  diferenca         bigint,
  motivo_diferenca  text CHECK (length(motivo_diferenca) <= 500),
  UNIQUE (empresa_id, id),
  FOREIGN KEY (empresa_id, loja_id) REFERENCES loja (empresa_id, id),
  FOREIGN KEY (empresa_id, aberto_por) REFERENCES usuario (empresa_id, id),
  FOREIGN KEY (empresa_id, fechado_por) REFERENCES usuario (empresa_id, id),
  CHECK ((status = 'aberto') = (fechado_em IS NULL)),
  CHECK (status = 'aberto' OR (esperado IS NOT NULL AND contado IS NOT NULL AND diferenca IS NOT NULL)),
  CHECK (coalesce(diferenca, 0) = 0 OR length(btrim(coalesce(motivo_diferenca, ''))) > 0)
);
CREATE UNIQUE INDEX caixa_um_aberto ON caixa (empresa_id, loja_id) WHERE status = 'aberto';
CREATE INDEX caixa_loja ON caixa (empresa_id, loja_id, aberto_em DESC);
CREATE INDEX caixa_aberto_por ON caixa (empresa_id, aberto_por);
CREATE INDEX caixa_fechado_por ON caixa (empresa_id, fechado_por);

CREATE TABLE caixa_movimento (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  empresa_id  uuid NOT NULL REFERENCES empresa (id),
  caixa_id    uuid NOT NULL,
  tipo        text NOT NULL CHECK (tipo IN ('abertura', 'suprimento', 'sangria', 'venda', 'estorno')),
  forma       text NOT NULL CHECK (forma IN ('dinheiro', 'pix', 'debito', 'credito')),
  valor       bigint NOT NULL CHECK (valor > 0),
  descricao   text CHECK (length(descricao) <= 200),
  -- venda ou outro registro que gerou o movimento
  origem_id   uuid,
  usuario_id  uuid DEFAULT usuario_atual(),
  criado_em   timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (empresa_id, caixa_id) REFERENCES caixa (empresa_id, id),
  FOREIGN KEY (empresa_id, usuario_id) REFERENCES usuario (empresa_id, id),
  -- abertura, suprimento e sangria são sempre em dinheiro; sangria precisa de motivo
  CHECK (tipo NOT IN ('abertura', 'suprimento', 'sangria') OR forma = 'dinheiro'),
  CHECK (tipo <> 'sangria' OR length(btrim(coalesce(descricao, ''))) > 0)
);
CREATE INDEX caixa_movimento_caixa ON caixa_movimento (empresa_id, caixa_id, criado_em);
CREATE INDEX caixa_movimento_usuario ON caixa_movimento (empresa_id, usuario_id);
CREATE INDEX caixa_movimento_origem ON caixa_movimento (empresa_id, origem_id) WHERE origem_id IS NOT NULL;
-- uma abertura por caixa
CREATE UNIQUE INDEX caixa_movimento_uma_abertura ON caixa_movimento (caixa_id) WHERE tipo = 'abertura';

CREATE TRIGGER caixa_movimento_somente_inclusao BEFORE UPDATE OR DELETE ON caixa_movimento
  FOR EACH ROW EXECUTE FUNCTION bloquear_alteracao();

-- Movimento só com o caixa aberto.
CREATE FUNCTION caixa_movimento_exigir_aberto() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM caixa WHERE empresa_id = NEW.empresa_id AND id = NEW.caixa_id AND status = 'aberto') THEN
    RAISE EXCEPTION 'CAIXA_FECHADO: este caixa já foi fechado; abra o caixa de novo' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION caixa_movimento_exigir_aberto() FROM PUBLIC;
CREATE TRIGGER caixa_movimento_aberto BEFORE INSERT ON caixa_movimento
  FOR EACH ROW EXECUTE FUNCTION caixa_movimento_exigir_aberto();

-- Caixa fechado não muda mais.
CREATE FUNCTION caixa_sem_alterar_fechado() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF OLD.status <> 'aberto' THEN
    RAISE EXCEPTION 'CAIXA_FECHADO: este caixa já foi fechado e não muda mais' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION caixa_sem_alterar_fechado() FROM PUBLIC;
CREATE TRIGGER caixa_fechado BEFORE UPDATE ON caixa FOR EACH ROW EXECUTE FUNCTION caixa_sem_alterar_fechado();

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['caixa', 'caixa_movimento'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON %I USING (empresa_id = empresa_atual()) WITH CHECK (empresa_id = empresa_atual())',
                   t || '_da_empresa', t);
  END LOOP;
END
$$;

GRANT SELECT ON caixa, caixa_movimento TO gestorcell_app;
GRANT INSERT (empresa_id, loja_id) ON caixa TO gestorcell_app;
GRANT UPDATE (status, fechado_por, fechado_em, esperado, contado, diferenca, motivo_diferenca) ON caixa TO gestorcell_app;
GRANT INSERT (empresa_id, caixa_id, tipo, forma, valor, descricao, origem_id) ON caixa_movimento TO gestorcell_app;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0018_caixa') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
