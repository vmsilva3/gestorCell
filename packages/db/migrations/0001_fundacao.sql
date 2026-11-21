-- 0001 · Fundação: empresas, lojas, perfis, usuários, pessoas, catálogo,
-- estoque por IMEI, entrada de aparelhos, contas a pagar, numeração e auditoria.
--
-- Regras gerais
-- * Dinheiro em centavos (bigint). Nunca numeric com casas decimais na aplicação.
-- * Toda tabela de cliente tem empresa_id e Row Level Security FORÇADA.
--   A empresa da sessão vem de set_config('app.empresa_id', <uuid>, true),
--   sempre local à transação (funciona com pool de conexões).
-- * Chaves estrangeiras entre tabelas de cliente são compostas (empresa_id, id),
--   porque FK não passa pela RLS: sem isso daria para apontar para a loja de
--   outra empresa.
-- * A aplicação conecta com um usuário membro de gestorcell_app, que NÃO é dono
--   das tabelas. Dono e superusuário ignoram RLS.

-- ---------------------------------------------------------------------------
-- Papel da aplicação
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gestorcell_app') THEN
    CREATE ROLE gestorcell_app NOLOGIN;
  END IF;
END
$$;

-- ---------------------------------------------------------------------------
-- Contexto da sessão
-- ---------------------------------------------------------------------------
CREATE FUNCTION empresa_atual() RETURNS uuid
LANGUAGE sql STABLE PARALLEL SAFE AS $$
  SELECT nullif(current_setting('app.empresa_id', true), '')::uuid
$$;

CREATE FUNCTION usuario_atual() RETURNS uuid
LANGUAGE sql STABLE PARALLEL SAFE AS $$
  SELECT nullif(current_setting('app.usuario_id', true), '')::uuid
$$;

CREATE FUNCTION exigir_empresa() RETURNS uuid
LANGUAGE plpgsql STABLE AS $$
DECLARE v uuid := empresa_atual();
BEGIN
  IF v IS NULL THEN
    RAISE EXCEPTION 'SEM_EMPRESA: nenhuma empresa definida na sessão' USING ERRCODE = '42501';
  END IF;
  RETURN v;
END
$$;

CREATE FUNCTION tocar_atualizado_em() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.atualizado_em := now();
  RETURN NEW;
END
$$;

-- ---------------------------------------------------------------------------
-- Empresas, lojas, perfis e usuários
-- ---------------------------------------------------------------------------
CREATE TABLE empresa (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome       text NOT NULL CHECK (length(btrim(nome)) BETWEEN 1 AND 120),
  cnpj       text CHECK (cnpj ~ '^\d{14}$'),
  fuso       text NOT NULL DEFAULT 'America/Sao_Paulo',
  criado_em  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE loja (
  id            uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  empresa_id    uuid NOT NULL REFERENCES empresa (id),
  nome          text NOT NULL CHECK (length(btrim(nome)) BETWEEN 1 AND 120),
  ativa         boolean NOT NULL DEFAULT true,
  criado_em     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id)
);

CREATE TABLE perfil (
  id          uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  empresa_id  uuid NOT NULL REFERENCES empresa (id),
  nome        text NOT NULL CHECK (length(btrim(nome)) BETWEEN 1 AND 60),
  permissoes  text[] NOT NULL DEFAULT '{}',
  UNIQUE (empresa_id, id),
  UNIQUE (empresa_id, nome)
);

