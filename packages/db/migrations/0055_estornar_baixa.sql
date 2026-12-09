-- 0055 · Estornar baixa (aparelho baixado por engano volta ao estoque).
-- Decisões do dono do produto (09/12/2026): só o perfil Dono por padrão
-- (permissão estoque.estornar_baixa, conferida pelo servidor), o aparelho
-- volta "Em revisão", sem prazo. Nada se apaga: a baixa continua no
-- histórico e o estorno entra como movimentação nova, com motivo, e na
-- auditoria. Não estorna a baixa que o próprio sistema faz quando o aparelho
-- sai de verdade (troca devolvida ao cliente no cancelamento, compra
-- desfeita) nem aparelho cujo IMEI já voltou ao estoque em outro registro.
-- Só acrescenta: o código no ar continua igual (baixado ainda não muda pela
-- aplicação; agora só pela função).

-- Transição nova, igual a TRANSICOES em packages/core/src/estoque.ts (há teste).
-- transicoes:inicio
INSERT INTO transicao_status (de, para) VALUES ('baixado', 'em_revisao') ON CONFLICT DO NOTHING;
-- transicoes:fim

-- Mesma checagem da 0001, mais: sair de "baixado" só pela estornar_baixa
-- (marca gestorcell.estornando_baixa; SECURITY DEFINER, então o usuário
-- corrente é o dono e não o da conexão; a aplicação sozinha não marca).
CREATE OR REPLACE FUNCTION item_checar_status() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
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
    IF OLD.status = 'baixado'
       AND (current_setting('gestorcell.estornando_baixa', true) IS DISTINCT FROM 'on' OR current_user = session_user) THEN
      RAISE EXCEPTION 'ESTORNO_PELA_FICHA: use "Estornar baixa" na ficha do aparelho, com o motivo' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF NEW.status = 'baixado' AND nullif(btrim(NEW.motivo_baixa), '') IS NULL THEN
    RAISE EXCEPTION 'BAIXA_SEM_MOTIVO: informe o motivo da baixa' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;

-- Movimentação do estorno leva o motivo do estorno (o da baixa fica na linha da baixa).
CREATE OR REPLACE FUNCTION item_registrar_movimento() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO movimento_estoque (empresa_id, item_id, de_status, para_status, motivo, usuario_id)
    VALUES (NEW.empresa_id, NEW.id, CASE WHEN TG_OP = 'UPDATE' THEN OLD.status END, NEW.status,
            CASE WHEN NEW.status = 'baixado' THEN NEW.motivo_baixa
                 WHEN TG_OP = 'UPDATE' AND OLD.status = 'baixado'
                   THEN nullif(current_setting('gestorcell.motivo_estorno', true), '') END,
            usuario_atual());
  END IF;
  RETURN NULL;
END
$$;

CREATE FUNCTION estornar_baixa(p_item uuid, p_motivo text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa uuid := exigir_empresa();
  v_i       item_serializado%ROWTYPE;
  v_motivo  text := left(btrim(regexp_replace(coalesce(p_motivo, ''), '\s+', ' ', 'g')), 300);
  v_outro   uuid;
BEGIN
  IF v_motivo = '' THEN
    RAISE EXCEPTION 'MOTIVO_OBRIGATORIO: diga por que a baixa está sendo estornada' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_i FROM item_serializado WHERE empresa_id = v_empresa AND id = p_item FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'APARELHO_NAO_ENCONTRADO: aparelho não encontrado' USING ERRCODE = '23503';
  END IF;
  IF v_i.status <> 'baixado' THEN
    RAISE EXCEPTION 'APARELHO_NAO_BAIXADO: só aparelho baixado tem a baixa estornada' USING ERRCODE = '23514';
  END IF;
  -- mesmos começos de INICIO_BAIXA_DO_SISTEMA no core
  IF v_i.motivo_baixa LIKE 'Devolvido ao cliente:%' OR v_i.motivo_baixa LIKE 'Compra desfeita:%' THEN
    RAISE EXCEPTION 'BAIXA_DO_SISTEMA: esta baixa foi feita pelo sistema e o aparelho voltou ao cliente; para trazê-lo de volta, faça uma entrada nova'
      USING ERRCODE = '23514';
  END IF;
  -- IMEI único entre os aparelhos em estoque (regra 5): mensagem clara antes do gatilho
  PERFORM pg_advisory_xact_lock(hashtextextended('item_serializado:' || v_empresa::text, 0));
  SELECT o.id INTO v_outro FROM item_serializado o
   WHERE o.empresa_id = v_empresa AND o.id <> v_i.id AND o.status = ANY (status_em_estoque())
     AND (o.imei1 IN (v_i.imei1, v_i.imei2) OR o.imei2 IN (v_i.imei1, v_i.imei2) OR o.serial = v_i.serial)
   LIMIT 1;
  IF v_outro IS NOT NULL THEN
    RAISE EXCEPTION 'IMEI_EM_ESTOQUE: este IMEI já está no estoque em outro registro (pode ter voltado numa troca); confira a ficha dele'
      USING ERRCODE = '23505', DETAIL = v_outro::text;
  END IF;
  PERFORM set_config('gestorcell.motivo_estorno', v_motivo, true);
  PERFORM set_config('gestorcell.estornando_baixa', 'on', true);
  UPDATE item_serializado SET status = 'em_revisao', motivo_baixa = NULL WHERE empresa_id = v_empresa AND id = p_item;
  PERFORM set_config('gestorcell.estornando_baixa', '', true);
  PERFORM set_config('gestorcell.motivo_estorno', '', true);
  INSERT INTO auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
  VALUES (v_empresa, usuario_atual(), 'estornar_baixa', 'aparelho', p_item::text,
          jsonb_build_object('motivo_baixa', v_i.motivo_baixa, 'motivo', v_motivo));
END
$$;
REVOKE ALL ON FUNCTION estornar_baixa(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION estornar_baixa(uuid, text) TO gestorcell_app;

-- Permissão nova "Estornar baixa" no perfil Dono das lojas que já existem (o
-- perfil que tem as duas permissões só do dono). Lojas novas já nascem com
-- ela pelo cadastro. A RLS forçada valeria para o dono das tabelas e o
-- UPDATE não acharia linha nenhuma: desliga o FORCE só nesta transação.
ALTER TABLE perfil NO FORCE ROW LEVEL SECURITY;
UPDATE perfil SET permissoes = array_append(permissoes, 'estoque.estornar_baixa')
 WHERE 'config.assinatura' = ANY (permissoes) AND 'dados.excluir_definitivo' = ANY (permissoes)
   AND NOT ('estoque.estornar_baixa' = ANY (permissoes));
ALTER TABLE perfil FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0055_estornar_baixa') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
