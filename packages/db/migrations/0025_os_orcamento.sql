-- 0025 · Orçamento da OS: cadastro de serviços da loja, itens do orçamento
-- (serviços e peças do estoque, com o preço da hora), envio para o cliente
-- aprovar pelo link de acompanhamento e a decisão (do cliente pelo link ou da
-- loja no balcão/telefone). A peça só sai do estoque na entrega (3-4).

CREATE TABLE servico (
  id             uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  empresa_id     uuid NOT NULL REFERENCES empresa (id),
  nome           text NOT NULL CHECK (length(btrim(nome)) BETWEEN 2 AND 120),
  preco          bigint CHECK (preco >= 0),
  ativo          boolean NOT NULL DEFAULT true,
  criado_em      timestamptz NOT NULL DEFAULT now(),
  atualizado_em  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id)
);
CREATE UNIQUE INDEX servico_nome ON servico (empresa_id, lower(nome));
CREATE TRIGGER servico_atualizado BEFORE UPDATE ON servico FOR EACH ROW EXECUTE FUNCTION tocar_atualizado_em();

ALTER TABLE os
  ADD COLUMN orcamento_total        bigint CHECK (orcamento_total >= 0),
  ADD COLUMN orcamento_enviado_em   timestamptz,
  ADD COLUMN orcamento_aprovado_em  timestamptz,
  ADD COLUMN orcamento_recusado_em  timestamptz,
  ADD CONSTRAINT os_orcamento_decisao CHECK (orcamento_aprovado_em IS NULL OR orcamento_recusado_em IS NULL),
  ADD CONSTRAINT os_orcamento_enviado CHECK ((orcamento_aprovado_em IS NULL AND orcamento_recusado_em IS NULL) OR orcamento_enviado_em IS NOT NULL);

CREATE TABLE os_orcamento_item (
  id              uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  empresa_id      uuid NOT NULL REFERENCES empresa (id),
  os_id           uuid NOT NULL,
  tipo            text NOT NULL CHECK (tipo IN ('servico', 'peca')),
  servico_id      uuid,
  produto_id      uuid,
  descricao       text NOT NULL CHECK (length(btrim(descricao)) BETWEEN 2 AND 120),
  quantidade      integer NOT NULL CHECK (quantidade BETWEEN 1 AND 99),
  preco_unitario  bigint NOT NULL CHECK (preco_unitario >= 0),
  criado_por      uuid DEFAULT usuario_atual(),
  criado_em       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id),
  FOREIGN KEY (empresa_id, os_id) REFERENCES os (empresa_id, id),
  FOREIGN KEY (empresa_id, servico_id) REFERENCES servico (empresa_id, id),
  FOREIGN KEY (empresa_id, produto_id) REFERENCES produto (empresa_id, id),
  FOREIGN KEY (empresa_id, criado_por) REFERENCES usuario (empresa_id, id),
  CHECK (tipo <> 'peca' OR (produto_id IS NOT NULL AND servico_id IS NULL)),
  CHECK (tipo <> 'servico' OR produto_id IS NULL)
);
CREATE INDEX os_orcamento_item_os ON os_orcamento_item (empresa_id, os_id, criado_em);
CREATE INDEX os_orcamento_item_servico ON os_orcamento_item (empresa_id, servico_id) WHERE servico_id IS NOT NULL;
CREATE INDEX os_orcamento_item_produto ON os_orcamento_item (empresa_id, produto_id) WHERE produto_id IS NOT NULL;
CREATE INDEX os_orcamento_item_criado_por ON os_orcamento_item (empresa_id, criado_por);

-- Itens só mudam com a OS em "Orçamento": enviado ao cliente, o que ele vê
-- não muda por baixo; para mexer, a loja volta a OS para Orçamento.
CREATE FUNCTION os_orcamento_item_conferir_os() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  v_status text;
  v_os     uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.os_id ELSE NEW.os_id END;
  v_emp    uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.empresa_id ELSE NEW.empresa_id END;
