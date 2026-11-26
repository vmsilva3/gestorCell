-- 0010 · Listas editáveis por loja: motivos de baixa, origens de cliente e
-- defeitos. Cada empresa nasce com os padrões (gatilho em empresa) e as que já
-- existem recebem os padrões aqui. Os padrões são os mesmos de
-- packages/core/src/listas.ts (o teste listas.test.ts confere).

CREATE TABLE lista_opcao (
  id          uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  empresa_id  uuid NOT NULL REFERENCES empresa (id),
  tipo        text NOT NULL CHECK (tipo IN ('motivo_baixa', 'origem_cliente', 'defeito')),
  nome        text NOT NULL CHECK (length(btrim(nome)) BETWEEN 1 AND 60),
  ordem       integer NOT NULL DEFAULT 0,
  ativo       boolean NOT NULL DEFAULT true,
  criado_em   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id)
);
CREATE UNIQUE INDEX lista_opcao_nome ON lista_opcao (empresa_id, tipo, lower(nome));

ALTER TABLE lista_opcao ENABLE ROW LEVEL SECURITY;
ALTER TABLE lista_opcao FORCE ROW LEVEL SECURITY;
CREATE POLICY lista_opcao_da_empresa ON lista_opcao
  USING (empresa_id = empresa_atual()) WITH CHECK (empresa_id = empresa_atual());

GRANT SELECT, INSERT, UPDATE ON lista_opcao TO gestorcell_app;

-- Padrões numa função: o gatilho da empresa nova e o preenchimento das
-- empresas que já existem usam a mesma lista.
CREATE FUNCTION listas_padrao() RETURNS TABLE (tipo text, ordem integer, nome text)
LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp AS $$
  SELECT * FROM (VALUES
    -- listas:inicio
    ('motivo_baixa', 1, 'Balanço'),
    ('motivo_baixa', 2, 'Perda'),
    ('motivo_baixa', 3, 'Roubo'),
    ('motivo_baixa', 4, 'Uso interno'),
    ('motivo_baixa', 5, 'Devolução ao fornecedor'),
    ('origem_cliente', 1, 'Instagram'),
    ('origem_cliente', 2, 'Indicação'),
    ('origem_cliente', 3, 'Google'),
    ('origem_cliente', 4, 'WhatsApp'),
    ('origem_cliente', 5, 'Passou na loja'),
    ('origem_cliente', 6, 'Facebook'),
    ('origem_cliente', 7, 'Outro'),
    ('defeito', 1, 'Tela quebrada'),
    ('defeito', 2, 'Bateria'),
    ('defeito', 3, 'Não carrega'),
    ('defeito', 4, 'Câmera'),
    ('defeito', 5, 'Áudio'),
    ('defeito', 6, 'Botões'),
    ('defeito', 7, 'Face ID'),
    ('defeito', 8, 'Molhou'),
    ('defeito', 9, 'Não liga'),
    ('defeito', 10, 'Outro')
    -- listas:fim
  ) AS v(tipo, ordem, nome)
$$;
REVOKE ALL ON FUNCTION listas_padrao() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION listas_padrao() TO gestorcell_app;

-- Roda dentro de criar_empresa (dono, com app.empresa_id já definido).
CREATE FUNCTION empresa_criar_listas() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  INSERT INTO lista_opcao (empresa_id, tipo, ordem, nome)
  SELECT NEW.id, p.tipo, p.ordem, p.nome FROM listas_padrao() p;
  RETURN NULL;
END
$$;
REVOKE ALL ON FUNCTION empresa_criar_listas() FROM PUBLIC;
CREATE TRIGGER empresa_listas_padrao AFTER INSERT ON empresa
  FOR EACH ROW EXECUTE FUNCTION empresa_criar_listas();

-- Empresas que já existem. Define a empresa de cada uma antes de incluir,
-- para valer também quando quem aplica a migração está sujeito à RLS.
DO $$
DECLARE e record;
BEGIN
  FOR e IN SELECT id FROM empresa LOOP
    PERFORM set_config('app.empresa_id', e.id::text, true);
    INSERT INTO lista_opcao (empresa_id, tipo, ordem, nome)
    SELECT e.id, p.tipo, p.ordem, p.nome FROM listas_padrao() p
    ON CONFLICT DO NOTHING;
  END LOOP;
  PERFORM set_config('app.empresa_id', '', true);
END
$$;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0010_listas_editaveis') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
