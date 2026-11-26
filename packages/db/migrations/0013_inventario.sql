-- 0013 · Inventário: conferir o estoque bipando.
--
-- * inventario: uma contagem por vez em cada loja (aberto → concluído ou
--   cancelado). Ao concluir guarda o resumo do resultado.
-- * inventario_leitura: cada código bipado (aparelho, produto ou não
--   encontrado). Só se inclui ou desfaz leitura enquanto o inventário está
--   aberto; o mesmo aparelho não entra duas vezes.

CREATE TABLE inventario (
  id             uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  empresa_id     uuid NOT NULL REFERENCES empresa (id),
  loja_id        uuid NOT NULL,
  status         text NOT NULL DEFAULT 'aberto' CHECK (status IN ('aberto', 'concluido', 'cancelado')),
  criado_por     uuid DEFAULT usuario_atual(),
  criado_em      timestamptz NOT NULL DEFAULT now(),
  concluido_por  uuid,
  concluido_em   timestamptz,
  resumo         jsonb,
  UNIQUE (empresa_id, id),
  FOREIGN KEY (empresa_id, loja_id) REFERENCES loja (empresa_id, id),
  FOREIGN KEY (empresa_id, criado_por) REFERENCES usuario (empresa_id, id),
  FOREIGN KEY (empresa_id, concluido_por) REFERENCES usuario (empresa_id, id),
  CHECK ((status = 'aberto') = (concluido_em IS NULL))
);
CREATE UNIQUE INDEX inventario_um_aberto ON inventario (empresa_id, loja_id) WHERE status = 'aberto';
CREATE INDEX inventario_loja ON inventario (empresa_id, loja_id, criado_em DESC);
CREATE INDEX inventario_criado_por ON inventario (empresa_id, criado_por);
CREATE INDEX inventario_concluido_por ON inventario (empresa_id, concluido_por);

CREATE TABLE inventario_leitura (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  empresa_id     uuid NOT NULL REFERENCES empresa (id),
  inventario_id  uuid NOT NULL,
  codigo         text NOT NULL CHECK (length(codigo) BETWEEN 1 AND 40),
  item_id        uuid,
  produto_id     uuid,
  quantidade     integer NOT NULL DEFAULT 1 CHECK (quantidade BETWEEN 1 AND 99999),
  usuario_id     uuid DEFAULT usuario_atual(),
  criado_em      timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (empresa_id, inventario_id) REFERENCES inventario (empresa_id, id),
  FOREIGN KEY (empresa_id, item_id) REFERENCES item_serializado (empresa_id, id),
  FOREIGN KEY (empresa_id, produto_id) REFERENCES produto (empresa_id, id),
  FOREIGN KEY (empresa_id, usuario_id) REFERENCES usuario (empresa_id, id),
  CHECK (num_nonnulls(item_id, produto_id) <= 1),
  CHECK (item_id IS NULL OR quantidade = 1)
);
CREATE UNIQUE INDEX inventario_leitura_aparelho ON inventario_leitura (inventario_id, item_id) WHERE item_id IS NOT NULL;
CREATE INDEX inventario_leitura_inventario ON inventario_leitura (empresa_id, inventario_id, criado_em DESC);
CREATE INDEX inventario_leitura_item ON inventario_leitura (empresa_id, item_id) WHERE item_id IS NOT NULL;
CREATE INDEX inventario_leitura_produto ON inventario_leitura (empresa_id, produto_id) WHERE produto_id IS NOT NULL;
CREATE INDEX inventario_leitura_usuario ON inventario_leitura (empresa_id, usuario_id);

-- Leitura só com o inventário aberto (incluir e desfazer).
CREATE FUNCTION inventario_leitura_exigir_aberto() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE v_status text;
BEGIN
  SELECT status INTO v_status FROM inventario
   WHERE empresa_id = coalesce(NEW.empresa_id, OLD.empresa_id) AND id = coalesce(NEW.inventario_id, OLD.inventario_id);
  IF v_status IS DISTINCT FROM 'aberto' THEN
    RAISE EXCEPTION 'INVENTARIO_FECHADO: este inventário já foi concluído ou cancelado' USING ERRCODE = '23514';
  END IF;
  RETURN coalesce(NEW, OLD);
END
$$;
REVOKE ALL ON FUNCTION inventario_leitura_exigir_aberto() FROM PUBLIC;
CREATE TRIGGER inventario_leitura_aberto BEFORE INSERT OR DELETE ON inventario_leitura
  FOR EACH ROW EXECUTE FUNCTION inventario_leitura_exigir_aberto();

-- Inventário concluído ou cancelado não volta a abrir.
CREATE FUNCTION inventario_sem_reabrir() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF OLD.status <> 'aberto' THEN
    RAISE EXCEPTION 'INVENTARIO_FECHADO: este inventário já foi concluído ou cancelado' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION inventario_sem_reabrir() FROM PUBLIC;
CREATE TRIGGER inventario_fechado BEFORE UPDATE ON inventario FOR EACH ROW EXECUTE FUNCTION inventario_sem_reabrir();

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['inventario', 'inventario_leitura'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON %I USING (empresa_id = empresa_atual()) WITH CHECK (empresa_id = empresa_atual())',
                   t || '_da_empresa', t);
  END LOOP;
END
$$;

GRANT SELECT ON inventario, inventario_leitura TO gestorcell_app;
GRANT INSERT (empresa_id, loja_id) ON inventario TO gestorcell_app;
GRANT UPDATE (status, concluido_por, concluido_em, resumo) ON inventario TO gestorcell_app;
GRANT INSERT (empresa_id, inventario_id, codigo, item_id, produto_id, quantidade) ON inventario_leitura TO gestorcell_app;
GRANT DELETE ON inventario_leitura TO gestorcell_app;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0013_inventario') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
