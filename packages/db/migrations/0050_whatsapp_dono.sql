-- 0050 · WhatsApp do dono: o fechamento do caixa abre o WhatsApp com o
-- resumo do dia já na conversa dele. Opcional; sem número, a pessoa escolhe
-- o contato. Só dígitos com DDD, sem o 55 (como o WhatsApp da loja).
ALTER TABLE empresa ADD COLUMN whatsapp_dono text
  CONSTRAINT empresa_whatsapp_dono_valido CHECK (whatsapp_dono IS NULL OR whatsapp_dono ~ '^[1-9][0-9]{9,10}$');
GRANT UPDATE (whatsapp_dono) ON empresa TO gestorcell_app;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0050_whatsapp_dono') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