CREATE TABLE usuario (
  id          uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  empresa_id  uuid NOT NULL REFERENCES empresa (id),
  perfil_id   uuid NOT NULL,
  nome        text NOT NULL CHECK (length(btrim(nome)) BETWEEN 1 AND 120),
  email       text NOT NULL CHECK (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  auth_id     text,
  ativo       boolean NOT NULL DEFAULT true,
  criado_em   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id),
  FOREIGN KEY (empresa_id, perfil_id) REFERENCES perfil (empresa_id, id)
);
CREATE UNIQUE INDEX usuario_email_por_empresa ON usuario (empresa_id, lower(email));
CREATE UNIQUE INDEX usuario_auth_id ON usuario (auth_id) WHERE auth_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- Pessoas (clientes e fornecedores no mesmo cadastro)
-- ---------------------------------------------------------------------------
CREATE TABLE pessoa (
  id             uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  empresa_id     uuid NOT NULL REFERENCES empresa (id),
  nome           text NOT NULL CHECK (length(btrim(nome)) BETWEEN 1 AND 160),
  tipo_pessoa    text NOT NULL DEFAULT 'PF' CHECK (tipo_pessoa IN ('PF', 'PJ')),
  documento      text CHECK (documento ~ '^(\d{11}|\d{14})$'),
  whatsapp       text CHECK (whatsapp ~ '^\d{10,13}$'),
  eh_cliente     boolean NOT NULL DEFAULT false,
  eh_fornecedor  boolean NOT NULL DEFAULT false,
  origem         text,
  exemplo        boolean NOT NULL DEFAULT false,
  criado_em      timestamptz NOT NULL DEFAULT now(),
  atualizado_em  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id),
  CHECK (eh_cliente OR eh_fornecedor)
);
CREATE INDEX pessoa_nome ON pessoa (empresa_id, lower(nome));
CREATE UNIQUE INDEX pessoa_documento ON pessoa (empresa_id, documento) WHERE documento IS NOT NULL;
CREATE TRIGGER pessoa_atualizado BEFORE UPDATE ON pessoa FOR EACH ROW EXECUTE FUNCTION tocar_atualizado_em();

-- ---------------------------------------------------------------------------
-- Catálogo (compartilhado entre empresas, mantido por nós)
-- ---------------------------------------------------------------------------
CREATE TABLE marca (
  id    smallint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nome  text NOT NULL UNIQUE
);

CREATE TABLE modelo (
  id            text PRIMARY KEY CHECK (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  marca_id      smallint NOT NULL REFERENCES marca (id),
  categoria     text NOT NULL CHECK (categoria IN ('celular', 'tablet', 'notebook', 'relogio', 'outro')),
  nome          text NOT NULL,
  capacidade_gb integer CHECK (capacidade_gb > 0),
  cor           text,
  ativo         boolean NOT NULL DEFAULT true
);
CREATE INDEX modelo_busca ON modelo (lower(nome));

-- ---------------------------------------------------------------------------
-- Numeração por empresa (vendas, OS, entradas), com início configurável
-- ---------------------------------------------------------------------------
CREATE TABLE contador (
  empresa_id  uuid NOT NULL REFERENCES empresa (id),
  chave       text NOT NULL CHECK (chave IN ('venda', 'os', 'entrada')),
  proximo     bigint NOT NULL DEFAULT 1 CHECK (proximo > 0),
  PRIMARY KEY (empresa_id, chave)
);

-- Reserva o próximo número. O UPDATE trava a linha até o fim da transação,
-- então duas entradas simultâneas nunca recebem o mesmo número.
CREATE FUNCTION proximo_numero(p_chave text) RETURNS bigint
LANGUAGE plpgsql AS $$
DECLARE
  v_empresa uuid := exigir_empresa();
  v_numero  bigint;
BEGIN
  INSERT INTO contador (empresa_id, chave) VALUES (v_empresa, p_chave) ON CONFLICT DO NOTHING;
  UPDATE contador SET proximo = proximo + 1
   WHERE empresa_id = v_empresa AND chave = p_chave
  RETURNING proximo - 1 INTO v_numero;
  RETURN v_numero;
END
$$;

-- "Começar a partir de": só para frente, para nunca repetir número já usado.
CREATE FUNCTION definir_numeracao(p_chave text, p_inicio bigint) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_empresa uuid := exigir_empresa();
  v_atual   bigint;
BEGIN
  INSERT INTO contador (empresa_id, chave) VALUES (v_empresa, p_chave) ON CONFLICT DO NOTHING;
  SELECT proximo INTO v_atual FROM contador WHERE empresa_id = v_empresa AND chave = p_chave FOR UPDATE;
  IF p_inicio < v_atual THEN
    RAISE EXCEPTION 'NUMERACAO_MENOR: o próximo número já é %, escolha % ou mais', v_atual, v_atual
      USING ERRCODE = '22023';
  END IF;
  UPDATE contador SET proximo = p_inicio WHERE empresa_id = v_empresa AND chave = p_chave;
END
$$;

-- ---------------------------------------------------------------------------
-- Entradas de aparelhos
-- ---------------------------------------------------------------------------
CREATE TABLE entrada (
  id              uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  empresa_id      uuid NOT NULL REFERENCES empresa (id),
  loja_id         uuid NOT NULL,
  numero          bigint NOT NULL,
  tipo            text NOT NULL CHECK (tipo IN ('compra', 'troca', 'ajuste')),
  fornecedor_id   uuid,
  data            date NOT NULL,
  custos_extras   bigint NOT NULL DEFAULT 0 CHECK (custos_extras >= 0),
  total           bigint NOT NULL CHECK (total >= 0),
  observacao      text,
  usuario_id      uuid,
  exemplo         boolean NOT NULL DEFAULT false,
  criado_em       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id),
  UNIQUE (empresa_id, numero),
  FOREIGN KEY (empresa_id, loja_id) REFERENCES loja (empresa_id, id),
  FOREIGN KEY (empresa_id, fornecedor_id) REFERENCES pessoa (empresa_id, id),
  FOREIGN KEY (empresa_id, usuario_id) REFERENCES usuario (empresa_id, id)
);

