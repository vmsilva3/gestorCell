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

## Etapa 2 — Vender (`v0.4.0`)

PDV numa tela, troca com avaliação e termo, pagamento misto, calculadora de
cobrança, caixa, recibo e garantia. Uma parte por PR:

- [x] **2-1 · Maquininhas e calculadora de cobrança**: taxas do débito e de
  cada parcela, prazo de recebimento; "quero receber X, quanto cobro"
- [x] **2-2 · Caixa**: abrir, sangria, suprimento, fechar com conferência por
  forma de pagamento e diferença com motivo
- [x] **2-3 · Vender (PDV)**: busca por IMEI ou código, carrinho, cliente
  rápido com origem, preço e desconto com limite, pagamento misto, lucro ao
  vivo, garantia
- [x] **2-4 · Recibo e termo de garantia**: A4 e 80 mm, link para o WhatsApp
- [x] **2-5 · Troca na venda**: aparelho de entrada com checklist e fotos,
  entra "Em revisão"; termo de responsabilidade da troca
- [x] **2-6 · Venda em espera e cancelamento**: retomar orçamento; cancelar
  com motivo devolve ao estoque e estorna

Crediário fica na etapa 4 (financeiro). Ficou para depois: valor sugerido
da troca por tabela de avaliação e NFC-e (etapa 5). A devolução parcial de
item vendido entrou depois (migração 0037).

## Etapa 3 — Assistência (`v0.5.0`)

OS em 3 passos, kanban, orçamento com link de aprovação, peças do estoque.
Uma parte por PR:

- [x] **3-1 · Nova OS e comprovante de entrada**: cliente, aparelho, defeitos,
  checklist, senha cifrada, risco, previsão, técnico, garantia; comprovante e
  link de acompanhamento
- [x] **3-2 · Quadro (kanban)**: colunas por situação, mudar situação,
  anotações internas com histórico
- [x] **3-3 · Orçamento**: cadastro de serviços, peças do estoque, link para
  o cliente aprovar
- [x] **3-4 · Entregar e faturar**: pagamentos do PDV, laudo, garantia do
  reparo e termo; peça sai do estoque, pagamento entra no caixa
- [x] **3-4b · Pix do sinal**: chave Pix da loja; no link do cliente, a chave
  e o valor do sinal; sinal registrado entra no caixa e abate na entrega
- [x] **3-5 · Fotos da OS pelo celular** (QR Code)

## Etapa 4 — Financeiro e clientes (`v0.6.0`)

Contas, maquininhas, crediário, “quanto sobrou”, pós-venda, aniversariantes,
relatórios essenciais. Uma parte por PR:

- [x] **4-1 · Contas a pagar e a receber**: lista com resumo, conta única,
  parcelada ou mensal, categoria fixa/variável, baixa parcial
- [x] **4-2 · Contas onde o dinheiro fica**: caixa, bancos e conta da
  maquininha, com saldo e transferência; baixas e vendas caem numa conta
- [x] **4-3 · Crediário**: limite por cliente, parcelas, juros e multa,
  lembrete de cobrança, baixa parcial
- [x] **4-4 · Quanto sobrou e fluxo de caixa**: DRE simples do mês e
  previsão de 30/60/90 dias
- [x] **4-5 · Clientes**: cadastro e ficha 360º, pós-venda (7/15/30/90
  dias) e aniversariantes
- [x] **4-6 · Relatórios essenciais**: vendas, lucro, estoque, OS,
  crediário, com exportar e imprimir

## Alinhar as telas ao protótipo

O protótipo é a referência de layout, medidas, textos e ordem; só se sai dele
com autorização do dono do produto. Nesta ordem, uma parte por PR:

- [x] **Início** (painel do dia, pendências, mês até agora)
- [x] **Menu do computador** (ordem, visual e aviso do caixa)
- [x] **Busca geral** (Ctrl K e no Início)
- [x] **Crediário e Financeiro**
- [x] **Vender**
- [x] **Relatórios** (catálogo do protótipo e painel da loja)
- [ ] **Clientes, Estoque e Assistência**
- [ ] **Demais telas**

Plano combinado com o dono do produto (dez/2026): terminar 100% das telas e
das funções do protótipo antes de abrir o beta. Uma parte por PR, nesta
ordem (o número é o da tela no protótipo). Em cada PR: abrir a tela do
protótipo, listar o que falta de função além do visual e fazer junto o que
o dono aprovar; o que ele deixar para depois fica anotado aqui.

