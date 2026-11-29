-- 0030 · Contas onde o dinheiro fica (caixa da loja, bancos, conta da
-- maquininha): saldo pelo extrato (somente inclusão), transferência entre
-- contas, baixa de conta a pagar/receber numa conta escolhida e, no
-- fechamento do caixa, o Pix conferido vai para a conta do Pix e o dinheiro
-- do dia para a conta do dinheiro. Toda empresa começa com "Caixa da loja"
-- e "Conta bancária".

CREATE TABLE conta_financeira (
  id          uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  empresa_id  uuid NOT NULL REFERENCES empresa (id),
  nome        text NOT NULL CHECK (length(btrim(nome)) BETWEEN 2 AND 60),
  tipo        text NOT NULL CHECK (tipo IN ('caixa', 'banco', 'maquininha')),
  ativa       boolean NOT NULL DEFAULT true,
  criado_em   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id)
);
CREATE UNIQUE INDEX conta_financeira_nome ON conta_financeira (empresa_id, lower(nome));

CREATE TABLE conta_movimento (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  empresa_id  uuid NOT NULL REFERENCES empresa (id),
  conta_id    uuid NOT NULL,
  origem      text NOT NULL CHECK (origem IN ('saldo_inicial', 'baixa', 'transferencia', 'caixa')),
  valor       bigint NOT NULL CHECK (valor <> 0),
  descricao   text NOT NULL CHECK (length(btrim(descricao)) BETWEEN 1 AND 200),
  data        date NOT NULL,
  origem_id   uuid,
  grupo_id    uuid,
  usuario_id  uuid DEFAULT usuario_atual(),
  criado_em   timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (empresa_id, conta_id) REFERENCES conta_financeira (empresa_id, id),
  FOREIGN KEY (empresa_id, usuario_id) REFERENCES usuario (empresa_id, id)
);
CREATE INDEX conta_movimento_conta ON conta_movimento (empresa_id, conta_id, data, id);
CREATE INDEX conta_movimento_origem ON conta_movimento (empresa_id, origem_id) WHERE origem_id IS NOT NULL;
CREATE INDEX conta_movimento_usuario ON conta_movimento (empresa_id, usuario_id);
CREATE TRIGGER conta_movimento_somente_inclusao BEFORE UPDATE OR DELETE ON conta_movimento
  FOR EACH ROW EXECUTE FUNCTION bloquear_alteracao();

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['conta_financeira', 'conta_movimento'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON %I USING (empresa_id = empresa_atual()) WITH CHECK (empresa_id = empresa_atual())',
                   t || '_da_empresa', t);
  END LOOP;
END
$$;
GRANT SELECT ON conta_financeira, conta_movimento TO gestorcell_app;
GRANT UPDATE (nome, ativa) ON conta_financeira TO gestorcell_app;

-- Contas padrão de cada forma que passa pelo caixa.
ALTER TABLE empresa
  ADD COLUMN conta_dinheiro_id uuid,
  ADD COLUMN conta_pix_id      uuid,
  ADD CONSTRAINT empresa_conta_dinheiro_fk FOREIGN KEY (id, conta_dinheiro_id) REFERENCES conta_financeira (empresa_id, id),
  ADD CONSTRAINT empresa_conta_pix_fk FOREIGN KEY (id, conta_pix_id) REFERENCES conta_financeira (empresa_id, id);
GRANT UPDATE (conta_dinheiro_id, conta_pix_id) ON empresa TO gestorcell_app;

-- Cria as contas iniciais de uma empresa (a empresa da sessão já está ligada).
CREATE FUNCTION criar_contas_iniciais(p_empresa uuid) RETURNS void
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  v_caixa uuid;
  v_banco uuid;
BEGIN
  INSERT INTO conta_financeira (empresa_id, nome, tipo) VALUES (p_empresa, 'Caixa da loja', 'caixa') RETURNING id INTO v_caixa;
  INSERT INTO conta_financeira (empresa_id, nome, tipo) VALUES (p_empresa, 'Conta bancária', 'banco') RETURNING id INTO v_banco;
  UPDATE empresa SET conta_dinheiro_id = v_caixa, conta_pix_id = v_banco WHERE id = p_empresa;
END
$$;
REVOKE ALL ON FUNCTION criar_contas_iniciais(uuid) FROM PUBLIC;