-- ---------------------------------------------------------------------------
-- Aparelhos (um registro por IMEI ou número de série)
-- ---------------------------------------------------------------------------
-- Mantida igual a STATUS_EM_ESTOQUE em packages/core/src/estoque.ts (há teste).
CREATE FUNCTION status_em_estoque() RETURNS text[]
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT ARRAY['em_revisao', 'disponivel', 'reservado', 'em_conserto', 'devolvido']::text[]
$$;

CREATE TABLE transicao_status (
  de    text NOT NULL,
  para  text NOT NULL,
  PRIMARY KEY (de, para)
);
-- Mantida igual a TRANSICOES em packages/core/src/estoque.ts (há teste).
-- transicoes:inicio
INSERT INTO transicao_status (de, para) VALUES
  ('em_revisao', 'disponivel'), ('em_revisao', 'em_conserto'), ('em_revisao', 'baixado'),
  ('disponivel', 'reservado'), ('disponivel', 'vendido'), ('disponivel', 'em_revisao'),
  ('disponivel', 'em_conserto'), ('disponivel', 'baixado'),
  ('reservado', 'disponivel'), ('reservado', 'vendido'), ('reservado', 'baixado'),
  ('em_conserto', 'em_revisao'), ('em_conserto', 'disponivel'), ('em_conserto', 'baixado'),
  ('vendido', 'devolvido'),
  ('devolvido', 'em_revisao'), ('devolvido', 'disponivel'), ('devolvido', 'baixado');
-- transicoes:fim

CREATE TABLE item_serializado (
  id             uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  empresa_id     uuid NOT NULL REFERENCES empresa (id),
  loja_id        uuid NOT NULL,
  modelo_id      text NOT NULL REFERENCES modelo (id),
  entrada_id     uuid,
  imei1          text CHECK (imei1 ~ '^\d{15}$'),
  imei2          text CHECK (imei2 ~ '^\d{15}$'),
  serial         text CHECK (serial ~ '^[A-Z0-9]{6,20}$'),
  condicao       text NOT NULL CHECK (condicao IN ('lacrado', 'seminovo', 'usado')),
  bateria        smallint CHECK (bateria BETWEEN 0 AND 100),
  custo          bigint NOT NULL CHECK (custo >= 0),
  custo_extra    bigint NOT NULL DEFAULT 0 CHECK (custo_extra >= 0),
  preco          bigint CHECK (preco >= 0),
  status         text NOT NULL DEFAULT 'disponivel'
                 CHECK (status IN ('em_revisao', 'disponivel', 'reservado', 'em_conserto', 'vendido', 'devolvido', 'baixado')),
  motivo_baixa   text,
  etiquetas      text[] NOT NULL DEFAULT '{}',
  garantia_fim   date,
  observacao     text,
  exemplo        boolean NOT NULL DEFAULT false,
  criado_em      timestamptz NOT NULL DEFAULT now(),
  atualizado_em  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id),
  FOREIGN KEY (empresa_id, loja_id) REFERENCES loja (empresa_id, id),
  FOREIGN KEY (empresa_id, entrada_id) REFERENCES entrada (empresa_id, id),
  CHECK (imei1 IS NOT NULL OR serial IS NOT NULL),
  CHECK (imei2 IS NULL OR imei1 IS NOT NULL),
  CHECK (imei2 IS NULL OR imei2 <> imei1),
  CHECK (status <> 'baixado' OR motivo_baixa IS NOT NULL)
);
-- Um IMEI/serial só uma vez entre os aparelhos em estoque da mesma empresa.
-- Vendido e baixado ficam fora: o mesmo aparelho pode voltar numa troca.
CREATE UNIQUE INDEX item_imei1_em_estoque ON item_serializado (empresa_id, imei1)
  WHERE imei1 IS NOT NULL AND status = ANY (status_em_estoque());
