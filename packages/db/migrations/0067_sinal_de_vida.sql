-- Sinal de vida diário do banco (decisão do dono em 18/12/2026: ficar no
-- plano Free do Supabase até as lojas pagarem).
--
-- O Free pausa o projeto quando o banco passa uma semana sem consultas. A cópia
-- diária do GitHub (backup.yml) já lê o banco, mas o GitHub desliga
-- agendamentos de repositório parado por 60 dias. Este job roda dentro do
-- próprio banco, pelo pg_cron, e faz uma gravação de verdade todo dia.
--
-- Só acrescenta: uma tabela de uma linha no schema controle (fora da API e da
-- aplicação) e o job. Nenhum dado de loja é tocado.

-- Na produção o schema controle já existe (pacote de instalação inicial, dono
-- postgres, sem acesso para mais ninguém). No banco de teste ele nasce aqui.
CREATE SCHEMA IF NOT EXISTS controle;

CREATE TABLE IF NOT EXISTS controle.sinal_de_vida (
  unica boolean PRIMARY KEY DEFAULT true CHECK (unica),
  em timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE controle.sinal_de_vida IS
  'Uma linha só: hora do último sinal de vida gravado pelo job diário do pg_cron (givtec_sinal_de_vida). Impede a pausa do plano Free do Supabase.';
INSERT INTO controle.sinal_de_vida DEFAULT VALUES ON CONFLICT DO NOTHING;

-- Ninguém além do dono: nem a API do Supabase, nem a aplicação.
ALTER TABLE controle.sinal_de_vida ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON controle.sinal_de_vida FROM PUBLIC, anon, authenticated, gestorcell_app;

-- O job. O pg_cron existe no Supabase (produção e local), mas não no Postgres
-- puro do teste do banco no CI: lá esta parte é pulada. O teste 72 confere que
-- o job existe sempre que a extensão puder ser ligada, e o job e2e do CI (que
-- usa o Supabase local) confere o job depois das migrações.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron')
     AND 'pg_cron' = ANY (string_to_array(replace(current_setting('shared_preload_libraries'), ' ', ''), ',')) THEN
    -- Como manda a documentação do Supabase.
    EXECUTE 'CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog';
    -- Todo dia às 09:23 UTC (06:23 em Brasília). Reagendar com o mesmo nome
    -- só atualiza o job, então rodar a migração de novo não duplica.
    PERFORM cron.schedule('givtec_sinal_de_vida', '23 9 * * *',
                          'UPDATE controle.sinal_de_vida SET em = now()');
  ELSE
    RAISE NOTICE 'pg_cron indisponível neste banco: sinal de vida sem agendamento (normal no teste do CI)';
  END IF;
END
$$;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0067_sinal_de_vida') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
