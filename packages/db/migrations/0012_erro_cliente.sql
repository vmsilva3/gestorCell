-- 0012 · Registro de erros que acontecem no navegador das pessoas (tela
-- "Algo deu errado"). Sem dados da loja nem da pessoa: só a mensagem técnica,
-- a tela, o navegador e o idioma da página (a tradução automática do
-- navegador costuma quebrar páginas React).
--
-- Tabela do sistema, não de uma loja: não tem empresa_id. A aplicação só
-- INCLUI (não lê nem apaga); quem lê é o suporte, pelo painel do banco.

CREATE TABLE erro_cliente (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  criado_em   timestamptz NOT NULL DEFAULT now(),
  rota        text NOT NULL CHECK (length(rota) <= 300),
  mensagem    text NOT NULL CHECK (length(mensagem) <= 1000),
  pilha       text CHECK (length(pilha) <= 4000),
  digest      text CHECK (length(digest) <= 64),
  navegador   text CHECK (length(navegador) <= 400),
  idioma      text CHECK (length(idioma) <= 40)
);
CREATE INDEX erro_cliente_quando ON erro_cliente (criado_em DESC);

ALTER TABLE erro_cliente ENABLE ROW LEVEL SECURITY;
ALTER TABLE erro_cliente FORCE ROW LEVEL SECURITY;
CREATE POLICY erro_cliente_incluir ON erro_cliente FOR INSERT TO gestorcell_app WITH CHECK (true);
GRANT INSERT (rota, mensagem, pilha, digest, navegador, idioma) ON erro_cliente TO gestorcell_app;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0012_erro_cliente') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