- [x] **A1 · Clientes** (20 e 25): tabela com origem, compras, crediário e
  garantias, resumo do cliente ao lado, pós-venda por janela com "Marcar como
  feito" (fica na lista até marcar ou chegar o próximo marco), mensagens do
  protótipo (15 dias pede avaliação no Google, com o link em Configurações),
  "Indicado por" no cadastro e aniversariantes dos próximos 30 dias.
  Barra do celular mantida (Assistência fica; Clientes no "Mais"), por decisão
  do dono. "Nova venda" no resumo leva o cliente para o PDV (feito no A2).
- [x] **A2 · Estoque e ficha do aparelho** (3 e 13): cartões e colunas de
  markup e margem (os dois lado a lado, por decisão do dono), cor da bateria,
  marcadores livres da loja (também na busca), resultado da venda na ficha com
  a taxa da maquininha rateada, barra da garantia, "Nova venda com este
  aparelho" e "Abrir OS de garantia" preenchidos, baixa com motivo em botões e
  "Importar planilha" abrindo o importador. Mantidos além do protótipo: os
  filtros por situação e as abas de acessórios. Fora até escolher o serviço:
  consulta de restrição do IMEI (depende de fornecedor pago; decisão do dono).
- [x] **A3 · Inventário** (16 e 24): no computador, cartões (no sistema,
  bipados, faltando, divergências), campo grande com F2 e a tabela da
  contagem com os selos do protótipo, "Registrar baixa do que falta" e
  "Exportar Excel"; no celular, barra de progresso, "Escanear próximo IMEI"
  com a câmera (Android e iPhone), "Precisa de atenção" com baixa por
  aparelho e "Concluir inventário". Por decisão do dono: acessórios
  continuam, numa parte abaixo; aparelho em conserto não bipado fica "Fora
  da loja" e não conta como faltando. Sem migração.
- [x] **A4 · Entrada de aparelhos e importar planilha** (7 e 14): aparelhos
  numa tabela (modelo, IMEI, condição, bateria, custo, frete rateado, preço),
  pagamento em botões (Pago agora, A prazo com vencimento), "Imprimir
  etiquetas ao salvar"; importador em "1. Colunas" (coluna da planilha,
  exemplo, vai para) e "2. Conferência" (ok, IMEI pendente, Revisar, IMEI
  repetido). Fica para a próxima parte, por decisão do dono: **compra de
  cliente (usado)** com termo (há um rascunho no ramo
  `feat/entrada-prototipo`, sem PR, cuja migração precisa de outro número).
  Fora: restrição do IMEI (não há consulta), margem-alvo por categoria (aba
  Margens-alvo adiada) e anexar nota do fornecedor (parte separada). Sem
  migração.
- [x] **A4b · Compra de cliente (usado)** com termo e pagamento pelo caixa.
  Pedido do dono (03/12): obrigatório até o beta. Feito (migração 0048):
  botões "Compra de fornecedor" e "Compra de cliente (usado)"; "Cadastrar
  estoque que já tenho" virou link menor, também no primeiro acesso.
  Decidido com o dono: só CPF (foto do documento fica para depois), o mesmo
  checklist da troca em cada aparelho, dinheiro ou Pix pelo caixa aberto e
  "Desfazer compra" só com o mesmo caixa aberto e os aparelhos parados no
  estoque.
- [x] **A4c · Vender qualquer produto, não só celular** (pedido do dono em
  03/12, obrigatório até o beta): lojas de celular vendem também caixa de
  som, bicicleta elétrica etc. Hoje já existe "Novo produto" (Estoque ›
  Acessórios e peças), mas só com as categorias Acessório e Peça e pouco
  visível. Fazer: cadastro de produto fácil de achar (Estoque e atalho no
  Vender), categorias da própria loja (lista em Configurações) e escolher o
  produto no Vender. Feito: tipo "Outro produto", categoria da loja (lista
  "Categorias de produto", migração 0047), aba "Produtos", botão no Estoque
  e atalho no Vender. Decidido com o dono: produto com série e garantia
  (bicicleta elétrica) entra como aparelho "Outro com nº de série".
- [x] **A5 · Etiquetas com QR Code** (15). Feito (migração 0049): modelos
  da loja (o que sai, tamanho, cópias por aparelho), prévia, "Imprimir
  teste", QR Code e logo da loja. Decidido com o dono (03/12): o QR abre a
  ficha interna (pede login); tamanhos do protótipo mais o 50 × 30 que já
  existia; preço parcelado com a taxa da maquininha padrão; logo agora e
  **custo codificado** (modelo Interna) fica para depois. Sem lista de
  impressoras testadas até o dono testar uma.
