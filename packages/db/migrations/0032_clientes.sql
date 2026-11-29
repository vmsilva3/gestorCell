-- 0032 · Clientes: aniversário (o ano 1904 marca "sem ano"), e-mail, endereço
-- e observação no cadastro único de pessoas. Ficha 360º, pós-venda e
-- aniversariantes são leituras do que já existe (vendas, OS, crediário).

ALTER TABLE pessoa
  ADD COLUMN aniversario date CHECK (aniversario BETWEEN '1900-01-01' AND '2100-12-31'),
  ADD COLUMN email       text CHECK (email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' AND length(email) <= 120),
  ADD COLUMN endereco    text CHECK (length(endereco) <= 200),
  ADD COLUMN observacao  text CHECK (length(observacao) <= 500);
CREATE INDEX pessoa_aniversario ON pessoa (empresa_id, (extract(month FROM aniversario)), (extract(day FROM aniversario))) WHERE aniversario IS NOT NULL AND eh_cliente;
CREATE INDEX venda_cliente_data ON venda (empresa_id, cliente_id, criado_em DESC) WHERE cliente_id IS NOT NULL AND status = 'concluida';

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0032_clientes') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