BEGIN
  SELECT status INTO v_status FROM os WHERE empresa_id = v_emp AND id = v_os FOR UPDATE;
  IF v_status IS DISTINCT FROM 'orcamento' THEN
    RAISE EXCEPTION 'ORCAMENTO_FECHADO: o orçamento só muda com a OS em Orçamento; volte a OS para Orçamento para mexer nos itens'
      USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'INSERT' AND (SELECT count(*) FROM os_orcamento_item WHERE empresa_id = v_emp AND os_id = v_os) >= 30 THEN
    RAISE EXCEPTION 'ORCAMENTO_ITENS_DEMAIS: no máximo 30 itens por orçamento' USING ERRCODE = '23514';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END
$$;
REVOKE ALL ON FUNCTION os_orcamento_item_conferir_os() FROM PUBLIC;
CREATE TRIGGER os_orcamento_item_so_em_orcamento BEFORE INSERT OR UPDATE OR DELETE ON os_orcamento_item
  FOR EACH ROW EXECUTE FUNCTION os_orcamento_item_conferir_os();

-- Ao voltar para Orçamento (a loja vai revisar), o envio anterior deixa de
-- valer; a recusa do cliente fica registrada. Sair de "Aguardando aprovação"
-- para o reparo sem decisão registrada conta como aprovado pela loja.
CREATE FUNCTION os_orcamento_ao_mudar() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status = 'orcamento' AND NOT (NEW.orcamento_recusado_em IS NOT NULL AND OLD.orcamento_recusado_em IS NULL) THEN
      NEW.orcamento_enviado_em := NULL;
      NEW.orcamento_aprovado_em := NULL;
      NEW.orcamento_recusado_em := NULL;
    ELSIF OLD.status = 'aguardando_aprovacao' AND NEW.status IN ('aguardando_peca', 'em_reparo')
          AND NEW.orcamento_enviado_em IS NOT NULL AND NEW.orcamento_aprovado_em IS NULL THEN
      NEW.orcamento_aprovado_em := now();
    END IF;
  END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION os_orcamento_ao_mudar() FROM PUBLIC;
CREATE TRIGGER os_orcamento_situacao BEFORE UPDATE OF status ON os FOR EACH ROW EXECUTE FUNCTION os_orcamento_ao_mudar();

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['servico', 'os_orcamento_item'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON %I USING (empresa_id = empresa_atual()) WITH CHECK (empresa_id = empresa_atual())',
                   t || '_da_empresa', t);
  END LOOP;
END
$$;

GRANT SELECT ON servico, os_orcamento_item TO gestorcell_app;
GRANT INSERT (empresa_id, nome, preco) ON servico TO gestorcell_app;
GRANT UPDATE (nome, preco, ativo) ON servico TO gestorcell_app;
GRANT INSERT (empresa_id, os_id, tipo, servico_id, produto_id, descricao, quantidade, preco_unitario) ON os_orcamento_item TO gestorcell_app;
GRANT DELETE ON os_orcamento_item TO gestorcell_app;
GRANT UPDATE (orcamento_total, orcamento_enviado_em, orcamento_aprovado_em, orcamento_recusado_em) ON os TO gestorcell_app;