- [x] **A6 · Assistência: quadro e Nova OS em 3 passos** (4 e 17). Feito
  (sem migração): números do topo, 4 colunas, cartões com prazo, painel da OS
  com próxima etapa; Nova OS em 3 passos com rascunho. Decidido com o dono
  (03/12): 4 colunas juntando as situações (Aguardando peça em Em reparo,
  com selo); passo Orçamento opcional (com itens a OS nasce enviada); checklist
  em pílulas de 3 estados. **"Quem faz"** (própria loja ou terceirizado) fica
  para depois. Previsão segue só com a data (sem hora).
- [x] **A7 · Caixa** (18). Feito (migração 0050): cartões do topo, fechamento
  na mesma tela, "Onde está o dinheiro" com o a receber das maquininhas e o
  resumo do fechamento no WhatsApp. Decidido com o dono (03/12): só o
  dinheiro se conta (Pix e cartões já vêm conferidos; "Não bate" pede o
  valor); o resumo vai ao WhatsApp do dono cadastrado em Configurações
  (sem número, a pessoa escolhe o contato); a maquininha mostra o a receber
  em 30 dias sem ligar a uma conta (ligar maquininha a conta, com o valor
  entrando no saldo na data prevista, fica para depois).
- [x] **A8 · Configurações** (8). Feito (migração 0051): abas Checklist de
  entrada e Margens-alvo. Decidido com o dono (03/12): checklist editável
  (desligar itens padrão, criar itens próprios, obrigatório só na troca; a
  conta desvinculada é sempre obrigatória); margens por condição do aparelho
  e por tipo de produto, com padrão de mercado (12/22/25/80/50/40%); usadas
  na Entrada (preço sugerido por condição) e como aviso na ficha. Renomear
  item do checklist e aviso no PDV ficam de fora.
- [x] **A9 · Calculadora de cobrança** (12). Feito (sem migração): painel
  no Vender com "Usar na venda" e a página do atalho do Início. Decidido
  com o dono (04/12): "Repassar a taxa?" começa em "Sim"; repassando, o
  "Usar na venda" sobe o preço do item de maior valor (sem linha de
  acréscimo na venda; só quem pode mudar preço); centavo exato, como já era.
  Em 24/12, no crédito passou a ser a caixinha "Repassar a taxa para o
  cliente" do Vender, para todo mundo que vende.
- [x] **A10 · Troca com termo e Vender no celular** (11 e 9). Feito (sem
  migração). Decidido com o dono (04/12): valor da troca continua digitado
  (tabela de avaliação por modelo e bateria fica para depois do beta); o
  aparelho da troca entra com o preço sugerido pela margem-alvo da condição;
  fotos na ficha depois da venda, sem foto de documento; termo assinado no
  papel, com o recibo. No celular: câmera no topo e "Guardar" no cabeçalho.
- [x] **A11 · Primeiro acesso com dados de exemplo** (10). Feito (migração
  0052). Decidido com o dono (04/12): 6 passos na ordem do protótipo, com
  "Seus clientes" antes da equipe e sem "Conta da loja"; 5 clientes de
  exemplo a mais; a venda de teste com item de exemplo fica depois de
  apagar (a tela avisa e leva a Vendas para cancelar); "Falar com o
  suporte" pelo WhatsApp de `SUPORTE_WHATSAPP`; o vídeo entra quando existir.
- [x] **A12 · Estados e mensagens** (23: vazio, carregando, erro e sucesso em
  todas as telas). Feito (sem migração). Decidido com o dono (04/12):
  "Desfazer" por 8 segundos só em editar preço e mudar a situação da OS
  (quando o quadro deixa voltar); venda finalizada mostra o aviso sem
  Desfazer (desfazer é "Cancelar venda", com confirmação); sem internet no
  Vender, só o aviso (a venda sem internet fica para depois); a janela da
  baixa diz que ela não volta (não há desfazer em 24 horas)
- [x] **A13 · Revisão final**: as fotos do CI (celular e computador) lado
  a lado com o protótipo, e um teste de ponta a ponta do dia da loja
  (abrir caixa, entrada, venda com troca, OS, crediário, fechar caixa).
  Feito (sem migração). Lista completa em `docs/revisao-a13.md`. Decidido
  com o dono (04/12): corrigir os ajustes visuais (arquivo em português,
  barra do celular na ordem do protótipo, F12, entrada em duas colunas) e
  deixar o que muda o fluxo para depois (abaixo). Também em 04/12: guarda
  dos artefatos do CI em 3 dias (fotos) e 1 dia (relatório de erro), e os
  artefatos antigos apagados, porque a cota do GitHub tinha lotado.

