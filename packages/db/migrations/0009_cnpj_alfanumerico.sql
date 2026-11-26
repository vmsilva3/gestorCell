-- 0009 · CNPJ alfanumérico (Receita Federal, emitido desde julho de 2026):
-- 12 caracteres de letras maiúsculas e números + 2 dígitos verificadores.
-- O banco confere o formato; o dígito verificador é conferido no core
-- (cnpjValido), antes de gravar. CPF continua com 11 números.

ALTER TABLE empresa DROP CONSTRAINT IF EXISTS empresa_cnpj_check;
ALTER TABLE empresa ADD CONSTRAINT empresa_cnpj_check CHECK (cnpj ~ '^[0-9A-Z]{12}[0-9]{2}$');

ALTER TABLE pessoa DROP CONSTRAINT IF EXISTS pessoa_documento_check;
ALTER TABLE pessoa ADD CONSTRAINT pessoa_documento_check
  CHECK (documento ~ '^([0-9]{11}|[0-9A-Z]{12}[0-9]{2})$');

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0009_cnpj_alfanumerico') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
