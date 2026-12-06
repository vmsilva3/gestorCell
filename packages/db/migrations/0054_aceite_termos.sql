-- 0054 · Aceite dos Termos de uso e da Política de privacidade (B1).
-- Um registro por documento e versão aceitos por um usuário, com a hora do
-- aceite, de onde veio (cadastro ou, no futuro, o próximo acesso depois de
-- uma versão nova), o IP e o navegador. Somente inclusão: é a prova do aceite
-- e não muda nem some. Só acrescenta (o código no ar não usa a tabela).

CREATE TABLE aceite_termos (
  id             uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  empresa_id     uuid NOT NULL REFERENCES empresa (id),
  usuario_id     uuid NOT NULL DEFAULT usuario_atual(),
  documento      text NOT NULL CHECK (documento IN ('termos', 'privacidade')),
  versao         text NOT NULL CHECK (versao ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  origem         text NOT NULL CHECK (origem IN ('cadastro', 'acesso')),
  aceito_em      timestamptz NOT NULL DEFAULT now(),
  registrado_em  timestamptz NOT NULL DEFAULT now(),
  ip             text CHECK (char_length(ip) <= 64),
  navegador      text CHECK (char_length(navegador) <= 300),
  -- o aceite do cadastro pode ser gravado dias depois (só ao confirmar o
  -- e-mail e criar a loja), mas nunca antes de acontecer
  CHECK (aceito_em <= registrado_em + interval '5 minutes'),
  UNIQUE (empresa_id, id),
  UNIQUE (empresa_id, usuario_id, documento, versao),
  FOREIGN KEY (empresa_id, usuario_id) REFERENCES usuario (empresa_id, id)
);
CREATE TRIGGER aceite_termos_somente_inclusao BEFORE UPDATE OR DELETE ON aceite_termos
  FOR EACH ROW EXECUTE FUNCTION bloquear_alteracao();

ALTER TABLE aceite_termos ENABLE ROW LEVEL SECURITY;
ALTER TABLE aceite_termos FORCE ROW LEVEL SECURITY;
CREATE POLICY aceite_termos_ler ON aceite_termos FOR SELECT USING (empresa_id = empresa_atual());
-- cada um aceita por si: o usuário é sempre o da sessão
CREATE POLICY aceite_termos_incluir ON aceite_termos FOR INSERT
  WITH CHECK (empresa_id = empresa_atual() AND usuario_id = usuario_atual());
GRANT SELECT ON aceite_termos TO gestorcell_app;
GRANT INSERT (empresa_id, documento, versao, origem, aceito_em, ip, navegador) ON aceite_termos TO gestorcell_app;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0054_aceite_termos') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