Pendências do protótipo que mudam o fluxo, achadas no A13 e deixadas para
depois pelo dono (04/12), uma parte por PR quando forem priorizadas:
troca com fotos do aparelho, foto do documento, assinatura na tela e a conta
do valor pela tabela da loja (tela 11); anexar a nota do fornecedor na
entrada (7); "enviar recibo e garantia no WhatsApp" ao finalizar a venda (2);
sete relatórios (lucro por venda, origem dos clientes, trocas recebidas,
baixas, defeitos mais comuns, retornos em garantia, fluxo de caixa) (21);
fotos dentro da Nova OS (17); vídeo de boas-vindas (10); consulta de
restrição do IMEI (13); inventário com a lista completa (16); pós-venda e
aniversariantes na mesma página de Clientes (20); escolher a maquininha na
calculadora (12).

**Tema escuro** (pedido do dono, fora do protótipo; proposta "liso" aprovada
numa prévia): feito. Pendência: a página de venda (`apps/web/public/site`)
não mudou. Ela já segue o claro ou escuro do aparelho por conta própria, mas
não lê a escolha feita no sistema.

A tela 6 (cotação de fornecedores) fica de fora: o Robô de Listas é um
produto à parte do dono do produto e a integração vem depois.

## Etapa 5 — Fiscal, cobrança e lançamento

NFC-e/NF-e via API, assinatura e cobrança do plano, beta com lojas reais. O
Robô de Listas (cotação) é um produto à parte do dono do produto: integração
fica para depois. Uma parte por PR:

- [x] **5-1 · Preparar o beta**: importar clientes por planilha e "Começar a
  usar" no Início até a primeira venda
- [x] **5-1b · Comissão da equipe**: percentual por pessoa sobre vendas
  (total ou lucro) e sobre serviços da OS, gravado na venda e na entrega;
  relatório do período com planilha
- [ ] **5-B · Beta (código)**, depois das telas, uma parte por PR (ver
  `docs/beta.md`):
  - [x] B1 · Páginas públicas `/termos` e `/privacidade` (rascunho para
    revisão jurídica; a loja é controladora dos dados dos clientes dela e o
    sistema é operador, pela LGPD), aceite obrigatório no "Criar conta"
    gravado com data e versão (migração 0054) e links em Entrar, Criar conta
    e Configurações. Regras do beta no texto (versão 09/12/2026: 3 meses,
    lojas por convite, desconto vitalício, 30 dias para exportar, foro
    Valinhos-SP). Texto final em 17/12/2026, sem advogado (decisão do dono):
    fornecedora Givion, contato suporte.givion@gmail.com, Resend
  - [x] B2 · Quem já tem conta (ou a versão dos termos mudou) aceita no
    próximo acesso (quem cuida da conta aceita pela loja)
  - [x] B3 · Canal de suporte no app (WhatsApp por variável de ambiente
    `SUPORTE_WHATSAPP`): "Falar com o suporte" no menu (computador e
    celular), no Início, no fim das Configurações e nas telas de erro e de
    página não encontrada, com mensagem pronta (loja, usuário e o código do
    erro). Sem a variável, nenhum botão aparece
  - [x] B4 · Exportar todos os dados da loja (clientes, estoque, vendas, OS,
    financeiro) num arquivo só, pelo dono da conta (.zip com um CSV por
    assunto, em Configurações > Loja, sem migração)
  - [x] B5 · Convite, confirmação e nova senha com `token_hash` e botão
    "Aceitar" (`/auth/aceitar`; modelos em `supabase/templates/`). SMTP
    próprio em 16/12/2026 e modelos colados no Supabase em 17/12/2026, pelo dono
  - [x] B6 · Página de venda em `/` para quem não está logado ("Entrar" e
    "Entrar no beta grátis", que leva ao Criar conta)
  - [x] B7 · Aprovação de lojas novas (migração 0055): a loja criada espera
    o dono do produto aprovar em `/aprovar-lojas` antes de usar (decisão do
    dono, 06/12/2026). Entra no ar junto com o B6 (página de venda em `/`).
    Aviso por e-mail de loja nova fica para depois do SMTP próprio
- [ ] **5-2 · Nota fiscal** (NFC-e, NF-e, NFS-e): depende do provedor da API
  fiscal e de um certificado A1 de teste (decisão do dono do produto)
