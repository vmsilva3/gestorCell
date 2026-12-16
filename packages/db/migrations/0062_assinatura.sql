-- 0062 · Assinatura do plano (cobrança C2, ADR 0005).
-- Decisões do dono do produto (16/12/2026): cobrança pela Stripe desde o
-- começo, 7 dias de teste sem cartão, só leitura depois de 15 dias de atraso,
-- nada apagado por atraso. As regras de acesso moram no core
-- (packages/core/src/assinatura.ts); aqui fica o que a Stripe disse.
--
-- * assinatura: uma linha por loja. Loja nova nasce 'em_teste', sem cartão,
--   com teste_ate no 7º dia contando o da criação (no 8º, sem cartão, a loja
--   só vê e exporta: regra do core). As lojas que já existem entram como
--   'cortesia' (as de teste do dono do produto, sem cobrança).
-- * evento_cobranca: cada aviso da Stripe aplicado, somente inclusão. O id do
--   aviso é único: o mesmo aviso chegando de novo não vale duas vezes.
-- * A aplicação só lê. Grava só pelas funções:
--   - ligar_cliente_stripe: liga a loja da sessão ao cliente da Stripe (antes
--     de abrir a página de pagamento);
--   - registrar_evento_stripe: chamada pela rota que recebe os avisos da
--     Stripe (sem login; a rota confere a assinatura do aviso). Acha a loja
--     pelo cliente da Stripe, ignora aviso repetido ou mais velho que o
--     último aplicado e marca o dia em que o pagamento começou a atrasar.
--
-- Só acrescenta: o código no ar não usa as tabelas novas.

CREATE TABLE assinatura (
  empresa_id         uuid NOT NULL PRIMARY KEY REFERENCES empresa (id),
  situacao           text NOT NULL DEFAULT 'sem_assinatura'
                     CHECK (situacao IN ('cortesia', 'sem_assinatura', 'em_teste', 'ativa', 'atrasada', 'cancelada')),
  -- preço que a Stripe cobra por mês, em centavos (conforme o plano escolhido)
  preco              bigint CHECK (preco >= 0),
  teste_ate          date,
  atrasada_desde     date,
  stripe_cliente     text UNIQUE CHECK (stripe_cliente ~ '^cus_[A-Za-z0-9]{1,250}$'),
  stripe_assinatura  text UNIQUE CHECK (stripe_assinatura ~ '^sub_[A-Za-z0-9]{1,250}$'),
  -- hora do último aviso aplicado (a Stripe não garante a ordem dos avisos)
  stripe_evento_em   timestamptz,
  criado_em          timestamptz NOT NULL DEFAULT now(),
  atualizado_em      timestamptz NOT NULL DEFAULT now(),
  CHECK (atrasada_desde IS NULL OR situacao = 'atrasada')
);
ALTER TABLE assinatura ENABLE ROW LEVEL SECURITY;
ALTER TABLE assinatura FORCE ROW LEVEL SECURITY;
CREATE POLICY assinatura_ler ON assinatura FOR SELECT USING (empresa_id = empresa_atual());
GRANT SELECT ON assinatura TO gestorcell_app;

CREATE TABLE evento_cobranca (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  empresa_id     uuid NOT NULL REFERENCES empresa (id),
  evento_id      text NOT NULL UNIQUE CHECK (evento_id ~ '^evt_[A-Za-z0-9]{1,250}$'),
  tipo           text NOT NULL CHECK (char_length(tipo) BETWEEN 1 AND 100),
  evento_em      timestamptz NOT NULL,
  situacao       text CHECK (situacao IN ('cortesia', 'sem_assinatura', 'em_teste', 'ativa', 'atrasada', 'cancelada')),
  -- false: aviso mais velho que o último aplicado (fica registrado, não muda nada)
  aplicado       boolean NOT NULL,
  registrado_em  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id)
);
CREATE INDEX evento_cobranca_empresa ON evento_cobranca (empresa_id, registrado_em DESC);
CREATE TRIGGER evento_cobranca_somente_inclusao BEFORE UPDATE OR DELETE ON evento_cobranca
  FOR EACH ROW EXECUTE FUNCTION bloquear_alteracao();
