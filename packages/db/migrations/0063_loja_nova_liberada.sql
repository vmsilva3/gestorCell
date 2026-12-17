-- Cobrança do plano, parte C6 (ADR 0005): loja nova fica liberada sozinha ao
-- criar a conta, e os 7 dias de teste sem cartão começam aí (gatilho da 0062).
-- Quem administra o Givtec ainda vê as lojas novas e pode recusar (bloquear)
-- uma loja liberada; recusada pode ser aprovada de novo.
--
-- Só acrescenta: muda o padrão das lojas NOVAS (as que já existem ficam como
-- estão) e troca o corpo de duas funções, com a mesma assinatura. O código que
-- está no ar continua funcionando: a lista só ganha as lojas novas liberadas.

ALTER TABLE empresa ALTER COLUMN situacao SET DEFAULT 'liberada';

-- Lojas para quem administra: as esperando (do tempo da aprovação), as
-- recusadas e as criadas nos últimos 30 dias, da mais nova para a mais antiga.
CREATE OR REPLACE FUNCTION lojas_para_liberar(p_email text) RETURNS jsonb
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
           'loja', (SELECT l.nome FROM loja l WHERE l.empresa_id = e.id ORDER BY l.criado_em LIMIT 1),
           'dono', u.nome,
           'email', u.email,
           'whatsapp', e.whatsapp_dono,
           'criado_em', e.criado_em,
           'situacao', e.situacao,
           'situacao_em', e.situacao_em) ORDER BY e.criado_em DESC), '[]'::jsonb)
    INTO v_r
    FROM empresa e
    LEFT JOIN LATERAL (SELECT nome, email FROM usuario WHERE empresa_id = e.id ORDER BY criado_em LIMIT 1) u ON true
   WHERE e.situacao <> 'liberada' OR e.criado_em > now() - interval '30 days';
  PERFORM set_config('app.plataforma', '', true);
  RETURN v_r;
END
$$;

-- Aprova ou recusa uma loja. Recusar vale também para a liberada (bloqueia);
-- aprovar a que já está liberada avisa.
CREATE OR REPLACE FUNCTION decidir_liberacao(p_email text, p_empresa uuid, p_decisao text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_atual text;
BEGIN
  IF NOT eh_administrador_plataforma(p_email) THEN
    RAISE EXCEPTION 'SEM_PERMISSAO: Só quem administra o Givtec aprova ou recusa lojas.';
  END IF;
  IF p_decisao IS NULL OR p_decisao NOT IN ('liberada', 'recusada') THEN
    RAISE EXCEPTION 'DECISAO_INVALIDA: Escolha aprovar ou recusar.';
  END IF;
  PERFORM set_config('app.plataforma', 'sim', true);
  SELECT situacao INTO v_atual FROM empresa WHERE id = p_empresa FOR UPDATE;
  IF v_atual IS NULL THEN
    PERFORM set_config('app.plataforma', '', true);
    RAISE EXCEPTION 'LOJA_NAO_ENCONTRADA: Esta loja não existe mais. Atualize a lista.';
  END IF;
  IF v_atual = p_decisao THEN
    PERFORM set_config('app.plataforma', '', true);
    IF p_decisao = 'liberada' THEN
      RAISE EXCEPTION 'LOJA_JA_LIBERADA: Esta loja já está liberada. Atualize a lista.';
    END IF;
    RAISE EXCEPTION 'LOJA_JA_RECUSADA: Esta loja já está recusada. Atualize a lista.';
  END IF;
  UPDATE empresa SET situacao = p_decisao, situacao_em = now(), situacao_por = lower(btrim(p_email))
   WHERE id = p_empresa;
  PERFORM set_config('app.plataforma', '', true);
END
$$;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0063_loja_nova_liberada') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
