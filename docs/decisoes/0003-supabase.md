# 0003 · Supabase como banco, login e arquivos

Data: 2026-11-21 · Situação: aceita · Substitui a parte de banco e custos da 0001

## Decisão

- **Banco:** PostgreSQL no Supabase. As migrações continuam SQL puro e
  portáveis; nada de regra de negócio em recursos exclusivos do Supabase.
- **Login:** Supabase Auth. `usuario.auth_id` guarda o id de `auth.users`.
  O servidor confere a sessão e descobre empresa e perfil do usuário.
- **Fotos e anexos** (aparelhos, OS, documentos do cliente): Supabase Storage,
  em buckets privados, com caminho começando pelo `empresa_id` e links
  assinados de curta duração.
- **Acesso aos dados só pelo servidor.** A API automática do Supabase
  (PostgREST) não alcança nossas tabelas: a migração 0003 tira todo acesso de
  `anon` e `authenticated`, e o teste 11 do banco confere isso. A aplicação
  conecta com um usuário membro de `gestorcell_app` (ver 0002).
- **Backup:** cópia diária criptografada pelo GitHub Actions
  (`.github/workflows/backup.yml`), guardada por 30 dias, desde o plano Free.

## Por quê

Menos serviços para manter (banco, login e arquivos num só lugar), custo
previsível ao crescer e mais gente no mercado que conhece a ferramenta.
O custo mensal fixo no lançamento é maior que o da Neon por uso; foi uma
troca consciente por simplicidade.

## Custos (conferidos em novembro de 2026)

- **Free:** banco de 500 MB em CPU compartilhada, 2 projetos ativos; o
  projeto pausa depois de uma semana com pouca atividade; sem backup
  automático (coberto pela cópia diária).
- **Pro:** US$ 25 por mês, com 8 GB de disco por projeto, backups diários com
  7 dias de retenção, sem pausa e créditos de computação incluídos.
- Plano: Free no desenvolvimento e no beta com dados de teste; **Pro antes da
  primeira loja real registrar vendas**.

## Configuração do projeto no Supabase (checklist)

1. Criar o projeto na região São Paulo (`sa-east-1`), por causa da LGPD e da latência.
2. Aplicar as migrações em ordem, como `postgres`.
3. Criar o usuário de conexão da aplicação:
   `CREATE ROLE gestorcell_web LOGIN PASSWORD '...' IN ROLE gestorcell_app;`
   e usar a conexão do pooler em modo transação com esse usuário.
4. Em Settings → API, deixar o schema `public` fora dos schemas expostos
   (segunda barreira, além da migração 0003).
5. Configurar os segredos `SUPABASE_DB_URL` e `BACKUP_PASSPHRASE` no GitHub.
