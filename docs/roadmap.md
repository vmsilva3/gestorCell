# Roadmap de desenvolvimento

Cada etapa sai em PR próprio, com CI verde, e vira uma versão no CHANGELOG.

## Etapa 1 — Fundação + Estoque por IMEI + Entrada

- [x] **1a · Núcleo e banco** (`v0.1.0`)
  - regras de negócio em `packages/core` com testes
  - esquema multiempresa com RLS, catálogo inicial, estoque por IMEI,
    entrada atômica, contas a pagar, numeração e auditoria
  - CI no GitHub Actions
- [x] **Infra Supabase** (`v0.1.1`): decisão 0003, API pública fechada, backup diário
- [x] **1b · Aplicação web** (`v0.2.0`), no ar em https://gestorcell.vercel.app
  - Next.js (App Router) + TypeScript
  - login com Supabase Auth e cadastro da loja (chama `criar_empresa` com `PERFIS_PADRAO`)
  - camada de acesso ao banco que sempre abre transação com `app.empresa_id`
  - checagem de permissão no servidor em toda ação
  - telas: Primeiro acesso, Estoque (lista, filtros, busca por IMEI),
    Entrada de aparelhos (tela única), Ficha do aparelho, Configurações
    (usuários e permissões, listas e numeração)
  - testes de ponta a ponta (Playwright) dos fluxos de entrada e busca, em
    celular, tablet e computador
  - também entrou: equipe com convite por e-mail, CNPJ alfanumérico
- [x] **1c · Estoque completo** (`v0.3.0`)
  - PWA (instalar no celular) e listas editáveis (origens de cliente,
    motivos de baixa, defeitos)
  - acessórios e peças por quantidade, com saldo e custo médio ponderado
  - etiquetas com código de barras (A4 e térmica)
  - inventário por leitura de código, com resultado e ajustes
  - importação por planilha (aparelhos na entrada; acessórios e peças)
  - fotos do aparelho no Supabase Storage (bucket privado)
  - dados de exemplo na loja nova, com apagar num clique
  - também entrou: registro de erros do navegador e página sem tradução automática

## Etapa 2 — Vender

PDV numa tela, troca com avaliação e termo, pagamento misto, calculadora de
cobrança (já pronta no core), caixa, recibo e garantia.

## Etapa 3 — Assistência

OS em 3 passos, kanban, orçamento com link de aprovação, peças do estoque.

## Etapa 4 — Financeiro e clientes

Contas, maquininhas, crediário, “quanto sobrou”, pós-venda, aniversariantes,
relatórios essenciais.

## Etapa 5 — Fiscal, cotação e lançamento

NFC-e/NF-e via API, Robô de Listas, assinatura e cobrança do plano, beta com
lojas reais.