CREATE UNIQUE INDEX item_imei2_em_estoque ON item_serializado (empresa_id, imei2)
  WHERE imei2 IS NOT NULL AND status = ANY (status_em_estoque());
CREATE UNIQUE INDEX item_serial_em_estoque ON item_serializado (empresa_id, serial)
  WHERE serial IS NOT NULL AND status = ANY (status_em_estoque());
-- Busca por IMEI em qualquer status (ficha do aparelho, histórico).
CREATE INDEX item_busca_imei1 ON item_serializado (empresa_id, imei1);
CREATE INDEX item_busca_imei2 ON item_serializado (empresa_id, imei2) WHERE imei2 IS NOT NULL;
CREATE INDEX item_busca_serial ON item_serializado (empresa_id, serial) WHERE serial IS NOT NULL;
CREATE INDEX item_por_status ON item_serializado (empresa_id, loja_id, status);

-- Os índices acima não pegam o IMEI 2 de um aparelho igual ao IMEI 1 de outro.
-- Esta checagem pega, e a trava por empresa evita corrida entre duas entradas.
CREATE FUNCTION item_checar_duplicado() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE v_outro uuid;
BEGIN
  IF NOT (NEW.status = ANY (status_em_estoque())) THEN
    RETURN NEW;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('item_serializado:' || NEW.empresa_id::text, 0));
  SELECT id INTO v_outro
    FROM item_serializado o
   WHERE o.empresa_id = NEW.empresa_id
     AND o.id <> NEW.id
     AND o.status = ANY (status_em_estoque())
     AND (o.imei1 IN (NEW.imei1, NEW.imei2)
          OR o.imei2 IN (NEW.imei1, NEW.imei2)
          OR o.serial = NEW.serial)
   LIMIT 1;
  IF v_outro IS NOT NULL THEN
    RAISE EXCEPTION 'IMEI_DUPLICADO: já existe um aparelho em estoque com este IMEI ou número de série'
      USING ERRCODE = '23505', DETAIL = v_outro::text;
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER item_duplicado BEFORE INSERT OR UPDATE OF imei1, imei2, serial, status ON item_serializado
  FOR EACH ROW EXECUTE FUNCTION item_checar_duplicado();

CREATE FUNCTION item_checar_status() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status NOT IN ('em_revisao', 'disponivel') THEN
      RAISE EXCEPTION 'STATUS_INICIAL_INVALIDO: aparelho novo entra como disponível ou em revisão'
        USING ERRCODE = '23514';
    END IF;
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NOT EXISTS (SELECT 1 FROM transicao_status WHERE de = OLD.status AND para = NEW.status) THEN
      RAISE EXCEPTION 'TRANSICAO_INVALIDA: % para %', OLD.status, NEW.status USING ERRCODE = '23514';
    END IF;
  END IF;
  IF NEW.status = 'baixado' AND nullif(btrim(NEW.motivo_baixa), '') IS NULL THEN
    RAISE EXCEPTION 'BAIXA_SEM_MOTIVO: informe o motivo da baixa' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER item_status BEFORE INSERT OR UPDATE OF status ON item_serializado
  FOR EACH ROW EXECUTE FUNCTION item_checar_status();
CREATE TRIGGER item_atualizado BEFORE UPDATE ON item_serializado
  FOR EACH ROW EXECUTE FUNCTION tocar_atualizado_em();

