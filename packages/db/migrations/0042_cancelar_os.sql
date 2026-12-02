-- 0042 · Cancelar OS (aberta por engano, cliente desistiu antes do reparo).
-- "Cancelada" é final, como "Entregue": só vem da função cancelar_os
-- (SECURITY DEFINER, liga a marca gestorcell.cancelando_os), com motivo no
-- histórico e na auditoria. Não cancela OS entregue nem com sinal guardado
-- (devolva o sinal antes). A OS cancelada não muda mais: nem situação, nem
-- sinal, nem orçamento. Quem pode cancelar é conferido pelo servidor
-- (permissão os.cancelar, só do perfil Dono por padrão).

ALTER TABLE os DROP CONSTRAINT os_status_check;
ALTER TABLE os ADD CONSTRAINT os_status_check
  CHECK (status IN ('orcamento', 'aguardando_aprovacao', 'aguardando_peca', 'em_reparo', 'pronto', 'entregue', 'sem_conserto', 'cancelada'));

CREATE OR REPLACE FUNCTION os_checar_status() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status = 'entregue' THEN
      RAISE EXCEPTION 'OS_ENTREGUE: OS entregue não muda mais; abra um retorno em garantia' USING ERRCODE = '23514';
    END IF;
    IF OLD.status = 'cancelada' THEN
      RAISE EXCEPTION 'OS_CANCELADA: OS cancelada não muda mais; abra uma OS nova' USING ERRCODE = '23514';
    END IF;
    IF NEW.status = 'entregue' THEN
      -- a marca só vale dentro da função de entrega (SECURITY DEFINER: ali o
      -- usuário corrente é o dono, não o da conexão); a aplicação sozinha não marca
      IF current_setting('gestorcell.entregando_os', true) IS DISTINCT FROM 'on' OR current_user = session_user THEN
        RAISE EXCEPTION 'OS_ENTREGA_PELO_FATURAMENTO: use "Entregar" na OS para registrar a entrega' USING ERRCODE = '23514';
      END IF;
    ELSIF NEW.status = 'cancelada' THEN
      IF current_setting('gestorcell.cancelando_os', true) IS DISTINCT FROM 'on' OR current_user = session_user THEN
        RAISE EXCEPTION 'OS_CANCELAR_PELA_FICHA: use "Cancelar OS" na ficha, com o motivo' USING ERRCODE = '23514';
      END IF;
    ELSIF NOT EXISTS (SELECT 1 FROM os_transicao WHERE de = OLD.status AND para = NEW.status) THEN
      RAISE EXCEPTION 'OS_TRANSICAO_INVALIDA: % para %', OLD.status, NEW.status USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

-- OS cancelada fica como está: sinal, orçamento e venda não mudam mais.
CREATE FUNCTION os_cancelada_nao_muda() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF OLD.status = 'cancelada' AND (
       NEW.sinal_valor IS DISTINCT FROM OLD.sinal_valor OR NEW.venda_id IS DISTINCT FROM OLD.venda_id
    OR NEW.orcamento_total IS DISTINCT FROM OLD.orcamento_total OR NEW.orcamento_enviado_em IS DISTINCT FROM OLD.orcamento_enviado_em
    OR NEW.orcamento_aprovado_em IS DISTINCT FROM OLD.orcamento_aprovado_em OR NEW.orcamento_recusado_em IS DISTINCT FROM OLD.orcamento_recusado_em) THEN
    RAISE EXCEPTION 'OS_CANCELADA: OS cancelada não muda mais; abra uma OS nova' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION os_cancelada_nao_muda() FROM PUBLIC;
CREATE TRIGGER os_cancelada_congelada BEFORE UPDATE ON os FOR EACH ROW EXECUTE FUNCTION os_cancelada_nao_muda();

CREATE FUNCTION cancelar_os(p_os uuid, p_motivo text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa uuid := exigir_empresa();
  v_o       os%ROWTYPE;
  v_motivo  text := left(btrim(coalesce(p_motivo, '')), 300);
BEGIN
  IF v_motivo = '' THEN
    RAISE EXCEPTION 'MOTIVO_OBRIGATORIO: diga por que a OS foi cancelada' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_o FROM os WHERE empresa_id = v_empresa AND id = p_os FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'OS_NAO_ENCONTRADA: OS não encontrada' USING ERRCODE = '23503';
  END IF;
  IF v_o.status = 'entregue' THEN
    RAISE EXCEPTION 'OS_ENTREGUE: OS entregue não se cancela; abra um retorno em garantia' USING ERRCODE = '23514';
  END IF;
  IF v_o.status = 'cancelada' THEN
    RAISE EXCEPTION 'OS_CANCELADA: esta OS já foi cancelada' USING ERRCODE = '23514';
  END IF;
  IF v_o.sinal_valor IS NOT NULL THEN
    RAISE EXCEPTION 'OS_COM_SINAL: devolva o sinal ao cliente antes de cancelar a OS' USING ERRCODE = '23514';
  END IF;
  PERFORM set_config('gestorcell.nota_status', 'Cancelada · ' || v_motivo, true);
  PERFORM set_config('gestorcell.cancelando_os', 'on', true);
  UPDATE os SET status = 'cancelada' WHERE empresa_id = v_empresa AND id = p_os;
  PERFORM set_config('gestorcell.cancelando_os', '', true);
  PERFORM set_config('gestorcell.nota_status', '', true);
  INSERT INTO auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
  VALUES (v_empresa, usuario_atual(), 'cancelar', 'os', p_os::text,
          jsonb_build_object('numero', v_o.numero, 'de', v_o.status, 'motivo', v_motivo));
END
$$;
REVOKE ALL ON FUNCTION cancelar_os(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION cancelar_os(uuid, text) TO gestorcell_app;

-- Permissão nova "Cancelar OS" no perfil Dono das lojas que já existem (o
-- perfil que tem as duas permissões só do dono). Lojas novas já nascem com
-- ela pelo cadastro. A RLS forçada valeria para o dono das tabelas e o
-- UPDATE não acharia linha nenhuma: desliga o FORCE só nesta transação.
ALTER TABLE perfil NO FORCE ROW LEVEL SECURITY;
UPDATE perfil SET permissoes = array_append(permissoes, 'os.cancelar')
 WHERE 'config.assinatura' = ANY (permissoes) AND 'dados.excluir_definitivo' = ANY (permissoes)
   AND NOT ('os.cancelar' = ANY (permissoes));
ALTER TABLE perfil FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0042_cancelar_os') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
