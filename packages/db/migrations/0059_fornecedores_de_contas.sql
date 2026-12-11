-- 0059 · Fornecedor nas contas: duas listas no mesmo cadastro de pessoa, a de
-- fornecedores de aparelhos (eh_fornecedor, a da entrada) e a de fornecedores
-- de contas (energia, aluguel, internet). Quem é as duas coisas é um cadastro
-- só. Desativar esconde das telas novas e mantém o histórico.
-- Só acrescenta: o código que está no ar continua funcionando.

ALTER TABLE pessoa
  ADD COLUMN eh_fornecedor_conta     boolean NOT NULL DEFAULT false,
  ADD COLUMN fornecedor_ativo        boolean NOT NULL DEFAULT true,
  ADD COLUMN fornecedor_conta_ativo  boolean NOT NULL DEFAULT true;

-- a regra "toda pessoa é cliente ou fornecedor" passa a aceitar a lista nova
DO $$
DECLARE
  c text;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint
            WHERE conrelid = 'pessoa'::regclass AND contype = 'c'
              AND pg_get_constraintdef(oid) LIKE '%eh_cliente%' LOOP
    EXECUTE format('ALTER TABLE pessoa DROP CONSTRAINT %I', c);
  END LOOP;
END
$$;
ALTER TABLE pessoa ADD CONSTRAINT pessoa_tem_papel CHECK (eh_cliente OR eh_fornecedor OR eh_fornecedor_conta);

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0059_fornecedores_de_contas') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
