-- 0023 · Ordem de serviço (assistência): abertura no balcão. Cliente,
-- aparelho (do estoque/histórico ou só descrito), defeitos da lista, relato,
-- checklist de entrada, senha ou desenho (cifrados pelo servidor: o banco
-- nunca vê o texto), acessórios deixados, risco do reparo, previsão e técnico.
-- Histórico da OS somente inclusão (status e anotações). O cliente acompanha
-- pelo link (token), no mesmo padrão do recibo.

ALTER TABLE empresa
  ADD COLUMN os_dias_retirada smallint NOT NULL DEFAULT 90 CHECK (os_dias_retirada BETWEEN 30 AND 365);

CREATE TABLE os (
  id                uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  empresa_id        uuid NOT NULL REFERENCES empresa (id),
  loja_id           uuid NOT NULL,
  numero            bigint NOT NULL,
  tipo              text NOT NULL DEFAULT 'nova' CHECK (tipo IN ('nova', 'garantia')),
  os_origem_id      uuid,
  cliente_id        uuid NOT NULL,
  item_id           uuid,
  modelo_id         text REFERENCES modelo (id),
  aparelho          text NOT NULL CHECK (length(btrim(aparelho)) BETWEEN 2 AND 120),
  imei              text CHECK (imei ~ '^\d{15}$'),
  serial            text CHECK (serial ~ '^[A-Z0-9]{6,20}$'),
  defeitos          text[] NOT NULL DEFAULT '{}' CHECK (cardinality(defeitos) <= 10),
  relato            text CHECK (length(relato) <= 1000),
  checklist         jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(checklist) = 'object' AND length(checklist::text) <= 2000),
  senha_tipo        text NOT NULL DEFAULT 'nenhuma' CHECK (senha_tipo IN ('nenhuma', 'senha', 'padrao')),
  senha_cifrada     text CHECK (senha_cifrada ~ '^v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$' AND length(senha_cifrada) <= 500),
  acessorios        text CHECK (length(acessorios) <= 300),
  risco             text CHECK (length(risco) <= 500),
  previsao          date,
  tecnico_id        uuid,
  status            text NOT NULL DEFAULT 'orcamento'
                    CHECK (status IN ('orcamento', 'aguardando_aprovacao', 'aguardando_peca', 'em_reparo', 'pronto', 'entregue', 'sem_conserto')),
  acompanhar_token  text UNIQUE CHECK (acompanhar_token ~ '^[A-Za-z0-9_-]{32,64}$'),
  criado_por        uuid DEFAULT usuario_atual(),
  criado_em         timestamptz NOT NULL DEFAULT now(),
  atualizado_em     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id),
  UNIQUE (empresa_id, numero),
  FOREIGN KEY (empresa_id, loja_id) REFERENCES loja (empresa_id, id),
  FOREIGN KEY (empresa_id, cliente_id) REFERENCES pessoa (empresa_id, id),
  FOREIGN KEY (empresa_id, item_id) REFERENCES item_serializado (empresa_id, id),
  FOREIGN KEY (empresa_id, tecnico_id) REFERENCES usuario (empresa_id, id),
  FOREIGN KEY (empresa_id, criado_por) REFERENCES usuario (empresa_id, id),
  FOREIGN KEY (empresa_id, os_origem_id) REFERENCES os (empresa_id, id),
  CHECK ((senha_tipo = 'nenhuma') = (senha_cifrada IS NULL)),
  CHECK ((tipo = 'garantia') = (os_origem_id IS NOT NULL))
);
CREATE INDEX os_status ON os (empresa_id, status, criado_em DESC);
CREATE INDEX os_cliente ON os (empresa_id, cliente_id);
CREATE INDEX os_imei ON os (empresa_id, imei) WHERE imei IS NOT NULL;
CREATE INDEX os_item ON os (empresa_id, item_id) WHERE item_id IS NOT NULL;
CREATE INDEX os_tecnico ON os (empresa_id, tecnico_id) WHERE tecnico_id IS NOT NULL;
CREATE INDEX os_origem ON os (empresa_id, os_origem_id) WHERE os_origem_id IS NOT NULL;
CREATE INDEX os_criado_por ON os (empresa_id, criado_por);
CREATE INDEX os_loja ON os (empresa_id, loja_id);
CREATE TRIGGER os_atualizado BEFORE UPDATE ON os FOR EACH ROW EXECUTE FUNCTION tocar_atualizado_em();