ALTER TABLE evento_cobranca ENABLE ROW LEVEL SECURITY;
ALTER TABLE evento_cobranca FORCE ROW LEVEL SECURITY;
CREATE POLICY evento_cobranca_ler ON evento_cobranca FOR SELECT USING (empresa_id = empresa_atual());
GRANT SELECT ON evento_cobranca TO gestorcell_app;

-- Leitura e gravação entre lojas, só dentro de registrar_evento_stripe
-- (app.stripe = 'sim', definido e limpo lá dentro). Valem só para o dono das
-- tabelas: a aplicação não ganha nada novo.
CREATE POLICY assinatura_stripe ON assinatura TO CURRENT_USER
  USING (current_setting('app.stripe', true) = 'sim')
  WITH CHECK (current_setting('app.stripe', true) = 'sim');
CREATE POLICY evento_cobranca_stripe ON evento_cobranca FOR INSERT TO CURRENT_USER
  WITH CHECK (current_setting('app.stripe', true) = 'sim');
-- a loja da sessão cria e liga a própria linha (ligar_cliente_stripe)
CREATE POLICY assinatura_da_loja ON assinatura TO CURRENT_USER
  USING (empresa_id = empresa_atual()) WITH CHECK (empresa_id = empresa_atual());

-- as lojas que já existem não são cobradas
INSERT INTO assinatura (empresa_id, situacao) SELECT id, 'cortesia' FROM empresa;

-- loja nova começa os 7 dias de teste sem cartão (decisão do dono, 16/12/2026)
CREATE FUNCTION assinatura_da_loja_nova() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  INSERT INTO assinatura (empresa_id, situacao, teste_ate)
  VALUES (NEW.id, 'em_teste', (now() AT TIME ZONE 'America/Sao_Paulo')::date + 6);
  RETURN NULL;
END
$$;
REVOKE ALL ON FUNCTION assinatura_da_loja_nova() FROM PUBLIC;
CREATE TRIGGER empresa_assinatura_nova AFTER INSERT ON empresa
  FOR EACH ROW EXECUTE FUNCTION assinatura_da_loja_nova();

