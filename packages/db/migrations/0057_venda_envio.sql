-- 0057 · Venda sem internet e envio sem repetir.
-- Decisões do dono do produto (09/12/2026): no Vender, sem internet, a venda
-- fica guardada no aparelho (até 3 dias) e é enviada quando a conexão volta;
-- o que der problema ao enviar fica pendente para alguém resolver.
-- Toda venda do Vender leva uma chave gerada no aparelho. Esta tabela liga a
-- chave à venda gravada, na mesma transação da registrar_venda (que continua
-- conferindo tudo): a mesma chave não grava duas vezes (chave primária), nem
-- quando a conexão cai no meio do envio e a tela tenta de novo. Guarda também
-- a hora em que a venda foi feita no aparelho. Somente inclusão.
-- Só acrescenta: o código no ar não usa a tabela.

CREATE TABLE venda_envio (
  empresa_id   uuid NOT NULL REFERENCES empresa (id),
  chave        uuid NOT NULL,
  venda_id     uuid NOT NULL,
  usuario_id   uuid NOT NULL DEFAULT usuario_atual(),
  vendida_em   timestamptz NOT NULL,
  recebida_em  timestamptz NOT NULL DEFAULT now(),
  -- relógio do aparelho com até 5 minutos de folga; no máximo 3 dias guardada
  CHECK (vendida_em <= recebida_em + interval '5 minutes'),
  CHECK (vendida_em >= recebida_em - interval '3 days'),
  PRIMARY KEY (empresa_id, chave),
  UNIQUE (empresa_id, venda_id),
  FOREIGN KEY (empresa_id, venda_id) REFERENCES venda (empresa_id, id),
  FOREIGN KEY (empresa_id, usuario_id) REFERENCES usuario (empresa_id, id)
);
CREATE INDEX venda_envio_usuario ON venda_envio (empresa_id, usuario_id);
CREATE TRIGGER venda_envio_somente_inclusao BEFORE UPDATE OR DELETE ON venda_envio
  FOR EACH ROW EXECUTE FUNCTION bloquear_alteracao();

ALTER TABLE venda_envio ENABLE ROW LEVEL SECURITY;
ALTER TABLE venda_envio FORCE ROW LEVEL SECURITY;
CREATE POLICY venda_envio_ler ON venda_envio FOR SELECT USING (empresa_id = empresa_atual());
-- quem envia é sempre o usuário da sessão (o mesmo que fez a venda no aparelho)
CREATE POLICY venda_envio_incluir ON venda_envio FOR INSERT
  WITH CHECK (empresa_id = empresa_atual() AND usuario_id = usuario_atual());
GRANT SELECT ON venda_envio TO gestorcell_app;
GRANT INSERT (empresa_id, chave, venda_id, vendida_em) ON venda_envio TO gestorcell_app;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0057_venda_envio') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