-- Histórico de status de cada aparelho (somente inclusão).
CREATE TABLE movimento_estoque (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  empresa_id   uuid NOT NULL REFERENCES empresa (id),
  item_id      uuid NOT NULL,
  de_status    text,
  para_status  text NOT NULL,
  motivo       text,
  usuario_id   uuid,
  criado_em    timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (empresa_id, item_id) REFERENCES item_serializado (empresa_id, id)
);
CREATE INDEX movimento_por_item ON movimento_estoque (empresa_id, item_id, criado_em);

CREATE FUNCTION item_registrar_movimento() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO movimento_estoque (empresa_id, item_id, de_status, para_status, motivo, usuario_id)
    VALUES (NEW.empresa_id, NEW.id, CASE WHEN TG_OP = 'UPDATE' THEN OLD.status END, NEW.status,
            CASE WHEN NEW.status = 'baixado' THEN NEW.motivo_baixa END, usuario_atual());
  END IF;
  RETURN NULL;
END
$$;
CREATE TRIGGER item_movimento AFTER INSERT OR UPDATE OF status ON item_serializado
  FOR EACH ROW EXECUTE FUNCTION item_registrar_movimento();

-- ---------------------------------------------------------------------------
-- Contas a pagar e a receber
-- ---------------------------------------------------------------------------
CREATE TABLE lancamento (
  id           uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  empresa_id   uuid NOT NULL REFERENCES empresa (id),
  tipo         text NOT NULL CHECK (tipo IN ('pagar', 'receber')),
  descricao    text NOT NULL CHECK (length(btrim(descricao)) BETWEEN 1 AND 200),
  pessoa_id    uuid,
  valor        bigint NOT NULL CHECK (valor > 0),
  vencimento   date NOT NULL,
  pago_em      date,
  origem       text NOT NULL CHECK (origem IN ('manual', 'entrada', 'venda', 'os')),
  origem_id    uuid,
  exemplo      boolean NOT NULL DEFAULT false,
  criado_em    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id),
  FOREIGN KEY (empresa_id, pessoa_id) REFERENCES pessoa (empresa_id, id)
);
CREATE INDEX lancamento_abertos ON lancamento (empresa_id, tipo, vencimento) WHERE pago_em IS NULL;

