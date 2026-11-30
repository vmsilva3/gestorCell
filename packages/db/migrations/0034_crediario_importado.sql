-- 0034 · Crediário trazido do sistema anterior (ou do caderno): parcelas em
-- aberto importadas por planilha, sem venda, estoque nem caixa. Ficam como
-- lançamento a receber de crediário com origem "migracao", e o resto do
-- Crediário (cobrança, baixa, encargos, relatório) funciona igual.
-- Só amplia a lista de origens; o código no ar continua funcionando.

DO $$
DECLARE c text;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint
            WHERE conrelid = 'lancamento'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%origem%'
              AND pg_get_constraintdef(oid) LIKE '%manual%' LOOP
    EXECUTE format('ALTER TABLE lancamento DROP CONSTRAINT %I', c);
  END LOOP;
END
$$;
ALTER TABLE lancamento ADD CONSTRAINT lancamento_origem_check
  CHECK (origem IN ('manual', 'entrada', 'venda', 'os', 'migracao'));
-- crediário importado sempre tem cliente e é a receber
ALTER TABLE lancamento ADD CONSTRAINT lancamento_migracao_crediario
  CHECK (origem <> 'migracao' OR (tipo = 'receber' AND crediario AND pessoa_id IS NOT NULL));

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0034_crediario_importado') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
