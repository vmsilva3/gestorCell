# Changelog

Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/),
versões seguindo [SemVer](https://semver.org/lang/pt-BR/).

## [Não lançado]

## [0.1.1] — Infraestrutura no Supabase

### Adicionado

- Decisão 0003: Supabase como banco, login e arquivos; checklist de configuração.
- Migração 0003: tira todo acesso da API pública do Supabase (`anon`,
  `authenticated`) às nossas tabelas e funções, inclusive as futuras.
- Teste do banco que imita as permissões padrão do Supabase e confere que a
  API pública não alcança nada.
- Backup diário criptografado pelo GitHub Actions, guardado por 30 dias.

### Alterado

- Funções de numeração e de entrada executáveis só pelo papel da aplicação.

## [0.1.0] — Etapa 1a: núcleo e banco

### Adicionado

- `packages/core`: dinheiro em centavos e rateio exato; validação de IMEI e
  serial; calculadora de cobrança com parcelas iguais; margem e preço
  sugerido; status do aparelho e transições; cálculo de entrada com dólar e
  rateio de custos; perfis e permissões padrão; garantia por dia.
- `packages/db`: esquema multiempresa com RLS forçada; empresas, lojas,
  perfis, usuários, pessoas; catálogo inicial da linha iPhone; estoque por
  IMEI com unicidade em estoque; histórico de status; entrada atômica com
  conta a pagar; numeração configurável; auditoria somente inclusão.
- CI no GitHub Actions: tipos, testes do core e testes do banco em Postgres 16.
