-- 0016 · Dados de exemplo: a loja nova vem com aparelhos, acessórios e um
-- fornecedor fictícios (marcados com exemplo = true) e um botão apaga tudo.
--
-- O histórico é somente inclusão (regra 7). A única exceção é esta: apagar
-- o histórico de um aparelho ou produto DE EXEMPLO, dentro da função
-- apagar_dados_exemplo(), que liga uma marca local à transação. A aplicação
-- não tem DELETE nessas tabelas; só a função (dona) apaga, e só exemplo.

CREATE FUNCTION bloquear_alteracao_historico() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  -- IFs aninhados: no PL/pgSQL o AND não evita avaliar OLD.item_id numa
  -- linha de produto_movimento (que não tem essa coluna)
  IF TG_OP = 'DELETE' AND current_setting('gestorcell.apagando_exemplo', true) = 'on' THEN
    IF TG_TABLE_NAME = 'movimento_estoque' THEN
      IF EXISTS (SELECT 1 FROM item_serializado i WHERE i.empresa_id = OLD.empresa_id AND i.id = OLD.item_id AND i.exemplo) THEN
        RETURN OLD;
      END IF;
    ELSIF TG_TABLE_NAME = 'produto_movimento' THEN
      IF EXISTS (SELECT 1 FROM produto p WHERE p.empresa_id = OLD.empresa_id AND p.id = OLD.produto_id AND p.exemplo) THEN
        RETURN OLD;
      END IF;
    END IF;
  END IF;
  RAISE EXCEPTION 'SOMENTE_INCLUSAO: % não pode ser alterada nem apagada', TG_TABLE_NAME USING ERRCODE = '42501';
END
$$;
REVOKE ALL ON FUNCTION bloquear_alteracao_historico() FROM PUBLIC;

-- movimento_estoque só tinha política de ler e incluir: com a RLS forçada,
-- nem a função (dona) enxergava linha para apagar. Esta política vale só
-- para o dono das tabelas (quem roda a função); a aplicação segue sem DELETE.
CREATE POLICY movimento_estoque_apagar_exemplo ON movimento_estoque FOR DELETE TO CURRENT_USER
  USING (empresa_id = empresa_atual());

DROP TRIGGER movimento_somente_inclusao ON movimento_estoque;
CREATE TRIGGER movimento_somente_inclusao BEFORE UPDATE OR DELETE ON movimento_estoque
  FOR EACH ROW EXECUTE FUNCTION bloquear_alteracao_historico();
DROP TRIGGER produto_movimento_somente_inclusao ON produto_movimento;
CREATE TRIGGER produto_movimento_somente_inclusao BEFORE UPDATE OR DELETE ON produto_movimento
  FOR EACH ROW EXECUTE FUNCTION bloquear_alteracao_historico();

-- Apaga os dados de exemplo da empresa da sessão. Toda consulta filtra a
-- empresa explicitamente (a RLS forçada também filtra, mas não vale para
-- superusuário). Devolve os caminhos das fotos, para o servidor apagar do
-- Storage depois do commit.
CREATE FUNCTION apagar_dados_exemplo() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa   uuid := exigir_empresa();
  v_fotos     text[];
  v_aparelhos integer;
  v_produtos  integer;
  v_entradas  integer;
BEGIN
  PERFORM set_config('gestorcell.apagando_exemplo', 'on', true);

  -- leituras de inventário guardam o código; perdem só o vínculo
  UPDATE inventario_leitura l SET item_id = NULL
   WHERE l.empresa_id = v_empresa
     AND l.item_id IN (SELECT id FROM item_serializado WHERE empresa_id = v_empresa AND exemplo);
  UPDATE inventario_leitura l SET produto_id = NULL
   WHERE l.empresa_id = v_empresa
     AND l.produto_id IN (SELECT id FROM produto WHERE empresa_id = v_empresa AND exemplo);

  WITH f AS (
    DELETE FROM aparelho_foto
     WHERE empresa_id = v_empresa
       AND item_id IN (SELECT id FROM item_serializado WHERE empresa_id = v_empresa AND exemplo)
    RETURNING caminho)
  SELECT coalesce(array_agg(caminho), '{}') INTO v_fotos FROM f;

  DELETE FROM movimento_estoque
   WHERE empresa_id = v_empresa
     AND item_id IN (SELECT id FROM item_serializado WHERE empresa_id = v_empresa AND exemplo);
  DELETE FROM item_serializado WHERE empresa_id = v_empresa AND exemplo;
  GET DIAGNOSTICS v_aparelhos = ROW_COUNT;

  DELETE FROM lancamento WHERE empresa_id = v_empresa AND exemplo;
  DELETE FROM entrada e
   WHERE e.empresa_id = v_empresa AND e.exemplo
     AND NOT EXISTS (SELECT 1 FROM item_serializado i WHERE i.empresa_id = v_empresa AND i.entrada_id = e.id);
  GET DIAGNOSTICS v_entradas = ROW_COUNT;

  DELETE FROM produto_movimento
   WHERE empresa_id = v_empresa
     AND produto_id IN (SELECT id FROM produto WHERE empresa_id = v_empresa AND exemplo);
  DELETE FROM produto_saldo
   WHERE empresa_id = v_empresa
     AND produto_id IN (SELECT id FROM produto WHERE empresa_id = v_empresa AND exemplo);
  DELETE FROM produto WHERE empresa_id = v_empresa AND exemplo;
  GET DIAGNOSTICS v_produtos = ROW_COUNT;

  -- fornecedor de exemplo só sai se nada de verdade apontar para ele
  DELETE FROM pessoa p
   WHERE p.empresa_id = v_empresa AND p.exemplo
     AND NOT EXISTS (SELECT 1 FROM entrada e WHERE e.empresa_id = v_empresa AND e.fornecedor_id = p.id)
     AND NOT EXISTS (SELECT 1 FROM lancamento l WHERE l.empresa_id = v_empresa AND l.pessoa_id = p.id);

  PERFORM set_config('gestorcell.apagando_exemplo', 'off', true);

  INSERT INTO auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
  VALUES (v_empresa, usuario_atual(), 'apagar_exemplos', 'empresa', v_empresa::text,
          jsonb_build_object('aparelhos', v_aparelhos, 'produtos', v_produtos, 'entradas', v_entradas, 'fotos', cardinality(v_fotos)));

  RETURN jsonb_build_object('aparelhos', v_aparelhos, 'produtos', v_produtos, 'fotos', to_jsonb(v_fotos));
END
$$;
REVOKE ALL ON FUNCTION apagar_dados_exemplo() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION apagar_dados_exemplo() TO gestorcell_app;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0016_apagar_exemplos') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