-- Orçamento em JSON (ficha, comprovante e link do cliente).
CREATE FUNCTION os_orcamento_json(p_os uuid) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = public, pg_temp AS $$
  SELECT jsonb_build_object(
    'itens', coalesce((SELECT jsonb_agg(jsonb_build_object('descricao', i.descricao, 'tipo', i.tipo, 'quantidade', i.quantidade,
                                'preco_unitario', i.preco_unitario, 'total', i.preco_unitario * i.quantidade) ORDER BY i.criado_em, i.id)
                       FROM os_orcamento_item i WHERE i.empresa_id = o.empresa_id AND i.os_id = o.id), '[]'::jsonb),
    'total', o.orcamento_total,
    'enviado_em', to_char(o.orcamento_enviado_em AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI'),
    'aprovado_em', to_char(o.orcamento_aprovado_em AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI'),
    'recusado_em', to_char(o.orcamento_recusado_em AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI'))
  FROM os o WHERE o.id = p_os
$$;
REVOKE ALL ON FUNCTION os_orcamento_json(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION os_orcamento_json(uuid) TO gestorcell_app;

-- Envia o orçamento: o banco soma os itens e confere com o total da tela.
CREATE FUNCTION enviar_orcamento(p_os uuid, p_total bigint) RETURNS void
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  v_status text;
  v_soma   bigint;
  v_n      int;
BEGIN
  SELECT status INTO v_status FROM os WHERE id = p_os FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'OS_NAO_ENCONTRADA: OS não encontrada' USING ERRCODE = '23503';
  END IF;
  IF v_status <> 'orcamento' THEN
    RAISE EXCEPTION 'ORCAMENTO_FECHADO: só dá para enviar com a OS em Orçamento' USING ERRCODE = '23514';
  END IF;
  SELECT count(*), coalesce(sum(preco_unitario * quantidade), 0) INTO v_n, v_soma FROM os_orcamento_item WHERE os_id = p_os;
  IF v_n = 0 THEN
    RAISE EXCEPTION 'ORCAMENTO_VAZIO: inclua pelo menos um serviço ou peça antes de enviar' USING ERRCODE = '23514';
  END IF;
  IF p_total IS DISTINCT FROM v_soma THEN
    RAISE EXCEPTION 'ORCAMENTO_TOTAL_DIVERGENTE: o total mudou; confira os itens e envie de novo' USING ERRCODE = '23514';
  END IF;
  PERFORM set_config('gestorcell.nota_status', 'Orçamento enviado ao cliente', true);
  UPDATE os SET orcamento_total = v_soma, orcamento_enviado_em = now(), orcamento_aprovado_em = NULL,
                orcamento_recusado_em = NULL, status = 'aguardando_aprovacao'
   WHERE id = p_os;
  PERFORM set_config('gestorcell.nota_status', '', true);
END
$$;
REVOKE ALL ON FUNCTION enviar_orcamento(uuid, bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION enviar_orcamento(uuid, bigint) TO gestorcell_app;

-- Decisão do orçamento. Aprovado vai para Em reparo; recusado volta para
-- Orçamento (a loja revisa ou encerra como Sem conserto). O total confere com
-- o que o cliente viu.
CREATE FUNCTION decidir_orcamento(p_os uuid, p_decisao text, p_total bigint, p_nota text) RETURNS void
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  v_o os%ROWTYPE;
BEGIN
  IF p_decisao NOT IN ('aprovado', 'recusado') THEN
    RAISE EXCEPTION 'ORCAMENTO_DECISAO_INVALIDA: aprove ou recuse' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_o FROM os WHERE id = p_os FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'OS_NAO_ENCONTRADA: OS não encontrada' USING ERRCODE = '23503';
  END IF;
  IF v_o.status <> 'aguardando_aprovacao' OR v_o.orcamento_enviado_em IS NULL THEN
    RAISE EXCEPTION 'ORCAMENTO_SEM_ENVIO: este orçamento não está aguardando resposta' USING ERRCODE = '23514';
  END IF;
  IF p_total IS DISTINCT FROM v_o.orcamento_total THEN
    RAISE EXCEPTION 'ORCAMENTO_TOTAL_DIVERGENTE: o orçamento mudou; abra o link de novo' USING ERRCODE = '23514';
  END IF;
  PERFORM set_config('gestorcell.nota_status', coalesce(nullif(btrim(p_nota), ''), ''), true);
  IF p_decisao = 'aprovado' THEN
    UPDATE os SET orcamento_aprovado_em = now(), status = 'em_reparo' WHERE id = p_os;
  ELSE
    UPDATE os SET orcamento_recusado_em = now(), status = 'orcamento' WHERE id = p_os;
  END IF;
  PERFORM set_config('gestorcell.nota_status', '', true);
END
$$;
REVOKE ALL ON FUNCTION decidir_orcamento(uuid, text, bigint, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION decidir_orcamento(uuid, text, bigint, text) TO gestorcell_app;

-- Decisão do cliente pelo link (sem login): liga só a OS do token e a
-- empresa dela, dentro da própria chamada, e desliga no fim.
CREATE FUNCTION decidir_orcamento_publico(p_token text, p_decisao text, p_total bigint) RETURNS void
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa uuid;
  v_os      uuid;
BEGIN
  IF p_token IS NULL OR p_token !~ '^[A-Za-z0-9_-]{32,64}$' THEN
    RAISE EXCEPTION 'OS_NAO_ENCONTRADA: link inválido' USING ERRCODE = '23503';
  END IF;
  PERFORM set_config('app.os_token', p_token, true);
  SELECT empresa_id, id INTO v_empresa, v_os FROM os WHERE acompanhar_token = p_token;
  PERFORM set_config('app.os_token', '', true);
  IF v_os IS NULL THEN
    RAISE EXCEPTION 'OS_NAO_ENCONTRADA: link inválido' USING ERRCODE = '23503';
  END IF;
  PERFORM set_config('app.empresa_id', v_empresa::text, true);
  PERFORM decidir_orcamento(v_os, p_decisao, p_total,
    CASE p_decisao WHEN 'aprovado' THEN 'Cliente aprovou o orçamento pelo link' ELSE 'Cliente recusou o orçamento pelo link' END);
  PERFORM set_config('app.empresa_id', '', true);
END
$$;
REVOKE ALL ON FUNCTION decidir_orcamento_publico(text, text, bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION decidir_orcamento_publico(text, text, bigint) TO gestorcell_app;

-- O link do cliente passa a mostrar o orçamento enviado (sem o rascunho).
CREATE OR REPLACE FUNCTION os_publica(p_token text) RETURNS jsonb
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa uuid;
  v_os      uuid;
  v_r       jsonb;
BEGIN
  IF p_token IS NULL OR p_token !~ '^[A-Za-z0-9_-]{32,64}$' THEN
    RETURN NULL;
  END IF;
  PERFORM set_config('app.os_token', p_token, true);
  SELECT empresa_id, id INTO v_empresa, v_os FROM os WHERE acompanhar_token = p_token;
  IF NOT FOUND THEN
    PERFORM set_config('app.os_token', '', true);
    RETURN NULL;
  END IF;
  PERFORM set_config('app.empresa_id', v_empresa::text, true);
  SELECT jsonb_build_object(
    'loja', jsonb_build_object('nome', e.nome, 'cnpj', e.cnpj, 'endereco', e.endereco, 'whatsapp', e.whatsapp, 'dias_retirada', e.os_dias_retirada),
    'numero', o.numero, 'tipo', o.tipo, 'status', o.status,
    'quando', to_char(o.criado_em AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI'),
    'cliente', c.nome, 'aparelho', o.aparelho, 'imei', o.imei, 'serial', o.serial,
    'defeitos', to_jsonb(o.defeitos), 'relato', o.relato, 'checklist', o.checklist, 'acessorios', o.acessorios,
    'risco', o.risco, 'previsao', to_char(o.previsao, 'DD/MM/YYYY'), 'tem_senha', o.senha_tipo <> 'nenhuma',
    'historico', (SELECT coalesce(jsonb_agg(jsonb_build_object('status', h.status_para,
                    'quando', to_char(h.criado_em AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI')) ORDER BY h.id), '[]')
                  FROM os_historico h WHERE h.os_id = o.id AND h.status_para IS NOT NULL),
    'orcamento', CASE WHEN o.orcamento_enviado_em IS NOT NULL THEN os_orcamento_json(o.id) END)
    INTO v_r
    FROM os o JOIN empresa e ON e.id = o.empresa_id JOIN pessoa c ON c.empresa_id = o.empresa_id AND c.id = o.cliente_id
   WHERE o.id = v_os;
  PERFORM set_config('app.empresa_id', '', true);
  PERFORM set_config('app.os_token', '', true);
  RETURN v_r;
END
$$;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0025_os_orcamento') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
