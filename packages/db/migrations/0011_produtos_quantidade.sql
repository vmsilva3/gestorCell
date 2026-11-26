-- 0011 · Acessórios e peças por quantidade (sem IMEI).
--
-- * produto: cadastro, preço, estoque mínimo e custo médio ponderado.
-- * produto_saldo: quantidade por loja. A aplicação só LÊ; quem escreve é o
--   gatilho dos movimentos.
-- * produto_movimento: entradas, ajustes, baixas e vendas, somente inclusão.
--   Cada movimento atualiza o saldo e, se for entrada, o custo médio, na
--   mesma transação. Saldo negativo é recusado (SALDO_INSUFICIENTE).
-- O custo médio usa a mesma fórmula de custoMedioPonderado (packages/core).

CREATE TABLE produto (
  id              uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  empresa_id      uuid NOT NULL REFERENCES empresa (id),
  nome            text NOT NULL CHECK (length(btrim(nome)) BETWEEN 1 AND 120),
  categoria       text NOT NULL CHECK (categoria IN ('acessorio', 'peca')),
  codigo_barras   text CHECK (codigo_barras ~ '^[0-9A-Z.-]{4,32}$'),
  preco           bigint CHECK (preco >= 0),
  custo_medio     bigint NOT NULL DEFAULT 0 CHECK (custo_medio >= 0),
  estoque_minimo  integer NOT NULL DEFAULT 0 CHECK (estoque_minimo BETWEEN 0 AND 99999),
  ativo           boolean NOT NULL DEFAULT true,
  exemplo         boolean NOT NULL DEFAULT false,
  criado_em       timestamptz NOT NULL DEFAULT now(),
  atualizado_em   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id)
);
CREATE UNIQUE INDEX produto_codigo ON produto (empresa_id, codigo_barras) WHERE codigo_barras IS NOT NULL;
CREATE INDEX produto_nome ON produto (empresa_id, lower(nome));
CREATE TRIGGER produto_atualizado BEFORE UPDATE ON produto FOR EACH ROW EXECUTE FUNCTION tocar_atualizado_em();

CREATE TABLE produto_saldo (
  empresa_id  uuid NOT NULL REFERENCES empresa (id),
  loja_id     uuid NOT NULL,
  produto_id  uuid NOT NULL,
  quantidade  integer NOT NULL DEFAULT 0 CHECK (quantidade >= 0),
  PRIMARY KEY (empresa_id, loja_id, produto_id),
  FOREIGN KEY (empresa_id, loja_id) REFERENCES loja (empresa_id, id),
  FOREIGN KEY (empresa_id, produto_id) REFERENCES produto (empresa_id, id)
);
CREATE INDEX produto_saldo_produto ON produto_saldo (empresa_id, produto_id);

CREATE TABLE produto_movimento (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  empresa_id      uuid NOT NULL REFERENCES empresa (id),
  loja_id         uuid NOT NULL,
  produto_id      uuid NOT NULL,
  tipo            text NOT NULL CHECK (tipo IN ('entrada', 'ajuste', 'baixa', 'venda')),
  quantidade      integer NOT NULL CHECK (quantidade <> 0 AND quantidade BETWEEN -99999 AND 99999),
  custo_unitario  bigint CHECK (custo_unitario >= 0),
  motivo          text CHECK (motivo IS NULL OR length(motivo) <= 300),
  usuario_id      uuid DEFAULT usuario_atual(),
  criado_em       timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (empresa_id, loja_id) REFERENCES loja (empresa_id, id),
  FOREIGN KEY (empresa_id, produto_id) REFERENCES produto (empresa_id, id),
  FOREIGN KEY (empresa_id, usuario_id) REFERENCES usuario (empresa_id, id),
  CHECK (tipo <> 'entrada' OR (quantidade > 0 AND custo_unitario IS NOT NULL)),
  CHECK (tipo NOT IN ('baixa', 'venda') OR quantidade < 0),
  CHECK (tipo NOT IN ('baixa', 'ajuste') OR nullif(btrim(motivo), '') IS NOT NULL)
);
CREATE INDEX produto_movimento_produto ON produto_movimento (empresa_id, produto_id, criado_em);
CREATE INDEX produto_movimento_loja ON produto_movimento (empresa_id, loja_id);
CREATE INDEX produto_movimento_usuario ON produto_movimento (empresa_id, usuario_id);
CREATE TRIGGER produto_movimento_somente_inclusao BEFORE UPDATE OR DELETE ON produto_movimento
  FOR EACH ROW EXECUTE FUNCTION bloquear_alteracao();

