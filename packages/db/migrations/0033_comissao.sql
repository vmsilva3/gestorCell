-- 0033 · Comissão da equipe. Cada pessoa tem um percentual sobre vendas e
-- outro sobre serviços (mão de obra) da OS; a loja escolhe se a comissão da
-- venda é sobre o total ou sobre o lucro. O percentual fica gravado na venda
-- (gatilho na inclusão) e na OS (gatilho na entrega): mudar o percentual
-- depois não muda o que já aconteceu. A venda que sai da entrega de uma OS
-- não dá comissão de venda: quem ganha é o técnico, sobre os serviços.
-- Só acrescenta colunas e gatilhos; o código no ar continua funcionando.

ALTER TABLE empresa
  ADD COLUMN comissao_base text NOT NULL DEFAULT 'lucro' CHECK (comissao_base IN ('total', 'lucro'));

ALTER TABLE usuario
  ADD COLUMN comissao_venda_bps   integer NOT NULL DEFAULT 0 CHECK (comissao_venda_bps BETWEEN 0 AND 9999),
  ADD COLUMN comissao_servico_bps integer NOT NULL DEFAULT 0 CHECK (comissao_servico_bps BETWEEN 0 AND 9999);

ALTER TABLE venda
  ADD COLUMN comissao_bps  integer NOT NULL DEFAULT 0 CHECK (comissao_bps BETWEEN 0 AND 9999),
  ADD COLUMN comissao_base text NOT NULL DEFAULT 'lucro' CHECK (comissao_base IN ('total', 'lucro'));

ALTER TABLE os
  ADD COLUMN comissao_tecnico_id  uuid,
  ADD COLUMN comissao_tecnico_bps integer NOT NULL DEFAULT 0 CHECK (comissao_tecnico_bps BETWEEN 0 AND 9999),
  ADD CONSTRAINT os_comissao_tecnico_fk FOREIGN KEY (empresa_id, comissao_tecnico_id) REFERENCES usuario (empresa_id, id);
CREATE INDEX os_comissao_tecnico ON os (empresa_id, comissao_tecnico_id) WHERE comissao_tecnico_id IS NOT NULL;

-- Percentual do vendedor no momento da venda (a aplicação não escolhe).
CREATE FUNCTION venda_gravar_comissao() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  NEW.comissao_base := coalesce((SELECT comissao_base FROM empresa WHERE id = NEW.empresa_id), 'lucro');
  IF current_setting('gestorcell.faturando_os', true) = 'on' OR NEW.vendedor_id IS NULL THEN
    NEW.comissao_bps := 0;
  ELSE
    NEW.comissao_bps := coalesce((SELECT comissao_venda_bps FROM usuario WHERE empresa_id = NEW.empresa_id AND id = NEW.vendedor_id), 0);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER venda_comissao BEFORE INSERT ON venda FOR EACH ROW EXECUTE FUNCTION venda_gravar_comissao();

-- Percentual do técnico no momento da entrega.
CREATE FUNCTION os_gravar_comissao() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.status = 'entregue' AND OLD.status IS DISTINCT FROM 'entregue' THEN
    NEW.comissao_tecnico_id := NEW.tecnico_id;
    NEW.comissao_tecnico_bps := coalesce((SELECT comissao_servico_bps FROM usuario WHERE empresa_id = NEW.empresa_id AND id = NEW.tecnico_id), 0);
  ELSE
    NEW.comissao_tecnico_id := OLD.comissao_tecnico_id;
    NEW.comissao_tecnico_bps := OLD.comissao_tecnico_bps;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER os_comissao BEFORE UPDATE ON os FOR EACH ROW EXECUTE FUNCTION os_gravar_comissao();

REVOKE ALL ON FUNCTION venda_gravar_comissao(), os_gravar_comissao() FROM PUBLIC;
GRANT UPDATE (comissao_base) ON empresa TO gestorcell_app;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0033_comissao') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
