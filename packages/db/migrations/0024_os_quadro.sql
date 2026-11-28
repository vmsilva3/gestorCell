-- 0024 · Quadro da assistência: mudanças de situação permitidas (iguais a
-- TRANSICOES_OS do core; há teste) conferidas por gatilho. "Entregue" só
-- vem da função de entrega (etapa 3-4, SECURITY DEFINER), que liga a marca
-- gestorcell.entregando_os.

CREATE TABLE os_transicao (
  de    text NOT NULL,
  para  text NOT NULL,
  PRIMARY KEY (de, para)
);
-- transicoes_os:inicio
INSERT INTO os_transicao (de, para) VALUES
  ('orcamento', 'aguardando_aprovacao'), ('orcamento', 'em_reparo'), ('orcamento', 'sem_conserto'),
  ('aguardando_aprovacao', 'orcamento'), ('aguardando_aprovacao', 'aguardando_peca'), ('aguardando_aprovacao', 'em_reparo'),
  ('aguardando_aprovacao', 'sem_conserto'),
  ('aguardando_peca', 'em_reparo'), ('aguardando_peca', 'sem_conserto'),
  ('em_reparo', 'aguardando_peca'), ('em_reparo', 'pronto'), ('em_reparo', 'sem_conserto'),
  ('pronto', 'em_reparo'),
  ('sem_conserto', 'orcamento');
-- transicoes_os:fim
GRANT SELECT ON os_transicao TO gestorcell_app;

CREATE FUNCTION os_checar_status() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status = 'entregue' THEN
      RAISE EXCEPTION 'OS_ENTREGUE: OS entregue não muda mais; abra um retorno em garantia' USING ERRCODE = '23514';
    END IF;
    IF NEW.status = 'entregue' THEN
      -- a marca só vale dentro da função de entrega (SECURITY DEFINER: ali o
      -- usuário corrente é o dono, não o da conexão); a aplicação sozinha não marca
      IF current_setting('gestorcell.entregando_os', true) IS DISTINCT FROM 'on' OR current_user = session_user THEN
        RAISE EXCEPTION 'OS_ENTREGA_PELO_FATURAMENTO: use "Entregar" na OS para registrar a entrega' USING ERRCODE = '23514';
      END IF;
    ELSIF NOT EXISTS (SELECT 1 FROM os_transicao WHERE de = OLD.status AND para = NEW.status) THEN
      RAISE EXCEPTION 'OS_TRANSICAO_INVALIDA: % para %', OLD.status, NEW.status USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION os_checar_status() FROM PUBLIC;
CREATE TRIGGER os_status_valido BEFORE UPDATE OF status ON os FOR EACH ROW EXECUTE FUNCTION os_checar_status();

-- A nota da mudança de situação vai junto no histórico (quem moveu explica).
CREATE OR REPLACE FUNCTION os_registrar_historico() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO os_historico (empresa_id, os_id, status_de, status_para, nota)
    VALUES (NEW.empresa_id, NEW.id, CASE WHEN TG_OP = 'UPDATE' THEN OLD.status END, NEW.status,
            nullif(left(btrim(coalesce(current_setting('gestorcell.nota_status', true), '')), 1000), ''));
  END IF;
  RETURN NULL;
END
$$;

-- Muda a situação com uma nota opcional (vai para o histórico pelo gatilho).
-- Roda como a aplicação: a RLS e o gatilho de transições valem normalmente.
CREATE FUNCTION mudar_status_os(p_os uuid, p_para text, p_nota text) RETURNS void
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  PERFORM set_config('gestorcell.nota_status', coalesce(p_nota, ''), true);
  UPDATE os SET status = p_para WHERE id = p_os;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'OS_NAO_ENCONTRADA: OS não encontrada' USING ERRCODE = '23503';
  END IF;
  PERFORM set_config('gestorcell.nota_status', '', true);
END
$$;
REVOKE ALL ON FUNCTION mudar_status_os(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION mudar_status_os(uuid, text, text) TO gestorcell_app;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0024_os_quadro') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
