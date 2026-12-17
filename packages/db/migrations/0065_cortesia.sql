-- Cortesia pela tela "Lojas novas" (quem administra o Givtec).
-- Decisões do dono do produto (17/12/2026):
-- * a tela mostra todas as lojas, para dar cortesia a qualquer uma;
-- * tirar a cortesia dá 7 dias de teste a partir do dia, como loja nova
--   (sem cartão, no 8º dia a loja só vê e exporta: regra do core).
-- Dar cortesia a uma loja que paga pela Stripe é recusado: a assinatura de lá
-- continuaria cobrando. Primeiro cancela no painel da Stripe.
--
-- * lojas_da_plataforma: todas as lojas, com a situação da assinatura.
-- * definir_cortesia: dá ou tira a cortesia; fica na auditoria da loja.
-- Só acrescenta: funções novas e uma política de leitura que vale só dentro
-- das funções da plataforma. lojas_para_liberar e decidir_liberacao não mudam.

-- Leitura da assinatura entre lojas, só dentro das funções da plataforma
-- (app.plataforma = 'sim', definido e limpo lá dentro). Vale só para o dono
-- das tabelas: a aplicação não ganha nada novo.
CREATE POLICY assinatura_plataforma_ler ON assinatura FOR SELECT TO CURRENT_USER
  USING (current_setting('app.plataforma', true) = 'sim');

CREATE FUNCTION lojas_da_plataforma(p_email text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_r jsonb;
BEGIN
  IF NOT eh_administrador_plataforma(p_email) THEN
    RAISE EXCEPTION 'SEM_PERMISSAO: Só quem administra o Givtec vê as lojas.';
  END IF;
  PERFORM set_config('app.plataforma', 'sim', true);
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'empresa_id', e.id,
           'empresa', e.nome,
           'dono', u.nome,
           'email', u.email,
           'whatsapp', e.whatsapp_dono,
           'criado_em', e.criado_em,
           'situacao', e.situacao,
           'situacao_em', e.situacao_em,
           'assinatura', a.situacao,
           'teste_ate', a.teste_ate,
           'paga_stripe', a.stripe_assinatura IS NOT NULL) ORDER BY e.criado_em DESC), '[]'::jsonb)
    INTO v_r
    FROM empresa e
    LEFT JOIN assinatura a ON a.empresa_id = e.id
    LEFT JOIN LATERAL (SELECT nome, email FROM usuario WHERE empresa_id = e.id ORDER BY criado_em LIMIT 1) u ON true;
  PERFORM set_config('app.plataforma', '', true);
  RETURN v_r;
END
$$;

-- Dá (p_cortesia = true) ou tira (false) a cortesia de uma loja. Liga a
-- empresa da loja só dentro da função (para gravar a assinatura e a
-- auditoria dela) e devolve o contexto de quem chamou.
CREATE FUNCTION definir_cortesia(p_email text, p_empresa uuid, p_cortesia boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_antes  text := coalesce(current_setting('app.empresa_id', true), '');
  v_linha  assinatura%ROWTYPE;
  v_hoje   date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  IF NOT eh_administrador_plataforma(p_email) THEN
    RAISE EXCEPTION 'SEM_PERMISSAO: Só quem administra o Givtec dá ou tira cortesia.';
  END IF;
  IF p_empresa IS NULL OR p_cortesia IS NULL THEN
    RAISE EXCEPTION 'LOJA_NAO_ENCONTRADA: Esta loja não existe mais. Atualize a lista.';
  END IF;
  PERFORM set_config('app.empresa_id', p_empresa::text, true);
  IF NOT EXISTS (SELECT 1 FROM empresa WHERE id = p_empresa) THEN
    PERFORM set_config('app.empresa_id', v_antes, true);
    RAISE EXCEPTION 'LOJA_NAO_ENCONTRADA: Esta loja não existe mais. Atualize a lista.';
  END IF;
  INSERT INTO assinatura (empresa_id) VALUES (p_empresa) ON CONFLICT (empresa_id) DO NOTHING;
  SELECT * INTO v_linha FROM assinatura WHERE empresa_id = p_empresa FOR UPDATE;

  IF p_cortesia THEN
    IF v_linha.situacao = 'cortesia' THEN
      PERFORM set_config('app.empresa_id', v_antes, true);
      RAISE EXCEPTION 'JA_EM_CORTESIA: Esta loja já está em cortesia. Atualize a lista.';
    END IF;
    IF v_linha.stripe_assinatura IS NOT NULL AND v_linha.situacao <> 'cancelada' THEN
      PERFORM set_config('app.empresa_id', v_antes, true);
      RAISE EXCEPTION 'PAGA_PELA_STRIPE: Esta loja tem assinatura na Stripe. Cancele a assinatura dela no painel da Stripe e depois dê a cortesia.';
    END IF;
    UPDATE assinatura SET situacao = 'cortesia', teste_ate = NULL, atrasada_desde = NULL, atualizado_em = now()
     WHERE empresa_id = p_empresa;
  ELSE
    IF v_linha.situacao <> 'cortesia' THEN
      PERFORM set_config('app.empresa_id', v_antes, true);
      RAISE EXCEPTION 'SEM_CORTESIA: Esta loja não está em cortesia. Atualize a lista.';
    END IF;
    -- 7 dias contando o de hoje, como a loja nova (gatilho da 0062)
    UPDATE assinatura SET situacao = 'em_teste', teste_ate = v_hoje + 6, atrasada_desde = NULL, atualizado_em = now()
     WHERE empresa_id = p_empresa;
  END IF;

  INSERT INTO auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
  VALUES (p_empresa, NULL, CASE WHEN p_cortesia THEN 'dar_cortesia' ELSE 'tirar_cortesia' END, 'assinatura', p_empresa::text,
          jsonb_build_object('por', lower(btrim(p_email)), 'antes', v_linha.situacao));
  PERFORM set_config('app.empresa_id', v_antes, true);
END
$$;

REVOKE ALL ON FUNCTION lojas_da_plataforma(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION definir_cortesia(text, uuid, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION lojas_da_plataforma(text) TO gestorcell_app;
GRANT EXECUTE ON FUNCTION definir_cortesia(text, uuid, boolean) TO gestorcell_app;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0065_cortesia') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
