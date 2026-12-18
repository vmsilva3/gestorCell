-- 0066 · Prazo dos links do cliente e "Gerar link novo" (decisão do dono do
-- produto em 17/12/2026, vale também para os links já enviados).
--
-- * Recibo (/r/…): abre por 1 ano, contado de quando o link foi gerado (na
--   venda, em geral). Link antigo, sem essa data: conta da venda.
-- * Acompanhar a OS (/acompanhar/…): abre enquanto a OS está aberta e por 90
--   dias depois de entregue, sem conserto ou cancelada (conta da última
--   mudança da OS ou de quando o link foi gerado, o que for mais tarde).
-- * Orçamento (/o/…): abre até 90 dias depois de vencer (ou de quando o link
--   foi gerado, o que for mais tarde).
-- * A loja pode gerar um link novo (troca o token): o antigo para de abrir na
--   hora. O orçamento ganha UPDATE no token para isso.
--
-- Como: as três políticas de leitura pelo token passam a conferir o prazo.
-- Todas as funções do link (recibo_publico, os_publica, orcamento_publico,
-- decidir_orcamento_publico, aceitar_orcamento_publico, logo_do_link) acham a
-- linha por essas políticas, então link vencido devolve NULL, como token
-- errado: o código no ar continua funcionando ("não encontrado").
-- Só acrescenta: colunas novas (vazias nas linhas que já existem), funções
-- novas e o prazo nas políticas. Nenhum dado existente muda.
-- Os prazos são os mesmos do core (PRAZO_LINK_* em links.ts; o teste
-- links.test.ts confere).

ALTER TABLE venda ADD COLUMN recibo_token_em timestamptz;
ALTER TABLE os ADD COLUMN acompanhar_token_em timestamptz;
ALTER TABLE orcamento_venda ADD COLUMN token_em timestamptz;

-- A data do link é sempre do banco, na hora em que o token muda.
CREATE FUNCTION marcar_token_recibo() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.recibo_token IS DISTINCT FROM (CASE WHEN TG_OP = 'UPDATE' THEN OLD.recibo_token END) THEN
    NEW.recibo_token_em := CASE WHEN NEW.recibo_token IS NULL THEN NULL ELSE now() END;
  ELSIF TG_OP = 'UPDATE' THEN
    NEW.recibo_token_em := OLD.recibo_token_em;
  END IF;
  RETURN NEW;
END
$$;
CREATE FUNCTION marcar_token_os() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.acompanhar_token IS DISTINCT FROM (CASE WHEN TG_OP = 'UPDATE' THEN OLD.acompanhar_token END) THEN
    NEW.acompanhar_token_em := CASE WHEN NEW.acompanhar_token IS NULL THEN NULL ELSE now() END;
  ELSIF TG_OP = 'UPDATE' THEN
    NEW.acompanhar_token_em := OLD.acompanhar_token_em;
  END IF;
  RETURN NEW;
END
$$;
CREATE FUNCTION marcar_token_orcamento() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.token IS DISTINCT FROM (CASE WHEN TG_OP = 'UPDATE' THEN OLD.token END) THEN
    NEW.token_em := now();
  ELSIF TG_OP = 'UPDATE' THEN
    NEW.token_em := OLD.token_em;
  END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION marcar_token_recibo() FROM PUBLIC;
REVOKE ALL ON FUNCTION marcar_token_os() FROM PUBLIC;
REVOKE ALL ON FUNCTION marcar_token_orcamento() FROM PUBLIC;
CREATE TRIGGER venda_token_recibo BEFORE INSERT OR UPDATE ON venda FOR EACH ROW EXECUTE FUNCTION marcar_token_recibo();
CREATE TRIGGER os_token_acompanhar BEFORE INSERT OR UPDATE ON os FOR EACH ROW EXECUTE FUNCTION marcar_token_os();
CREATE TRIGGER orcamento_venda_token BEFORE INSERT OR UPDATE ON orcamento_venda FOR EACH ROW EXECUTE FUNCTION marcar_token_orcamento();

-- Regras do prazo (usadas nas políticas e pela aplicação, para reaproveitar
-- só link que ainda abre). p_desde: quando o link foi gerado ou, sem essa
-- data, quando a venda, a OS ou o orçamento foi criado.
CREATE FUNCTION link_recibo_aberto(p_desde timestamptz) RETURNS boolean
LANGUAGE sql STABLE SET search_path = public, pg_temp AS $$
  SELECT p_desde > now() - interval '365 days'
$$;
CREATE FUNCTION link_os_aberto(p_status text, p_ultima_mudanca timestamptz, p_desde timestamptz) RETURNS boolean
LANGUAGE sql STABLE SET search_path = public, pg_temp AS $$
  SELECT p_status NOT IN ('entregue', 'sem_conserto', 'cancelada')
      OR greatest(p_ultima_mudanca, p_desde) > now() - interval '90 days'
$$;
CREATE FUNCTION link_orcamento_aberto(p_validade date, p_desde timestamptz) RETURNS boolean
LANGUAGE sql STABLE SET search_path = public, pg_temp AS $$
  SELECT greatest(((p_validade + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo'), p_desde) > now() - interval '90 days'
$$;
REVOKE ALL ON FUNCTION link_recibo_aberto(timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION link_os_aberto(text, timestamptz, timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION link_orcamento_aberto(date, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION link_recibo_aberto(timestamptz) TO gestorcell_app;
GRANT EXECUTE ON FUNCTION link_os_aberto(text, timestamptz, timestamptz) TO gestorcell_app;
GRANT EXECUTE ON FUNCTION link_orcamento_aberto(date, timestamptz) TO gestorcell_app;

ALTER POLICY venda_por_recibo ON venda
  USING (recibo_token IS NOT NULL AND recibo_token = nullif(current_setting('app.recibo_token', true), '')
         AND link_recibo_aberto(coalesce(recibo_token_em, criado_em)));
ALTER POLICY os_por_token ON os
  USING (acompanhar_token IS NOT NULL AND acompanhar_token = nullif(current_setting('app.os_token', true), '')
         AND link_os_aberto(status, atualizado_em, coalesce(acompanhar_token_em, criado_em)));
ALTER POLICY orcamento_venda_por_token ON orcamento_venda
  USING (token = nullif(current_setting('app.orcamento_token', true), '')
         AND link_orcamento_aberto(validade, coalesce(token_em, criado_em)));

-- "Gerar link novo" no orçamento (venda e OS já podiam trocar o token).
GRANT UPDATE (token) ON orcamento_venda TO gestorcell_app;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0066_prazo_links_cliente') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