CREATE TABLE os_historico (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  empresa_id  uuid NOT NULL REFERENCES empresa (id),
  os_id       uuid NOT NULL,
  status_de   text,
  status_para text,
  nota        text CHECK (length(nota) <= 1000),
  usuario_id  uuid DEFAULT usuario_atual(),
  criado_em   timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (empresa_id, os_id) REFERENCES os (empresa_id, id),
  FOREIGN KEY (empresa_id, usuario_id) REFERENCES usuario (empresa_id, id),
  CHECK (status_para IS NOT NULL OR length(btrim(coalesce(nota, ''))) > 0)
);
CREATE INDEX os_historico_os ON os_historico (empresa_id, os_id, criado_em);
CREATE INDEX os_historico_usuario ON os_historico (empresa_id, usuario_id);
CREATE TRIGGER os_historico_somente_inclusao BEFORE UPDATE OR DELETE ON os_historico
  FOR EACH ROW EXECUTE FUNCTION bloquear_alteracao();

-- Abertura e mudança de status entram sozinhas no histórico. Roda como dono:
-- a aplicação só inclui anotações (não forja mudança de situação); o dono
-- também passa pela RLS forçada, com a empresa da sessão.
CREATE FUNCTION os_registrar_historico() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO os_historico (empresa_id, os_id, status_de, status_para)
    VALUES (NEW.empresa_id, NEW.id, CASE WHEN TG_OP = 'UPDATE' THEN OLD.status END, NEW.status);
  END IF;
  RETURN NULL;
END
$$;
REVOKE ALL ON FUNCTION os_registrar_historico() FROM PUBLIC;
CREATE TRIGGER os_historico_status AFTER INSERT OR UPDATE OF status ON os
  FOR EACH ROW EXECUTE FUNCTION os_registrar_historico();

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['os', 'os_historico'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON %I USING (empresa_id = empresa_atual()) WITH CHECK (empresa_id = empresa_atual())',
                   t || '_da_empresa', t);
  END LOOP;
END
$$;
-- link do cliente: só a OS do token ligado nesta transação
CREATE POLICY os_por_token ON os FOR SELECT TO gestorcell_app
  USING (acompanhar_token IS NOT NULL AND acompanhar_token = nullif(current_setting('app.os_token', true), ''));

GRANT SELECT ON os, os_historico TO gestorcell_app;
GRANT INSERT (empresa_id, loja_id, numero, tipo, os_origem_id, cliente_id, item_id, modelo_id, aparelho, imei, serial, defeitos,
              relato, checklist, senha_tipo, senha_cifrada, acessorios, risco, previsao, tecnico_id) ON os TO gestorcell_app;
GRANT UPDATE (status, tecnico_id, previsao, risco, acompanhar_token) ON os TO gestorcell_app;
GRANT INSERT (empresa_id, os_id, nota) ON os_historico TO gestorcell_app;

-- OS para o link do cliente: sem senha, sem dados internos.
CREATE FUNCTION os_publica(p_token text) RETURNS jsonb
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
                  FROM os_historico h WHERE h.os_id = o.id AND h.status_para IS NOT NULL))
    INTO v_r
    FROM os o JOIN empresa e ON e.id = o.empresa_id JOIN pessoa c ON c.empresa_id = o.empresa_id AND c.id = o.cliente_id
   WHERE o.id = v_os;
  PERFORM set_config('app.empresa_id', '', true);
  PERFORM set_config('app.os_token', '', true);
  RETURN v_r;
END
$$;
REVOKE ALL ON FUNCTION os_publica(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION os_publica(text) TO gestorcell_app;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0023_os') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