-- Saldo e custo médio. Roda como dono (a aplicação não escreve o saldo
-- direto); o dono também passa pela RLS forçada, com a empresa da sessão.
CREATE FUNCTION produto_aplicar_movimento() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_saldo  integer;
  v_total  bigint;
  v_custo  bigint;
BEGIN
  INSERT INTO produto_saldo (empresa_id, loja_id, produto_id) VALUES (NEW.empresa_id, NEW.loja_id, NEW.produto_id)
  ON CONFLICT DO NOTHING;
  SELECT quantidade INTO v_saldo FROM produto_saldo
   WHERE empresa_id = NEW.empresa_id AND loja_id = NEW.loja_id AND produto_id = NEW.produto_id FOR UPDATE;
  IF v_saldo + NEW.quantidade < 0 THEN
    RAISE EXCEPTION 'SALDO_INSUFICIENTE: há % no estoque, não dá para tirar %', v_saldo, -NEW.quantidade
      USING ERRCODE = '23514';
  END IF;

  IF NEW.tipo = 'entrada' THEN
    SELECT custo_medio INTO v_custo FROM produto WHERE empresa_id = NEW.empresa_id AND id = NEW.produto_id FOR UPDATE;
    SELECT coalesce(sum(quantidade), 0) INTO v_total FROM produto_saldo
     WHERE empresa_id = NEW.empresa_id AND produto_id = NEW.produto_id;
    UPDATE produto SET custo_medio = CASE
        WHEN v_total <= 0 THEN NEW.custo_unitario
        ELSE round((v_total * v_custo + NEW.quantidade::bigint * NEW.custo_unitario)::numeric / (v_total + NEW.quantidade))::bigint
      END
     WHERE empresa_id = NEW.empresa_id AND id = NEW.produto_id;
  END IF;

  UPDATE produto_saldo SET quantidade = quantidade + NEW.quantidade
   WHERE empresa_id = NEW.empresa_id AND loja_id = NEW.loja_id AND produto_id = NEW.produto_id;
  RETURN NULL;
END
$$;
REVOKE ALL ON FUNCTION produto_aplicar_movimento() FROM PUBLIC;
CREATE TRIGGER produto_movimento_aplicar AFTER INSERT ON produto_movimento
  FOR EACH ROW EXECUTE FUNCTION produto_aplicar_movimento();

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['produto', 'produto_saldo', 'produto_movimento'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON %I USING (empresa_id = empresa_atual()) WITH CHECK (empresa_id = empresa_atual())',
                   t || '_da_empresa', t);
  END LOOP;
END
$$;

-- A aplicação cadastra e edita o produto, mas não mexe no custo médio
-- (só o gatilho) nem escreve saldo.
GRANT SELECT ON produto, produto_saldo, produto_movimento TO gestorcell_app;
GRANT INSERT (empresa_id, nome, categoria, codigo_barras, preco, estoque_minimo, exemplo) ON produto TO gestorcell_app;
GRANT UPDATE (nome, categoria, codigo_barras, preco, estoque_minimo, ativo) ON produto TO gestorcell_app;
GRANT INSERT (empresa_id, loja_id, produto_id, tipo, quantidade, custo_unitario, motivo) ON produto_movimento TO gestorcell_app;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0011_produtos_quantidade') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