-- Roda dentro de criar_empresa (dono, com app.empresa_id já definido).
CREATE FUNCTION empresa_criar_contas() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  PERFORM criar_contas_iniciais(NEW.id);
  RETURN NULL;
END
$$;
REVOKE ALL ON FUNCTION empresa_criar_contas() FROM PUBLIC;
CREATE TRIGGER empresa_contas_iniciais AFTER INSERT ON empresa
  FOR EACH ROW EXECUTE FUNCTION empresa_criar_contas();

DO $$
DECLARE e record;
BEGIN
  FOR e IN SELECT id FROM empresa WHERE conta_dinheiro_id IS NULL LOOP
    PERFORM set_config('app.empresa_id', e.id::text, true);
    PERFORM criar_contas_iniciais(e.id);
  END LOOP;
  PERFORM set_config('app.empresa_id', '', true);
END
$$;

CREATE FUNCTION criar_conta_financeira(p_nome text, p_tipo text, p_saldo bigint) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa uuid := exigir_empresa();
  v_id      uuid;
  v_nome    text := regexp_replace(btrim(coalesce(p_nome, '')), '\s+', ' ', 'g');
BEGIN
  IF EXISTS (SELECT 1 FROM conta_financeira WHERE empresa_id = v_empresa AND lower(nome) = lower(v_nome)) THEN
    RAISE EXCEPTION 'CONTA_DUPLICADA: já existe a conta "%"', v_nome USING ERRCODE = '23505';
  END IF;
  INSERT INTO conta_financeira (empresa_id, nome, tipo) VALUES (v_empresa, v_nome, p_tipo) RETURNING id INTO v_id;
  IF coalesce(p_saldo, 0) <> 0 THEN
    INSERT INTO conta_movimento (empresa_id, conta_id, origem, valor, descricao, data)
    VALUES (v_empresa, v_id, 'saldo_inicial', p_saldo, 'Saldo inicial', (now() AT TIME ZONE 'America/Sao_Paulo')::date);
  END IF;
  INSERT INTO auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
  VALUES (v_empresa, usuario_atual(), 'criar', 'conta_financeira', v_id::text, jsonb_build_object('nome', v_nome, 'saldo', p_saldo));
  RETURN v_id;
