# Backup e restauração

Como os dados das lojas são protegidos, o que se promete e como voltar uma
cópia. Segue as boas práticas de mercado para um SaaS com dados de clientes.

## Metas

| Meta | Hoje (plano Free) | Com Supabase Pro e recuperação por minuto |
|---|---|---|
| Quanto dado se pode perder (RPO) | até 24 horas (a cópia é diária) | minutos |
| Em quanto tempo o sistema volta (RTO) | até 4 horas | até 2 horas |

## Camadas

1. **Cópia diária completa** (`.github/workflows/backup.yml`), às 03:17 de
   Brasília: estrutura e dados de todas as lojas (`public`) e os logins
   (`auth.users` e `auth.identities`), com a contagem de linhas de cada
   tabela. Criptografada (AES-256) com a senha `BACKUP_PASSPHRASE`, que fica
   **fora** do GitHub com o dono do produto.
2. **Retenção escalonada**: a diária fica 30 dias, a de domingo 90 dias e a
   do dia 1º 365 dias. Para os 365 dias valerem, o limite do repositório
   precisa ser de 400 dias (Settings › Actions › General › Artifact and log
   retention); com o limite padrão de 90 dias, a mensal fica 90 dias.
3. **Teste de restauração mensal** (`.github/workflows/restaurar-backup.yml`),
   no dia 2: restaura a cópia mais recente num Postgres 17 descartável, exige
   restauração sem erro, as tabelas principais e as mesmas linhas da contagem
   do dia da cópia. Não roda em PR (repositório público).
4. **Alerta**: se a cópia ou o teste falhar, abre um aviso (issue) no
   repositório, e o GitHub avisa o dono por e-mail e no app.

5. **Sinal de vida** (migração 0067): o plano Free pausa o projeto depois de
   uma semana sem uso, e o GitHub desliga a cópia diária se o repositório
   ficar 60 dias sem mudança. Por isso o próprio banco grava a hora em
   `controle.sinal_de_vida` todo dia às 06:23 de Brasília (job
   `givtec_sinal_de_vida` do pg_cron). Se a cópia diária parar de rodar, o
   projeto continua no ar, mas sem cópia: o alerta do item 4 não dispara
   quando o agendamento é desligado, então reative o workflow no GitHub
   (Actions › backup › Enable) se o GitHub avisar por e-mail.

## Próximos passos (antes de lojas pagantes)

- **Supabase Pro**: backup do próprio Supabase e, como adicional, a
  recuperação de qualquer minuto (PITR).
- **Repositório privado e Backblaze B2** (decisão do dono em 18/12/2026,
  antes da primeira loja): a cópia diária e o teste de restauração passam
  para um repositório GitHub privado só das cópias, e cada cópia vai também
  para a B2 (10 GB grátis, bucket privado, apagamento automático pela mesma
  retenção e bloqueio contra apagar antes do prazo, o object lock). A conta e
  as chaves são do dono do produto; as chaves vão só nos segredos do GitHub.
  Avaliar incluir as fotos do Storage, que hoje não entram na cópia.
- **Política de privacidade** dizendo o prazo de guarda das cópias (LGPD):
  dado apagado do sistema continua nas cópias até elas vencerem (até 12
  meses).

## Como restaurar (passo a passo)

Para recuperar um dado apagado ou voltar o banco depois de um desastre.
Sempre restaure primeiro num banco à parte e confira antes de mexer na
produção.

1. Em Actions › Backup diário do banco, escolha a execução do dia desejado e
   baixe o artefato `backup-…`.
2. Descriptografe cada arquivo:
   `gpg --pinentry-mode loopback --decrypt public-AAAA-MM-DDTHHMMZ.dump.gpg > public.dump`
   (pede a `BACKUP_PASSPHRASE`).
3. Num Postgres 17 vazio, crie os papéis `gestorcell_app`, `anon`,
   `authenticated` e `service_role` e restaure:
   `pg_restore --no-owner --no-privileges -d <banco> public.dump`
   (o aviso de que o schema `public` já existe é esperado).
4. Confira as contagens com o arquivo `contagem-….txt` da mesma cópia.
5. **Recuperar um dado**: copie só as linhas necessárias do banco restaurado
   para a produção, numa transação, conferindo `empresa_id`.
   **Desastre**: num projeto Supabase novo, aplique a cópia, depois as
   permissões (`packages/db/migrations`, a partir dos GRANTs) e os logins
   (`auth.dump`, só dados), e troque a `DATABASE_URL` na Vercel.