-- ---------------------------------------------------------------------------
-- Auditoria (somente inclusão, para todos, inclusive o dono das tabelas)
-- ---------------------------------------------------------------------------
CREATE TABLE auditoria (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  empresa_id   uuid NOT NULL REFERENCES empresa (id),
  usuario_id   uuid,
  acao         text NOT NULL,
  entidade     text NOT NULL,
  entidade_id  text,
  dados        jsonb,
  criado_em    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX auditoria_por_entidade ON auditoria (empresa_id, entidade, entidade_id);

CREATE FUNCTION bloquear_alteracao() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'SOMENTE_INCLUSAO: % não pode ser alterada nem apagada', TG_TABLE_NAME USING ERRCODE = '42501';
END
$$;
CREATE TRIGGER auditoria_somente_inclusao BEFORE UPDATE OR DELETE ON auditoria
  FOR EACH ROW EXECUTE FUNCTION bloquear_alteracao();
CREATE TRIGGER movimento_somente_inclusao BEFORE UPDATE OR DELETE ON movimento_estoque
  FOR EACH ROW EXECUTE FUNCTION bloquear_alteracao();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
ALTER TABLE empresa ENABLE ROW LEVEL SECURITY;
ALTER TABLE empresa FORCE ROW LEVEL SECURITY;
CREATE POLICY empresa_da_sessao ON empresa USING (id = empresa_atual()) WITH CHECK (id = empresa_atual());

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['loja', 'perfil', 'usuario', 'pessoa', 'contador', 'entrada', 'item_serializado', 'lancamento']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON %I USING (empresa_id = empresa_atual()) WITH CHECK (empresa_id = empresa_atual())',
                   t || '_da_empresa', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['movimento_estoque', 'auditoria']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON %I FOR SELECT USING (empresa_id = empresa_atual())', t || '_ler', t);
    EXECUTE format('CREATE POLICY %I ON %I FOR INSERT WITH CHECK (empresa_id = empresa_atual())', t || '_incluir', t);
  END LOOP;
END
$$;

-- ---------------------------------------------------------------------------
-- Operações compostas (tudo ou nada)
-- ---------------------------------------------------------------------------

-- Cria a empresa no cadastro, antes de existir sessão. Roda como dono (SECURITY
-- DEFINER) e só faz exatamente isto. Os perfis vêm da aplicação
-- (PERFIS_PADRAO do pacote core), para haver uma única fonte.
CREATE FUNCTION criar_empresa(p_empresa text, p_loja text, p_usuario text, p_email text, p_auth_id text, p_perfis jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa uuid;
  v_loja    uuid;
  v_dono    uuid;
  v_usuario uuid;
  v_perfil  record;
BEGIN
  IF jsonb_typeof(p_perfis) <> 'array' OR jsonb_array_length(p_perfis) = 0 THEN
    RAISE EXCEPTION 'PERFIS_OBRIGATORIOS' USING ERRCODE = '22023';
  END IF;
  -- O dono das tabelas também está sujeito à RLS (FORCE). A empresa nova vira
  -- a empresa da sessão, local a esta transação, antes de qualquer inclusão.
  v_empresa := gen_random_uuid();
  PERFORM set_config('app.empresa_id', v_empresa::text, true);
  INSERT INTO empresa (id, nome) VALUES (v_empresa, p_empresa);
  INSERT INTO loja (empresa_id, nome) VALUES (v_empresa, p_loja) RETURNING id INTO v_loja;
  FOR v_perfil IN SELECT * FROM jsonb_to_recordset(p_perfis) AS x(chave text, nome text, permissoes text[])
  LOOP
    INSERT INTO perfil (empresa_id, nome, permissoes) VALUES (v_empresa, v_perfil.nome, v_perfil.permissoes)
    RETURNING CASE WHEN v_perfil.chave = 'dono' THEN id END INTO v_usuario;
    IF v_usuario IS NOT NULL THEN v_dono := v_usuario; END IF;
  END LOOP;
  IF v_dono IS NULL THEN
    RAISE EXCEPTION 'PERFIL_DONO_OBRIGATORIO' USING ERRCODE = '22023';
  END IF;
  INSERT INTO usuario (empresa_id, perfil_id, nome, email, auth_id)
  VALUES (v_empresa, v_dono, p_usuario, p_email, p_auth_id) RETURNING id INTO v_usuario;
  PERFORM set_config('app.usuario_id', v_usuario::text, true);
  INSERT INTO contador (empresa_id, chave) VALUES (v_empresa, 'venda'), (v_empresa, 'os'), (v_empresa, 'entrada');
  INSERT INTO auditoria (empresa_id, usuario_id, acao, entidade, entidade_id)
  VALUES (v_empresa, v_usuario, 'criar', 'empresa', v_empresa::text);
  RETURN jsonb_build_object('empresa_id', v_empresa, 'loja_id', v_loja, 'usuario_id', v_usuario);
END
$$;
REVOKE ALL ON FUNCTION criar_empresa(text, text, text, text, text, jsonb) FROM PUBLIC;

-- Registra uma entrada já calculada pelo pacote core (calcularEntrada):
-- entrada + aparelhos + conta a pagar, numa única transação. O banco confere
-- de novo os totais, para um erro na aplicação nunca gravar conta errada.
--
-- p = { loja_id, tipo, fornecedor_id?, data, custos_extras, total, observacao?,
--       status_inicial?, exemplo?, pagamento?: { vencimento, pago_em? },
--       itens: [{ modelo_id, imei1?, imei2?, serial?, condicao, bateria?,
--                 custo, custo_extra, preco? }] }
CREATE FUNCTION registrar_entrada(p jsonb) RETURNS jsonb
LANGUAGE plpgsql AS $$
DECLARE
  v_empresa    uuid := exigir_empresa();
  v_entrada    uuid;
  v_numero     bigint;
  v_status     text := coalesce(p ->> 'status_inicial', 'disponivel');
  v_extras     bigint := coalesce((p ->> 'custos_extras')::bigint, 0);
  v_total      bigint := (p ->> 'total')::bigint;
  v_soma_custo bigint;
  v_soma_extra bigint;
  v_qtd        integer;
  v_exemplo    boolean := coalesce((p ->> 'exemplo')::boolean, false);
BEGIN
  IF jsonb_typeof(p -> 'itens') <> 'array' OR jsonb_array_length(p -> 'itens') = 0 THEN
    RAISE EXCEPTION 'ENTRADA_VAZIA: adicione pelo menos um aparelho' USING ERRCODE = '22023';
  END IF;
  IF v_status NOT IN ('disponivel', 'em_revisao') THEN
    RAISE EXCEPTION 'STATUS_INICIAL_INVALIDO' USING ERRCODE = '22023';
  END IF;

  SELECT count(*), coalesce(sum(custo), 0), coalesce(sum(custo_extra), 0)
    INTO v_qtd, v_soma_custo, v_soma_extra
    FROM jsonb_to_recordset(p -> 'itens') AS i(custo bigint, custo_extra bigint);
  IF v_soma_extra <> v_extras OR v_soma_custo + v_extras <> v_total THEN
    RAISE EXCEPTION 'TOTAL_NAO_CONFERE: itens % + extras % <> total %', v_soma_custo, v_extras, v_total
      USING ERRCODE = '22023';
  END IF;

  v_numero := proximo_numero('entrada');
  INSERT INTO entrada (empresa_id, loja_id, numero, tipo, fornecedor_id, data, custos_extras, total, observacao, usuario_id, exemplo)
  VALUES (v_empresa, (p ->> 'loja_id')::uuid, v_numero, p ->> 'tipo', (p ->> 'fornecedor_id')::uuid,
          (p ->> 'data')::date, v_extras, v_total, p ->> 'observacao', usuario_atual(), v_exemplo)
  RETURNING id INTO v_entrada;

  INSERT INTO item_serializado (empresa_id, loja_id, modelo_id, entrada_id, imei1, imei2, serial, condicao,
                                bateria, custo, custo_extra, preco, status, exemplo)
  SELECT v_empresa, (p ->> 'loja_id')::uuid, i.modelo_id, v_entrada, i.imei1, i.imei2, i.serial, i.condicao,
         i.bateria, i.custo, i.custo_extra, i.preco, v_status, v_exemplo
    FROM jsonb_to_recordset(p -> 'itens') AS i(modelo_id text, imei1 text, imei2 text, serial text, condicao text,
                                              bateria smallint, custo bigint, custo_extra bigint, preco bigint);

  IF p ? 'pagamento' AND v_total > 0 AND p ->> 'tipo' = 'compra' THEN
    INSERT INTO lancamento (empresa_id, tipo, descricao, pessoa_id, valor, vencimento, pago_em, origem, origem_id, exemplo)
    VALUES (v_empresa, 'pagar', format('Entrada EN %s · %s aparelho(s)', lpad(v_numero::text, 6, '0'), v_qtd),
            (p ->> 'fornecedor_id')::uuid, v_total, (p -> 'pagamento' ->> 'vencimento')::date,
            (p -> 'pagamento' ->> 'pago_em')::date, 'entrada', v_entrada, v_exemplo);
  END IF;

  INSERT INTO auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
  VALUES (v_empresa, usuario_atual(), 'criar', 'entrada', v_entrada::text,
          jsonb_build_object('numero', v_numero, 'itens', v_qtd, 'total', v_total));

  RETURN jsonb_build_object('entrada_id', v_entrada, 'numero', v_numero, 'itens', v_qtd);
END
$$;

-- ---------------------------------------------------------------------------
-- Permissões do papel da aplicação
-- ---------------------------------------------------------------------------
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO gestorcell_app;
GRANT SELECT ON marca, modelo, transicao_status TO gestorcell_app;
GRANT SELECT, UPDATE ON empresa TO gestorcell_app;
GRANT SELECT, INSERT, UPDATE ON loja, perfil, usuario, pessoa, entrada, item_serializado, lancamento, contador TO gestorcell_app;
GRANT SELECT, INSERT ON movimento_estoque, auditoria TO gestorcell_app;
GRANT EXECUTE ON FUNCTION criar_empresa(text, text, text, text, text, jsonb) TO gestorcell_app;