END
$$;
REVOKE ALL ON FUNCTION criar_conta_financeira(text, text, bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION criar_conta_financeira(text, text, bigint) TO gestorcell_app;

CREATE FUNCTION transferir_entre_contas(p_de uuid, p_para uuid, p_valor bigint, p_data date, p_descricao text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa uuid := exigir_empresa();
  v_de      text;
  v_para    text;
  v_grupo   uuid := gen_random_uuid();
  v_desc    text := nullif(left(btrim(coalesce(p_descricao, '')), 120), '');
BEGIN
  IF p_de = p_para THEN
    RAISE EXCEPTION 'TRANSFERENCIA_MESMA_CONTA: escolha contas diferentes' USING ERRCODE = '22023';
  END IF;
  IF p_valor IS NULL OR p_valor <= 0 THEN
    RAISE EXCEPTION 'TRANSFERENCIA_VALOR: o valor precisa ser maior que zero' USING ERRCODE = '22023';
  END IF;
  IF p_data IS NULL OR p_data > (now() AT TIME ZONE 'America/Sao_Paulo')::date THEN
    RAISE EXCEPTION 'TRANSFERENCIA_DATA: a data não pode ser no futuro' USING ERRCODE = '22023';
  END IF;
  SELECT nome INTO v_de FROM conta_financeira WHERE empresa_id = v_empresa AND id = p_de AND ativa;
  SELECT nome INTO v_para FROM conta_financeira WHERE empresa_id = v_empresa AND id = p_para AND ativa;
  IF v_de IS NULL OR v_para IS NULL THEN
    RAISE EXCEPTION 'CONTA_NAO_ENCONTRADA: escolha contas ativas da loja' USING ERRCODE = '23503';
  END IF;
  INSERT INTO conta_movimento (empresa_id, conta_id, origem, valor, descricao, data, grupo_id)
  VALUES (v_empresa, p_de, 'transferencia', -p_valor, left('Transferência para ' || v_para || coalesce(' · ' || v_desc, ''), 200), p_data, v_grupo),
         (v_empresa, p_para, 'transferencia', p_valor, left('Transferência de ' || v_de || coalesce(' · ' || v_desc, ''), 200), p_data, v_grupo);
  INSERT INTO auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
  VALUES (v_empresa, usuario_atual(), 'transferir', 'conta_financeira', v_grupo::text, jsonb_build_object('de', p_de, 'para', p_para, 'valor', p_valor));
END
$$;
REVOKE ALL ON FUNCTION transferir_entre_contas(uuid, uuid, bigint, date, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION transferir_entre_contas(uuid, uuid, bigint, date, text) TO gestorcell_app;

-- Baixa numa conta: a conta a receber entra, a conta a pagar sai.
CREATE FUNCTION baixar_lancamento(p_id uuid, p_valor bigint, p_data date, p_obs text, p_conta uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa uuid := exigir_empresa();
  v_l       lancamento%ROWTYPE;
  v_r       jsonb;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM conta_financeira WHERE empresa_id = v_empresa AND id = p_conta AND ativa) THEN
    RAISE EXCEPTION 'CONTA_NAO_ENCONTRADA: escolha a conta de onde sai ou para onde vai o dinheiro' USING ERRCODE = '23503';
  END IF;
  v_r := baixar_lancamento(p_id, p_valor, p_data, p_obs);
  SELECT * INTO v_l FROM lancamento WHERE empresa_id = v_empresa AND id = p_id;
  INSERT INTO conta_movimento (empresa_id, conta_id, origem, valor, descricao, data, origem_id)
  VALUES (v_empresa, p_conta, 'baixa', CASE WHEN v_l.tipo = 'receber' THEN p_valor ELSE -p_valor END, left(v_l.descricao, 200), p_data, p_id);
  RETURN v_r;
END
$$;
REVOKE ALL ON FUNCTION baixar_lancamento(uuid, bigint, date, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION baixar_lancamento(uuid, bigint, date, text, uuid) TO gestorcell_app;

-- Fechamento do caixa: o Pix conferido vai para a conta do Pix; o dinheiro do
-- dia (contado − troco − suprimentos + sangrias) para a conta do dinheiro.
CREATE FUNCTION caixa_lancar_nas_contas() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_e        empresa%ROWTYPE;
  v_pix      bigint := coalesce((NEW.contado ->> 'pix')::bigint, 0);
  v_dinheiro bigint;
  v_data     date := (NEW.fechado_em AT TIME ZONE 'America/Sao_Paulo')::date;
  v_rotulo   text := 'Fechamento do caixa de ' || to_char(NEW.aberto_em AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI');
BEGIN
  IF NOT (NEW.status = 'fechado' AND OLD.status = 'aberto') THEN
    RETURN NULL;
  END IF;
  SELECT * INTO v_e FROM empresa WHERE id = NEW.empresa_id;
  SELECT coalesce((NEW.contado ->> 'dinheiro')::bigint, 0)
         - coalesce(sum(valor) FILTER (WHERE tipo IN ('abertura', 'suprimento')), 0)
         + coalesce(sum(valor) FILTER (WHERE tipo = 'sangria'), 0)
    INTO v_dinheiro
    FROM caixa_movimento WHERE empresa_id = NEW.empresa_id AND caixa_id = NEW.id AND forma = 'dinheiro';
  IF v_e.conta_pix_id IS NOT NULL AND v_pix <> 0 THEN
    INSERT INTO conta_movimento (empresa_id, conta_id, origem, valor, descricao, data, origem_id, usuario_id)
    VALUES (NEW.empresa_id, v_e.conta_pix_id, 'caixa', v_pix, v_rotulo || ' · Pix', v_data, NEW.id, NEW.fechado_por);
  END IF;
  IF v_e.conta_dinheiro_id IS NOT NULL AND v_dinheiro <> 0 THEN
    INSERT INTO conta_movimento (empresa_id, conta_id, origem, valor, descricao, data, origem_id, usuario_id)
    VALUES (NEW.empresa_id, v_e.conta_dinheiro_id, 'caixa', v_dinheiro, v_rotulo || ' · dinheiro', v_data, NEW.id, NEW.fechado_por);
  END IF;
  RETURN NULL;
END
$$;
REVOKE ALL ON FUNCTION caixa_lancar_nas_contas() FROM PUBLIC;
CREATE TRIGGER caixa_contas AFTER UPDATE OF status ON caixa FOR EACH ROW EXECUTE FUNCTION caixa_lancar_nas_contas();

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0030_contas_dinheiro') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