- [x] **5-3 · Assinatura e cobrança do plano** pela Stripe, sem beta grátis
  (decisões do dono em 16/12/2026, ADR 0005: R$ 59,90/mês de fundador, 7 dias
  de teste sem cartão, só ver e exportar após 15 dias de atraso, nada apagado
  por atraso). Uma parte por PR:
  - [x] C1 · Regras da assinatura no core (`assinatura.ts`): situações,
    acesso da loja, aviso, o que fica liberado em só leitura e a situação da
    Stripe. Sem banco nem tela
  - [x] C1b · Core no teste sem cartão (decisão de 16/12/2026): `em_teste`
    começa ao criar a conta, sem cartão; acabou o teste sem cartão, só ver e
    exportar até assinar (`ASSINATURA_PENDENTE`); pagamento não concluído na
    Stripe não tira a loja do teste
  - [x] C2 · Banco (migração 0062): assinatura por loja e registro dos avisos
    da Stripe (somente inclusão, sem repetir, aviso velho não volta a
    situação); lojas existentes em cortesia, loja nova nasce em teste sem
    cartão; teste do banco 68
  - [x] C3 · Ligação com a Stripe (`lib/cobranca`, falsa nos testes): página
    de pagamento e portal da Stripe, rota `/api/stripe/aviso` que confere a
    assinatura do aviso e lê a assinatura de novo na Stripe
  - [x] C4 · Tela "Assinatura" em Configurações (fora do protótipo: prévia
    aprovada pelo dono em 16/12/2026), só com `config.assinatura`
  - [x] C5 · Aviso na casca e só leitura (`exigirPermissao` usa `conferirAcao`)
  - [x] C6 · Cadastro: loja nova começa os 7 dias grátis sem cartão e fica
    liberada sozinha; cadastra o cartão para continuar; `/aprovar-lojas`
    continua para recusar
  - [x] C7 · Textos: termos (nova `VERSAO_TERMOS`), privacidade (Stripe),
    `docs/beta.md` e a tela "Cadastro não aprovado" (ainda falam do beta).
    A página de venda já foi (16/12/2026)

Ideias que ficaram para depois das telas (decididas com o dono em 04/12, no
A12):

- [x] **Venda sem internet** no Vender (migração 0057): guarda no aparelho,
  comprovante provisório e envio quando a conexão volta, sem gravar duas
  vezes; dinheiro, cartão, Pix e crediário; troca só com internet; até 3
  dias; o que der problema fica pendente. Depois: abrir o Vender sem
  internet mesmo recarregando a página (service worker).
- [x] **Estornar baixa** (migração 0056): o Dono devolve ao estoque, como
  "Em revisão", um aparelho baixado por engano, com motivo, como uma
  movimentação nova no histórico. Sem prazo; não vale para a baixa feita
  pelo sistema nem para IMEI que já voltou ao estoque.
- [ ] **Valor sugerido na troca** por tabela de avaliação por modelo:
  **depois do beta** (decisão do dono do produto em 09/12/2026).
- [ ] **Repositório privado sem pagar e sem cartão**: o dono avalia mais para
  frente (23/12/2026); até lá, fica público. Pesquisa de 23/12/2026:
  - No GitHub privado sem cartão, a cópia diária e o CI não iniciaram.
  - CI: 5.039 minutos de 1 a 20/12/2026 (4.102 do `e2e`); não cabe em
    nenhuma cota grátis vista (CircleCI 3.000 min/mês com 2 CPUs, GitHub
    cerca de 2.000, GitLab 400). Com o `e2e` uma vez por PR e sem repetir na
    `main`, cerca de 2.050, medidos em máquina de 4 CPUs.
  - Primeiro passo ao retomar: medir o `e2e` no CircleCI com o repositório
    ainda público. Só fechar se couber.
  - Cópia: caberia no GitLab ou no CircleCI (não testado; o GitLab pode pedir
    cartão para confirmar a conta). Levar e testar antes de fechar.
  - Conferir de novo os preços e as cotas, que mudam.

- [ ] **5-4 · Lançamento** (cobrar a primeira loja): nada trava desde
  18/12/2026 (o dono deixou o teste no Android para depois). Recomendado
  antes da primeira loja, tudo feito: campo "Contado", aviso de caixa aberto
  há mais de 24 horas e aviso ao sair do Vender. Lista
  completa em `docs/estado-atual.md` ("Próximo passo: lançar") e no
  cronograma de 23/12/2026.

Nota fiscal e cobrança do plano ficam para o fim, por decisão do dono do
produto (fornecedores, preços e planos a decidir com calma). Antes delas,
seguem as melhorias que não dependem de fornecedor.