-- Liga a loja da sessão ao cliente da Stripe. Chamar de novo com o mesmo
-- cliente não muda nada; outro cliente é recusado (um cliente por loja).
CREATE FUNCTION ligar_cliente_stripe(p_cliente text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa uuid := exigir_empresa();
  v_atual   text;
BEGIN
  IF p_cliente IS NULL OR p_cliente !~ '^cus_[A-Za-z0-9]{1,250}$' THEN
    RAISE EXCEPTION 'CLIENTE_STRIPE_INVALIDO: Não deu para ligar a loja ao pagamento. Tente de novo; se continuar, fale com o suporte.';
  END IF;
  INSERT INTO assinatura (empresa_id) VALUES (v_empresa) ON CONFLICT (empresa_id) DO NOTHING;
  SELECT stripe_cliente INTO v_atual FROM assinatura WHERE empresa_id = v_empresa FOR UPDATE;
  IF v_atual = p_cliente THEN
    RETURN;
  END IF;
  IF v_atual IS NOT NULL THEN
    RAISE EXCEPTION 'CLIENTE_STRIPE_JA_LIGADO: Esta loja já tem um cadastro de pagamento. Use "Gerenciar pagamento" em Configurações > Assinatura.';
  END IF;
  IF EXISTS (SELECT 1 FROM assinatura WHERE stripe_cliente = p_cliente) THEN
    RAISE EXCEPTION 'CLIENTE_STRIPE_JA_LIGADO: Este cadastro de pagamento é de outra loja. Fale com o suporte.';
  END IF;
  UPDATE assinatura SET stripe_cliente = p_cliente, atualizado_em = now() WHERE empresa_id = v_empresa;
  INSERT INTO auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
  VALUES (v_empresa, usuario_atual(), 'ligar_cliente_stripe', 'assinatura', v_empresa::text,
          jsonb_build_object('cliente', p_cliente));
END
$$;

-- Aplica um aviso da Stripe. p_situacao já vem traduzida pelo core
-- (situacaoPelaStripe); null mantém a situação. Devolve 'aplicado',
-- 'repetido' (o mesmo aviso de novo), 'antigo' (mais velho que o último
-- aplicado: registrado, sem mudar nada) ou 'desconhecido' (cliente que não
-- é de nenhuma loja: nada é gravado).
CREATE FUNCTION registrar_evento_stripe(
  p_evento_id text, p_tipo text, p_evento_em timestamptz, p_cliente text,
  p_assinatura text, p_situacao text, p_teste_ate date, p_preco bigint
) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_linha   assinatura%ROWTYPE;
  v_hoje    date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_nova    text;
  v_desde   date;
  v_r       text;
BEGIN
  IF p_evento_id IS NULL OR p_evento_id !~ '^evt_[A-Za-z0-9]{1,250}$' OR p_tipo IS NULL OR p_evento_em IS NULL THEN
    RAISE EXCEPTION 'EVENTO_STRIPE_INVALIDO: Aviso da Stripe sem id, tipo ou hora.';
  END IF;
  IF p_situacao IS NOT NULL AND p_situacao NOT IN ('sem_assinatura', 'em_teste', 'ativa', 'atrasada', 'cancelada') THEN
    RAISE EXCEPTION 'EVENTO_STRIPE_INVALIDO: Situação "%" não vem da Stripe.', p_situacao;
  END IF;

  PERFORM set_config('app.stripe', 'sim', true);
  BEGIN
    SELECT * INTO v_linha FROM assinatura WHERE stripe_cliente = p_cliente FOR UPDATE;
    IF v_linha.empresa_id IS NULL THEN
      v_r := 'desconhecido';
    ELSIF EXISTS (SELECT 1 FROM evento_cobranca WHERE evento_id = p_evento_id) THEN
      v_r := 'repetido';
    ELSIF v_linha.stripe_evento_em IS NOT NULL AND p_evento_em < v_linha.stripe_evento_em THEN
      INSERT INTO evento_cobranca (empresa_id, evento_id, tipo, evento_em, situacao, aplicado)
      VALUES (v_linha.empresa_id, p_evento_id, p_tipo, p_evento_em, p_situacao, false);
      v_r := 'antigo';
    ELSE
      v_nova := coalesce(p_situacao, v_linha.situacao);
      v_desde := CASE WHEN v_nova <> 'atrasada' THEN NULL
                      WHEN v_linha.situacao = 'atrasada' THEN coalesce(v_linha.atrasada_desde, v_hoje)
                      ELSE v_hoje END;
      UPDATE assinatura
         SET situacao = v_nova,
             atrasada_desde = v_desde,
             teste_ate = CASE WHEN v_nova = 'em_teste' THEN coalesce(p_teste_ate, teste_ate) ELSE teste_ate END,
             preco = coalesce(p_preco, preco),
             stripe_assinatura = coalesce(p_assinatura, stripe_assinatura),
             stripe_evento_em = p_evento_em,
             atualizado_em = now()
       WHERE empresa_id = v_linha.empresa_id;
      INSERT INTO evento_cobranca (empresa_id, evento_id, tipo, evento_em, situacao, aplicado)
      VALUES (v_linha.empresa_id, p_evento_id, p_tipo, p_evento_em, p_situacao, true);
      v_r := 'aplicado';
    END IF;
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('app.stripe', '', true);
    RAISE;
  END;
  PERFORM set_config('app.stripe', '', true);
  RETURN v_r;
END
$$;

REVOKE ALL ON FUNCTION ligar_cliente_stripe(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION registrar_evento_stripe(text, text, timestamptz, text, text, text, date, bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ligar_cliente_stripe(text) TO gestorcell_app;
GRANT EXECUTE ON FUNCTION registrar_evento_stripe(text, text, timestamptz, text, text, text, date, bigint) TO gestorcell_app;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0062_assinatura') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
