# Changelog

Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/),
versões seguindo [SemVer](https://semver.org/lang/pt-BR/).

## [Não lançado]

### Novidades

- Telas de acesso iguais a Criar conta: Esqueci minha senha, Criar senha,
  Concluir cadastro, Aceitar termos e as telas do link do e-mail ganham o logo.
  Criar senha tem o olho nos dois campos, Entrar tem o link para o site, e os
  links ficam mais fáceis de tocar. Quando dá erro, o que foi digitado continua
  no campo, com o cursor no que precisa ser corrigido.
- Aviso ao lançar conta a receber: em Financeiro › Novo lançamento, "A receber"
  lembra que a venda no cartão feita pelo Givtec já está em Contas a receber.
  Lançar o depósito da maquininha à mão contava a venda duas vezes no "Quanto
  sobrou". O cálculo não muda. Sem migração.
- Criar conta com a cara da marca: a tela ganha o logo, o olho para mostrar a
  senha e o link "Site do Givtec". A caixinha dos termos e os links do rodapé
  ficam maiores (os do Entrar também). Quando algum campo tem erro, a senha e o
  aceite não se perdem mais, e o cursor vai ao primeiro campo a corrigir. As
  regras do cadastro não mudam. Sem migração.
- Botões pequenos mais fáceis de acertar: o checklist da troca e da Entrada, o
  filtro de contas do Financeiro, os marcadores do aparelho e as listas das
  Configurações ficam com 36 px de altura em todas as telas, e o toque vale numa
  área de 44 px em volta. O × do marcador também. Sem migração.
- Aviso do caixa aberto no Financeiro: com venda ou recebimento em Pix ou
  dinheiro no caixa, uma faixa abaixo dos cartões diz quanto ainda não está no
  saldo e leva a "Fechar caixa" (o botão do topo sai enquanto ela aparece).
  Troco, suprimento, sangria e cartão não contam. Fechado o caixa, o valor entra
  no saldo e a faixa some. A regra do dinheiro não mudou. Sem migração.
- Contato pelo WhatsApp na página de venda: "Tirar dúvida no WhatsApp", abaixo
  de "Começar teste grátis" no cartão de preço, e "Chamar no WhatsApp" no fim
  das dúvidas. A conversa abre com a mensagem pronta e vai para o número do
  suporte, que fica só no servidor. Sem migração.
- Repassar a taxa do cartão: no Vender, o pagamento no Crédito tem a caixinha
  "Repassar a taxa para o cliente". Marcada, o total sobe o bastante para a loja
  receber o preço cheio, e a taxa deixa de sair do lucro. Começa desmarcada em
  toda venda e vale para quem vende, mesmo sem poder mudar preço. No pagamento
  dividido, cada parte no crédito tem a sua. A taxa entra no preço do item, sem
  linha separada no recibo. Na Calculadora, "Usar na venda" no crédito marca a
  caixinha em vez de mudar o preço; no débito nada muda. O limite de desconto é
  conferido sobre o preço sem a taxa. Sem migração. Vale também na venda sem
  internet, com teste próprio.
- Finalizar sempre à mão no celular: no Vender, a barra de baixo acompanha a
  venda até o fim. Escolhida a forma de pagamento, "Cobrar" vira "Finalizar
  venda", com a forma, o total, quanto falta ou o troco ao lado. Se falta algo
  (valor, cliente, IMEI, limite do crediário, desconto), o botão vira "Ver o que
  falta" e leva até o campo. O erro ao finalizar aparece na própria barra. No
  pagamento dividido, forma e valor ficam na mesma linha. No computador nada
  muda. Sem migração.
- Mudar a etapa da OS num toque: cada cartão do quadro da Assistência traz o
  próximo passo. "Peça chegou" e "Reparo pronto" mudam na hora, com Desfazer;
  "Fazer orçamento", "Ver orçamento" e "Entregar" abrem a ficha no lugar certo.
  As demais ficam em "Outra etapa" (no cartão, no celular; no painel ao lado, no
  computador), no lugar da lista com "Mover". O que não dá para desfazer agora
  pergunta antes, no quadro e na ficha: sem conserto, começar o reparo sem
  aprovação, passar adiante um orçamento que o cliente não respondeu (grava como
  aprovado) e voltar um orçamento já enviado. "Aguardando aprovação" só por
  "Enviar para o cliente aprovar". "Aguardando peça" aparece uma vez só no
  cartão. Sem migração.
- Botão de fechar o caixa diz o que faz: passa a ser só "Fechar caixa", e uma
  linha explica o próximo passo ("Na próxima tela você envia o resumo ao
  dono."). O fechamento e o envio pelo WhatsApp continuam iguais. Sem migração.
- Mudar o preço de vários aparelhos: "Mudar preços", no Estoque, abre a lista
  com a busca e os filtros que estavam ligados. Escolha os aparelhos, baixe ou
  aumente em R$ ou %, ou dê um preço fixo, e confira o antes e o depois de cada
  um. A tela avisa quem fica abaixo do custo (só para quem pode ver custo) e
  deixa salvar. Em %, o preço novo é arredondado para o real inteiro. Aparelho
  sem preço só aceita preço fixo, e preço zero ou negativo não salva. Se algum
  aparelho mudar ou sair do estoque enquanto você confere, nada é salvo e a
  tela diz qual foi. Vale para quem já muda o preço na ficha, até 500 por vez,
  e o histórico de cada aparelho mostra quem mudou. Sem migração.
- Custos da venda: brinde e frete que a loja paga agora baixam o lucro da venda,
  sem mudar o total cobrado nem o recibo. No Vender, "Custos da venda" lança
  brinde, frete ou outro e liga a uma conta a pagar já lançada, cria a conta ou
  fica sem conta. A conta ligada desconta uma vez só no "Quanto sobrou". Dá para
  lançar ou tirar depois, na ficha da venda, que guarda quem mudou e quando.
  Produto do estoque ganha "Dar de brinde": sai por R$ 0,00 e baixa o estoque.
  Comissão sobre o lucro já desconta esses custos. Venda cancelada solta a
  conta, que volta a ser despesa. Só quem vê custo e lucro vê e lança; ligar ou
  criar conta pede também a permissão de lançar contas. O "Exportar dados" ganha
  a planilha `vendas-custos.csv`. Migração 0068.
- "Indicado por" no cadastro do cliente mostra a lista dos clientes da loja
  enquanto digita (2 letras do nome ou 4 dígitos do WhatsApp), com nome e
  WhatsApp. O escolhido fica marcado, com "Trocar" e "Tirar", e dois clientes
  com o mesmo nome não confundem mais. Sem migração.
- Orçamento da OS com nome nos valores: no celular e no tablet, cada item
  mostra o nome e o total em cima e, embaixo, o tipo e a conta ("Serviço · 1 ×
  R$ 30,00"), no lugar dos números soltos. No computador nada muda. Sem
  migração.
- Busca de clientes mostra o que aceita: o campo diz "Nome, WhatsApp ou CPF", no
  lugar de só "Nome". A busca é a mesma, que já encontrava pelos três. No
  celular e no tablet, a letra da dica é um pouco menor, para caber inteira. Sem
  migração.
- Mais filtros e ordem no Estoque: condição (dá para marcar mais de uma), preço
  de/até e bateria a partir de X%, e a ordem por mais novo, mais parado, menor
  e maior preço. O botão mostra quantos filtros estão ligados e o de aplicar
  mostra o resultado antes ("Ver 8 aparelhos"), sempre sobre o estoque inteiro.
  Cada filtro ligado vira uma etiqueta que sai com um toque. Sem preço fica de
  fora do filtro de preço e vai para o fim na ordem por preço; lacrado sem
  bateria informada passa no filtro de bateria. "Mais parado" mostra há quantos
  dias o aparelho entrou. No celular, as situações ficam numa linha que
  desliza. Sem migração.
- Vermelho só para o que apaga: os botões de texto passam a ser verdes, e o
  vermelho fica em remover, descartar, limpar, desativar, desligar, cancelar
  de vez (orçamento, conta e OS), gerar link novo e desfazer compra. "Cadastrar
  cliente novo", "Trocar" e o "Cancelar" que só fecha um formulário deixam de
  parecer perigosos. Sem migração.
- Escolher o modelo em três toques, igual na Entrada, na Troca e na OS: digita
  o modelo e toca na capacidade e na cor. Só aparecem as opções que existem
  para aquele modelo, e a opção única já vem marcada. "Trocar" reabre com tudo
  marcado, e digitar o nome inteiro continua valendo ("13 128 est" acha o
  iPhone 13 128 GB Estelar). Na OS dá para marcar "Não sei" ou usar o texto
  como foi digitado. Na Troca, quem faz entrada no estoque cadastra ali mesmo o
  modelo que falta; os outros veem a quem pedir. Sem migração.
- Editar a troca já lançada na venda: "Editar", ao lado de "Remover", abre o
  painel com tudo preenchido e salvar atualiza a mesma troca e o total a
  cobrar. Fechar o painel com dados (×, Cancelar ou Esc) pergunta antes de
  descartar; sem mudança, fecha direto. Checklist, conta desvinculada, IMEI e
  valor continuam conferidos. Sem migração.
- Limite do crediário sem sair da venda: ao escolher Crediário com um cliente,
  o Vender mostra na hora o limite disponível (ou "Sem limite"), quanto a venda
  usa e quanto sobra ou falta. Quem lança contas no financeiro (Dono e Gerente,
  por padrão) define ou aumenta o limite ali mesmo; os outros veem a quem
  pedir. Na venda dividida, só a parte no crediário conta. O banco continua
  conferindo ao finalizar. Sem migração.
- Financeiro abre no que vence agora: a lista traz as vencidas e os próximos 30
  dias, com os atalhos Vencidas, Este mês, Todas e Pagas. Uma linha mostra a
  quantidade e o total do que falta, igual ao cartão "A pagar". Em Contas a
  receber e Crediário, aparece também quanto está na outra aba, porque o
  cartão "A receber" soma as duas. A data mostra o ano quando a conta é de
  outro ano. "Este mês" agora traz só o que está em aberto, "Próximos 7 dias"
  saiu, e a busca procura em todas as datas. Sem migração.
- Entrada de aparelhos mais rápida: "Adicionar igual" repete modelo, condição,
  custo e preço digitado do último aparelho, com a etiqueta "Repetido do
  anterior", e leva o cursor para o IMEI. IMEI, número de série, bateria e
  checklist ficam vazios. "Adicionar em branco" continua como antes. No celular
  e no tablet, cada aparelho tem a câmera para ler o IMEI: código que não é
  IMEI, ou que já está em outro aparelho da lista, não entra e a tela diz por
  quê. O rascunho guarda os repetidos. Sem migração.
- Vendas com busca (número, cliente ou IMEI, inclusive o da troca), atalhos de
  período (Hoje, 7 dias, 30 dias e Período) e filtros de vendedor e situação.
  Mostra a quantidade e o total do filtro inteiro: cancelada não entra na soma
  e o valor devolvido sai dela, como nos relatórios. O total só aparece para
  quem vê o faturamento. "Ver mais vendas" continua a lista além das 100, e no
  celular cada venda ocupa 2 linhas. A tela abre em Hoje; a busca procura em
  todas as datas. Sem migração.
- Borda dos campos mais visível: todo campo de digitar ou de escolher ganhou
  uma borda mais escura, nos temas claro e escuro (contraste de 1,3 para mais
  de 3, a referência de acessibilidade). Cartões, tabelas, linhas divisórias e
  botões continuam iguais, e o campo com erro segue vermelho. Sem migração.
- Listas curtas no celular e no tablet: no Estoque, cada aparelho ocupa 2
  linhas (modelo e preço; final do IMEI, condição, bateria e situação) e a
  linha inteira abre a ficha, onde ficam fornecedor, custo, markup e margem.
  Contas a pagar e a receber e movimentos do Caixa seguem o mesmo formato,
  com todas as informações e os botões Pagar, Receber, Editar e Cobrar. No
  computador nada muda. Sem migração.
- Pendência registrada no `docs/roadmap.md`: deixar o repositório privado sem
  pagar, com a pesquisa de 23/12/2026. Por decisão do dono, fica público por
  enquanto. Só documentação.
- Caixa: o campo "Contado" do fechamento ganhou o visual dos outros campos
  (borda, fundo e altura de toque). Caixa aberto há mais de 24 horas agora
  avisa na tela do Caixa, no Vender e no menu do computador, com o link para
  fechar; é só aviso, não trava a venda. Sem migração.
- Cronograma do lançamento atualizado em 23/12/2026 (`docs/estado-atual.md`,
  `docs/roadmap.md`, `docs/beta.md`): nada trava a primeira loja (o dono
  deixou o teste no Android para depois), a lista do que falta foi conferida
  no código e separada entre dono e programação, com as decisões em
  aberto. Só documentação.
- Vender: sair com a venda pela metade agora pergunta antes ("Continuar
  vendendo", "Guardar e sair" ou "Sair sem guardar"). Vale para o menu, os
  links, a busca geral e o "voltar"; ao fechar ou recarregar a página, o aviso
  é o do navegador. Antes os itens sumiam sem aviso. Sem migração.
- Entrada de aparelhos: o pagamento ao fornecedor não vem mais marcado como
  "Pago agora" (relato do dono em 23/12/2026: a conta nascia paga sem ninguém
  notar). Agora a pessoa escolhe: "Pago agora" pede de qual conta saiu e tira
  o valor do saldo dela (antes não saía de lugar nenhum); "A prazo" fica em
  aberto em Contas a pagar. Depois de salvar, o aviso diz o que aconteceu com
  o pagamento. Entradas antigas não mudam. Sem migração.
- Entrada de aparelhos guarda rascunho: o que a pessoa digita (inclusive
  linhas de planilha e IMEIs colados) fica guardado sozinho no aparelho, por
  loja e usuário, por até 7 dias sem mexer. Ao abrir de novo, a tela diz
  "Continuamos de onde você parou" e deixa continuar ou começar do zero. Sair
  com a entrada pela metade (menu, links, busca geral, "voltar", recarregar)
  pergunta antes. O rascunho some só quando a entrada é salva, ou ao Sair da
  conta. CPF e WhatsApp do cliente não ficam guardados. Sem migração.
- Nova identidade visual nos e-mails (parte 3 da
  `docs/decisoes/0006-identidade-visual.md`): confirmação, convite e nova
  senha com o logo, as cores da Givtec e botão, legíveis no celular, no modo
  escuro e com imagens bloqueadas. Textos, assuntos e links não mudaram. Um
  teste confere link, logo e contraste. Modelos colados pelo dono no painel do
  Supabase em 23/12/2026 (`docs/deploy.md`). Sem migração.
- Nova identidade visual na página de venda (parte 2 da
  `docs/decisoes/0006-identidade-visual.md`): sempre escura, com o logo, as
  cores e as letras da Givtec, imagem nova ao compartilhar o link e os seis
  prints refeitos com a marca nova e dados fictícios. Textos, título e
  descrição no Google, preço e oferta não mudaram. Os prints agora saem do
  CI: `[refazer-prints]` na descrição do PR e `scripts/prints-do-site.mjs`.
- Textos da página de venda mais diretos (decisão do dono em 18/12/2026):
  abertura nova ("Controle cada aparelho pelo IMEI. Saiba o lucro real de
  cada venda."), faixa com o que está conectado, preço com lista curta e
  seção de confiança com a GIVION. Sai "quem entrar depois paga o preço
  cheio". Corrigido: a página dizia que só o dono cancela venda (o gerente
  também pode) e não dizia que a cópia diária ainda não inclui as fotos.
  Título, descrição no Google, preço e oferta não mudaram.
- Nova identidade visual no sistema (decisão do dono em 18/12/2026,
  `docs/decisoes/0006-identidade-visual.md`): logo e ícones da Givtec, cores
  do manual nos temas claro e escuro, Sora nos títulos e Inter nos textos.
  Logo completo no menu, item aberto em verde-claro e novo fundo do Entrar.
  Um teste confere o contraste dos textos e botões nos dois temas. Recibos,
  termos, etiquetas e logo de cada loja não mudam. Sem migração.
- A página de venda fica pronta para o Google (decisão do dono em
  18/12/2026: aparecer já): título e descrição com "sistema para loja de
  celular com estoque por IMEI", `robots.txt` e `sitemap.xml` abertos sem
  login, endereço oficial `givtec.com.br` (canônico), dados estruturados só
  com o que a página mostra e imagem ao compartilhar no WhatsApp. O texto das
  seis telas já vem no HTML, e os prints têm versões de 800 e 1200 px,
  carregadas só quando aparecem. Preço e oferta não mudaram. Recibo,
  orçamento e acompanhamento continuam fora do Google, agora com teste.
- Cópias de segurança na Backblaze B2 (decisão do dono em 18/12/2026): a
  cópia diária vai criptografada para o bucket privado do dono, bloqueada
  contra apagar até vencer (Object Lock; diária 30 dias, domingo 90, dia 1º
  365) e apagada depois pelo ciclo de vida do bucket. O GitHub só roda a
  rotina e não guarda mais a cópia. O teste mensal de restauração baixa da
  B2 e o log não mostra quantidades. Novo `scripts/b2.sh`; ver
  `docs/backup.md`.
- Decisões do dono em 18/12/2026 no cronograma e em `docs/estado-atual.md`:
  a hospedagem fica na Vercel grátis por enquanto, e as cópias de segurança
  vão para um repositório GitHub privado e também para a Backblaze B2
  (`docs/backup.md`).
- Segunda conversa do teste do sistema no ar (18/12/2026, telas e uso),
  conferida no código: nada trava; entram no cronograma e em
  `docs/estado-atual.md` o campo "Contado" do caixa sem estilo, seta e Enter
  nas sugestões do Vender, "Cadastrar cliente novo" em cor de alerta, Criar
  conta sem logo, olho da senha e link para o site, prévia no WhatsApp
  (`og:image`), print ilegível no celular, o "Cliente paga" fixo no
  simulador e acertos pequenos. Cronograma atualizado com o sinal de vida
  (0067) e a senha vazada conferidos no ar.
- Avaliação do teste completo do sistema no ar (18/12/2026), conferida no
  código: o `www.givtec.com.br` sem certificado (resolvido pelo dono no
  mesmo dia) e melhorias que não travam, que entram no cronograma e em
  `docs/estado-atual.md` ("Quanto sobrou" com repasse da maquininha contado
  duas vezes, aviso ao sair do Vender, aviso de caixa aberto há mais de 24
  horas e acertos pequenos de texto e conta).
- Sinal de vida diário do banco (migração 0067, decisão do dono em
  18/12/2026 de ficar no plano Free do Supabase até as lojas pagarem): o
  Free pausa o projeto depois de uma semana sem consultas, e o agendamento
  do GitHub para depois de 60 dias sem mudança no repositório. Agora o
  próprio banco grava a hora em `controle.sinal_de_vida` (uma linha só, sem
  acesso da API nem da aplicação) todo dia às 06:23 de Brasília, pelo job
  `givtec_sinal_de_vida` do pg_cron. A migração liga o pg_cron onde ele
  existe (Supabase) e pula o agendamento no Postgres puro do teste do
  banco. Teste 72 e conferência do job no ponta a ponta do CI.
- Senha vazada recusada pelo servidor (18/12/2026, sem migração; o Supabase
  fica no plano Free, que não tem essa proteção): no "Criar conta" e no
  "Definir senha" (convite e "Esqueci minha senha"), uma senha que já
  apareceu em vazamentos de outros sites é recusada com "Essa senha já
  apareceu em vazamentos de outros sites. Escolha outra." A conferência usa a
  API Pwned Passwords por faixa: só os 5 primeiros caracteres do SHA-1 da
  senha saem do servidor e a comparação é feita aqui (`senha-vazada.ts` no
  core e em `apps/web/lib/auth`). Se o serviço falhar ou passar de 2 s, o
  cadastro segue e o log registra só o motivo. `SENHA_VAZADA_CONFERENCIA`
  (`simulada` ou `desligada`) existe para testes; o ponta a ponta do CI roda
  simulado. O verificador de segurança do Supabase continua mostrando o
  aviso de senhas vazadas (ele só olha a opção do plano): é esperado.
- Cronograma do lançamento refeito em 18/12/2026, com o bloco "Seu próximo
  passo" no topo (teste num Android). Saem as correções de segurança (no
  ar), o endereço givtec.com.br e o contador (confirmados pelo dono). O
  Supabase fica no Free até as lojas pagarem (decisão do dono), com sinal de
  vida diário no banco e conferência de senha vazada pelo servidor no lugar
  do Pro. Faltam do dono: teste num Android, escolher a hospedagem (Vercel
  Pro ou Netlify grátis) e a decisão das cópias de segurança.
- Correções da revisão de segurança (passo 3) no ar em 18/12/2026 (PRs #173,
  #174 e #175, migração 0066 aplicada antes do merge); o item sai do
  cronograma do lançamento em `docs/estado-atual.md`.
- Prazo dos links do cliente e "Gerar link novo" (migração 0066, decisões do
  dono em 17/12/2026): o link do recibo (`/r/…`) abre por 1 ano; o de
  acompanhar a OS (`/acompanhar/…`), enquanto a OS está aberta e por 90 dias
  depois de entregue, sem conserto ou cancelada; o do orçamento (`/o/…`),
  até 90 dias depois de vencer. Vale também para os links já enviados. Na
  venda, na OS e no orçamento, "Gerar link novo" (com confirmação) troca o
  link: o anterior para de abrir na hora. Enviar ou copiar um link vencido
  já gera um novo sozinho. Link vencido ou trocado mostra "não encontrado"
  com a orientação de pedir um novo à loja. O banco guarda quando cada link
  foi gerado (`recibo_token_em`, `acompanhar_token_em`, `token_em`) e
  confere o prazo na leitura pelo link (`link_recibo_aberto`,
  `link_os_aberto`, `link_orcamento_aberto`; prazos iguais aos do core em
  `links.ts`).
- Relatórios conforme as permissões do perfil (17/12/2026, sem migração):
  o relatório de vendas e a planilha dele pedem "Ver faturamento da loja";
  o lucro de vendas e OS pede "Ver faturamento da loja" e "Ver custo e
  lucro"; a comissão também pede as duas; o faturado das OS aparece só com
  "Ver faturamento da loja"; o crediário em aberto pede "Ver financeiro",
  como no painel da loja; o custo do estoque continua com "Ver custo e
  lucro". Cartões, abas e planilhas seguem as mesmas regras, conferidas no
  servidor. "Exportar todos os dados" pede também "Ver faturamento da loja"
  e "Ver custo e lucro" (o Dono tem as três por padrão).
- Privacidade nos links do cliente e nos perfis (17/12/2026, sem migração):
  o link do recibo (`/r/…`) mostra o CPF do cliente mascarado
  (`***.982.247-**`), também no termo da troca; o recibo impresso dentro da
  loja continua completo. O cartão "Vendas hoje" do Caixa aparece só para
  quem tem "Ver faturamento da loja". Na lista e na ficha do cliente, total
  gasto, valor de cada compra e crediário aparecem só para quem tem "Ver
  financeiro" ou "Ver faturamento da loja" (Vendedor e Técnico, por padrão,
  veem o cadastro, as compras e as OS sem valores). O registro de erros do
  navegador guarda o endereço dos links do cliente sem o código do link.
- Cronograma atualizado no fim de 17/12/2026: chaves reais da Stripe no ar
  com um pagamento real testado e modelos de e-mail colados no Supabase
  (feitos pelo dono); Vercel Pro passa a ser o próximo passo, antes de
  qualquer loja real assinar.
- Cronograma do lançamento (17/12/2026): o que falta para cobrar a primeira
  loja, separado entre passos do dono e programação, com ordem e datas, em
  `docs/estado-atual.md` ("Próximo passo: lançar"), no `docs/roadmap.md`
  (5-3 concluída, 5-4 Lançamento) e no `docs/beta.md` (domínio no ar).
- Cortesia pela tela "Lojas novas" (migração 0065): quem administra o Givtec
  vê todas as lojas, em grupos (esperando, últimos 30 dias, em cortesia,
  demais e recusadas), com a situação da assinatura, e tem os botões "Dar
  cortesia" e "Tirar cortesia". Tirar a cortesia dá 7 dias grátis a partir
  do dia, como loja nova (decisões do dono em 17/12/2026). Loja que paga pela
  Stripe não ganha cortesia: primeiro cancela no painel da Stripe. Cada
  mudança fica na auditoria da loja, com quem fez. Funções novas
  `lojas_da_plataforma` e `definir_cortesia`.
- Logo da loja nos documentos (migração 0064): a logo, que antes só saía nas
  etiquetas, agora vai no topo do recibo da venda (A4, 80 mm e o link
  `/r/…`, com o termo de garantia e o da troca), do comprovante da OS (A4,
  80 mm e o link `/acompanhar/…`), do termo de compra e do orçamento pelo
  link `/o/…`. Fica acima do nome da loja, como o dono escolheu na prévia;
  loja sem logo continua igual. O mesmo quadro "Logo da loja" das etiquetas
  aparece em Configurações › Loja. Os links do cliente pegam a logo pela
  função nova `logo_do_link`, que liga só aquele token; o arquivo continua
  no bucket privado, com link assinado gerado no servidor.
- Termos e privacidade: a fornecedora aparece como GIVION Technology &
  Innovation, com o site giviontech.com.br, e a privacidade lista os
  fornecedores por tipo (banco de dados, hospedagem, pagamento, e-mail e
  cópias de segurança), sem os nomes. Versão continua 2026-12-18 (ninguém
  tinha aceitado ainda).
- Termos de uso e Política de privacidade no texto final, com as respostas
  do dono (sem advogado): fornecedora **Givion** (sem CNPJ por enquanto),
  sem devolução de valores já pagos (os 7 dias grátis servem para
  conhecer), sem nota fiscal enquanto não houver CNPJ (o recibo vem da
  Stripe), responsabilidade limitada ao valor pago nos últimos 12 meses,
  contato e encarregado de dados pelo e-mail suporte.givion@gmail.com e o
  Resend no envio dos e-mails. Saíram a faixa "Rascunho em revisão
  jurídica" e todos os trechos "A definir". Nova versão (`2026-12-18`):
  quem cuida da conta aceita o texto final no próximo acesso.
- Cobrança do plano, parte C7: os Termos de uso trocam o beta grátis pelas
  regras do plano (7 dias grátis sem cartão, R$ 59,90/mês, pagamento pela
  Stripe, atraso, cancelamento e mudança de preço) e a Política de
  privacidade cita a Stripe. Nova versão dos termos (`2026-12-17`): quem
  cuida da conta aceita de novo no próximo acesso. A tela "Cadastro não
  aprovado" não fala mais de beta e ganhou "Falar com o suporte".
- Cobrança do plano, parte C6 (migração 0063): a loja nova entra liberada
  sozinha ao criar a conta, com 7 dias grátis sem cartão; não espera mais a
  aprovação. A tela de quem administra (`/aprovar-lojas`) virou "Lojas
  novas": as criadas nos últimos 30 dias podem ser recusadas (a loja deixa de
  entrar) e as recusadas, aprovadas de novo. O cadastro avisa "São 7 dias
  grátis, sem cartão".
- Cobrança do plano, parte C5: faixa no topo das telas da loja quando o teste
  grátis está acabando (2 dias), quando o pagamento não passou (com o prazo) e
  quando a loja fica só para ver e exportar. Quem cuida da conta vê o botão
  para a aba Assinatura; os outros, "avise quem cuida da conta". Com a loja só
  para ver e exportar, toda ação que grava é recusada no servidor
  (`exigirPermissao`), menos exportar e cuidar da assinatura; baixar
  planilhas e mandar o link de recibo, OS ou orçamento continuam. A venda
  feita sem internet fica guardada com o aviso.
- Cobrança do plano, parte C4: aba **Assinatura** em Configurações, só para
  quem tem `config.assinatura` (o Dono). Mostra a situação da loja (teste
  grátis com os dias que faltam, em dia, pagamento pendente com a data limite,
  só ver e exportar, cancelada ou cortesia), o preço e o botão certo:
  "Assinar com cartão" (página de pagamento da Stripe) ou "Gerenciar
  pagamento"/"Atualizar cartão" (portal da Stripe), e quatro dúvidas curtas.
  Fora do protótipo, com prévia aprovada pelo dono. Ao voltar da Stripe, a
  tela diz se o cartão foi recebido ou se a pessoa saiu sem assinar.
- Cobrança do plano, parte C3: ligação com a Stripe (`lib/cobranca`). Ações
  "assinar" (página de pagamento da Stripe, com os dias grátis que faltam do
  teste) e "gerenciar pagamento" (portal da Stripe), só com
  `config.assinatura`; rota `/api/stripe/aviso`, que confere a assinatura do
  aviso, lê a assinatura de novo na Stripe e grava pelo
  `registrar_evento_stripe` (a leitura mais nova vence). Chaves
  `STRIPE_SECRET_KEY` e `STRIPE_WEBHOOK_SECRET` opcionais, conferidas no
  início do servidor. Dependência nova: `stripe` 23.3.0. Ainda sem tela (C4).
- Preço de fundador ajustado pelo dono de R$ 59 para **R$ 59,90** por mês
  (16/12/2026): página de venda, `PRECO_FUNDADOR` no core (5990 centavos),
  ADR 0005 e documentos. Na página, o nome passa a ser "Preço de loja
  parceira" (pedido do dono), e o cartão só aparece como "sem cartão" no
  teste ("Gostou? Assine para continuar").
- Cobrança do plano, parte C2 (migração 0062): a assinatura de cada loja
  (situação, preço, fim do teste, desde quando atrasou e o cliente da Stripe)
  e o registro de cada aviso da Stripe, somente inclusão. A aplicação só lê;
  grava pelas funções `ligar_cliente_stripe` e `registrar_evento_stripe`
  (o mesmo aviso não vale duas vezes; aviso velho fica registrado sem mudar
  a situação). As lojas que já existem ficam como cortesia; loja nova nasce
  nos 7 dias de teste, sem cartão. Teste do banco 68. Junto, o core passou
  para o teste sem cartão (decisão do dono no mesmo dia): acabou o teste sem
  cartão, a loja só vê e exporta até assinar (`ASSINATURA_PENDENTE`), e o
  pagamento ainda não concluído na Stripe não tira a loja do teste. Ainda não
  muda nada na tela.
- Página de venda (`/`) sem o beta e com a assinatura: R$ 59 por mês de
  preço de fundador (mantido enquanto a conta ficar ativa; quem entrar depois
  paga o preço cheio, sem valor na página), 7 dias grátis sem cartão
  (o cartão vem para continuar), cancelar quando quiser e nada apagado por
  atraso. Decisão do dono, no mesmo dia: o teste é sem cartão (ADR 0005
  atualizada; o core da C1 muda na C1b). Botões "Começar o teste
  grátis" e "Testar 7 dias grátis"; dúvidas novas "Posso cancelar?" e "E se o
  pagamento falhar?". Saíram "lojas selecionadas", "janeiro de 2027", "loja
  parceira" e "desconto vitalício". Decisão do dono em 16/12/2026: o sistema
  só abre depois da cobrança, então a página já fala como vai funcionar
  (parte C7 da cobrança, só a página; termos e `docs/beta.md` ficam para
  depois).
- Cobrança do plano, parte C1: regras da assinatura no core
  (`packages/core/src/assinatura.ts`, com teste): situações da assinatura,
  o que a loja consegue fazer em cada uma (tudo, só ver e exportar, ou só
  assinar), avisos de fim do teste e de pagamento atrasado, e a situação da
  Stripe traduzida. Decisões do dono em 16/12/2026 na ADR 0005 (Stripe, sem
  beta grátis, R$ 59 de fundador, 7 dias de teste, só leitura após 15 dias).
  Ainda não muda nada na tela nem no banco.
- `docs/deploy.md`: Redirect URLs do Supabase corrigidos (faltava o
  `/auth/aceitar`, que os e-mails de confirmação, nova senha e convite abrem;
  localhost na porta 3000) e nova seção "Domínio": como ligar o
  `givtec.com.br` e manter `gestorcell.vercel.app` no ar. Só documentação.
- Novo nome: o sistema agora se chama **Givtec** (decisão do dono em
  16/12/2026, ADR 0004). Muda tudo o que a pessoa vê: títulos das páginas,
  menu, telas de acesso, termos e privacidade, app instalado, página de venda,
  modelos de e-mail, mensagens de WhatsApp, erros e ajuda, e o arquivo
  exportado (`givtec-<loja>-<dia>.zip`). O ícone continua "G". Nomes internos
  (pacotes, papéis do banco, chaves do navegador, endereço da Vercel) ficam
  como estão. Sem migração.
- Página de venda: os seis prints das telas agora mostram "Givtec" no menu (e
  no aviso de impressora do print de Etiquetas). Só o nome mudou na imagem.
- Financeiro: ⓘ nos cartões "A receber" e "A pagar". Abre um balão por cima da
  tela (passando o mouse, tocando ou pelo teclado), sem esticar os cartões: diz
  o que entra no total e separa, com uma barra, o que já venceu do que vence nos
  próximos 30 dias.
- Contas e saldos: "Ajustar saldo". Lança uma entrada ou saída avulsa numa conta,
  com motivo, para acertar o saldo com o que existe de verdade (por exemplo, o
  dinheiro que a loja já tinha antes do sistema). Aparece no extrato como
  "Ajuste de saldo" e fica na auditoria. Migração 0061.
- Financeiro: botão "Editar" nas contas a pagar e a receber. Conta lançada à
  mão ou importada deixa corrigir tudo (paga, não muda valor nem vencimento);
  a que veio de entrada, venda ou OS, só vencimento, categoria e observação.
  Parcelada ou mensal: "só esta" ou "esta e as próximas em aberto". Parcela de
  crediário de uma venda continua se corrigindo pela venda. A auditoria guarda
  o antes e o depois. Migração 0060.
- "Cancelar esta conta" também fica no "Editar", pede confirmação e passa a
  valer para o crediário importado sem pagamento.
- Contas a pagar e a receber: campo opcional "Fornecedor" (ou "Cliente", em A
  receber). Dá para escolher da lista ou digitar um nome novo; o nome aparece
  embaixo da descrição no Financeiro, inclusive nas contas geradas pela entrada
  de aparelhos.
- Configurações, "Listas e numeração": listas "Fornecedores de aparelhos" e
  "Fornecedores de contas", separadas, com adicionar e desativar. Quem é as
  duas coisas fica num cadastro só. Migração 0059.

### Segurança

- `docs/estado-atual.md` não mostra mais o identificador do projeto de
  produção nem e-mails pessoais, e o teste de restauração do backup não roda
  mais em PR.
- Proteções do navegador reforçadas (cabeçalhos, cookie do login e botão
  "Aceitar" dos e-mails). Sem migração.
- Nova OS: o rascunho passa a ser de cada usuário e é apagado ao Sair. Um
  rascunho começado antes desta versão é descartado.
- Entrar: o servidor repassa ao Supabase o endereço de quem está tentando, para
  o limite de tentativas contar por pessoa. Vale depois de ligar "IP Address
  Forwarding" no painel do Supabase. Sem migração.
- Sinal da OS: registrar e devolver agora pedem a permissão "Vender", além de
  "Abrir e editar OS". Quem não vende vê o sinal já recebido, sem os botões.
  Sem migração.
- Registro de erros do navegador: no máximo 60 por hora e 2.000 guardados, e os
  de mais de 30 dias são apagados. Migração 0058.

### Testes

- Web: reprova o CI quando uma tela da loja, ação do servidor ou rota nova não
  confere login e permissão (as que abrem sem login ficam numa lista no teste).
  Sem mudança no uso do sistema.
- Web: trava os limites de tamanho das listas importadas e do envio, o formato
  dos links de cliente e o aviso de "espere" quando o login recusa por excesso
  de pedidos. Sem mudança no sistema.
- Web: o CI passa a travar regras de proteção do navegador que já valiam
  (respostas com dado de loja sem cache, ações só do próprio site). Sem
  mudança no sistema.
- Banco, teste 62: reprova o CI quando uma tabela nasce sem `empresa_id`, sem
  RLS ligada e forçada ou sem política, quando uma política não filtra pela
  empresa da sessão, ou quando uma visão passa por cima da RLS. O dono do banco
  de teste agora ignora a RLS, como o `postgres` do Supabase. Sem migração.

### Corrigido

- Botões que são links ("Falar com o suporte", "Fazer agora", atalhos, abas)
  apareciam com o texto sublinhado. Agora nenhum link com cara de botão tem
  sublinhado, em nenhum estado, como no protótipo; uma regra central no
  `globais.css` cobre todas as telas e o teste
  `apps/web/lib/botoes-sem-sublinhado.test.ts` guarda isso. Link no meio do
  texto (ex.: "Termos de uso") continua sublinhado, e o contorno do foco pelo
  teclado continua visível.
- Crediário: cliente com mais de uma compra em aberto só conseguia fazer
  "Baixa parcial" na parcela mais antiga. Agora cada parcela que tem "Receber"
  tem também "Baixa parcial" (ajuste de protótipo autorizado pelo dono do
  produto).
  O título do formulário não repete mais "parcela Parcela". Sem migração.
- Crediário: a tabela de parcelas não rola mais de lado quando a ficha está ao
  lado da lista. Para todo cliente, "Baixa parcial" e "Receber" ficam numa linha
  própria abaixo da parcela (o botão solto do fim da ficha saiu), e valor,
  juros e "de R$" quebram em linhas quando falta largura.

### Adicionado

- Tema escuro no sistema (pedido do dono do produto; o protótipo de telas não
  tem). Escolha "Automático / Claro / Escuro" lembrada em cada aparelho: no
  menu lateral do computador, dentro do "Mais" no celular (quem não tem "Mais"
  vê uma lista no topo). "Automático" segue o aparelho, e a tela já abre na
  cor certa, sem piscar clara. Vale nas telas da loja, nas de entrada e
  cadastro e nos links do cliente. Recibo, comprovante, termos, etiquetas,
  QR Code, código de barras e tudo o que é impresso continuam claros. O tema
  claro não mudou. Sem migração.

### Alterado

- Seletor de tema com ícones (proposta A, escolhida pelo dono do produto):
  pílula de três ícones no menu do computador e três cartões com ícone e nome
  no "Mais" do celular. No menu do computador, a barra de rolagem só aparece
  enquanto ele rola.

- Termos de uso e Política de privacidade com as regras do beta, decididas
  pelo dono do produto em 09/12/2026: o beta dura 3 meses desde a criação da
  conta (pode ser prorrogado, com aviso); entra um número limitado de lojas,
  por convite; no fim, a loja escolhe se continua, ninguém é cobrado sem
  aceitar antes, e quem testou ganha desconto vitalício. Os dados ficam 30
  dias para exportar depois do fim da conta e depois são apagados. Os
  registros de acesso ficam guardados por 6 meses (Marco Civil). O foro é
  Valinhos (SP). Continuam "A definir": a empresa que assina (o CNPJ ainda
  será aberto), o e-mail de contato, o fornecedor de e-mail, o encarregado
  de dados e o valor máximo da responsabilidade (a ser escrito com o
  advogado). A versão dos termos passou para 09/12/2026, então o dono de
  cada loja aceita de novo no próximo acesso. Sem migração. O texto ainda
  passa por advogado.

- B5 · Link dos e-mails com botão "Aceitar": convite de funcionário,
  confirmação do cadastro e nova senha agora levam a `/auth/aceitar`
  (`token_hash`), que só mostra o botão. O token é gasto quando a pessoa toca
  nele (POST em `/auth/confirmar`), então antivírus e leitores de e-mail que
  abrem links sozinhos não consomem o convite. Modelos de e-mail em português
  em `supabase/templates/` (usados no Supabase local e no CI). Links antigos
  (`?code=` e `/auth/convite`) continuam funcionando. Sem migração.

- Página de venda: o print da aba "Crediário" agora mostra a lista de clientes
  e, ao lado, as parcelas de um cliente (vencimento, valor, situação e botão
  Receber), com dados de exemplo. Só a página pública muda, sem migração.

- Venda sem internet no Vender (migração 0057, tela 23). Quando a conexão
  cai, o Vender continua: a busca usa uma cópia do estoque e dos clientes
  baixada com a tela aberta, e "Finalizar sem internet" guarda a venda neste
  aparelho, mostra o comprovante provisório (sem número, para imprimir) e
  limpa o carrinho para a próxima. Quando a internet volta, a venda é
  enviada sozinha e o banco confere tudo de novo, como na venda com
  internet. Decisões do dono do produto: vale dinheiro, cartão, Pix (com
  aviso para conferir o Pix no celular) e crediário; troca, orçamento,
  espera, cliente novo e IMEI pendente só com internet; a venda pode ficar
  guardada até 3 dias, com aviso a partir de 24 horas; se der problema ao
  enviar (aparelho já vendido em outro caixa, caixa da venda fechado, preço
  mudado, prazo vencido), ela fica em "Vendas aguardando envio" com o motivo,
  e quem vendeu abre no Vender para acertar (entra no caixa aberto agora) ou
  descarta, com confirmação. Toda venda nova do Vender leva uma chave gerada
  no aparelho (tabela `venda_envio`, só inclusão): a mesma chave não grava
  duas vezes, nem quando a conexão cai no meio do envio. O detalhe da venda
  mostra "feita sem internet às …". Cada usuário vê só as próprias vendas
  guardadas. Sem internet, a página não pode ser recarregada (ainda não há
  modo offline instalado no navegador).

- Página de venda: sexta aba "Crediário", com print da tela (clientes com
  valor em aberto, dias de atraso e próximo vencimento, dados de exemplo).
  Só a página pública muda (`public/site`), sem migração.


- Página de venda: volta a seção "Quanto custa" da versão F aprovada (o link
  "Preço" do menu apontava para uma seção que não estava na página). Cartão
  do plano beta, "Grátis na fase beta", desconto vitalício de loja parceira
  e "O que está incluso" em seis grupos, com "Em breve: nota fiscal". O texto
  do beta segue o aprovado no PR 129 (lojas selecionadas, sem garantir vaga)
  e o botão leva ao Criar conta. Só a página pública muda, sem preço e sem
  migração.


- Revisão final das telas (A13), sem migração. As 24 telas do protótipo
  (sem a cotação) foram comparadas com as fotos do CI no celular e no
  computador; a lista do que mudou e do que ficou está em
  `docs/revisao-a13.md`. Campos de arquivo em português ("Escolher
  planilha", "Escolher imagem" e o nome do arquivo, no lugar do "Choose
  File" do navegador). Barra de baixo do celular na ordem do protótipo:
  Início, Vender, Estoque, Assistência, Mais. F12 finaliza a venda no
  computador. Entrada de aparelhos em duas colunas em telas a partir de
  1.400 px, com o resumo e o Salvar fixos à direita. "Fechar" dos campos de
  novo item em cor neutra. Filtros da Assistência e do Financeiro quebram
  linha no tablet e no computador em vez de rolar de lado; barra de rolagem
  do menu lateral só com o mouse em cima; blocos lado a lado não esticam mais
  até a altura do vizinho (crediário, ficha do aparelho, Começar a usar,
  perfis e etiquetas). Teste de ponta a ponta do dia da loja (abrir
  caixa, entrada, venda com troca, OS com aprovação pelo link, crediário com
  parcela recebida no caixa e fechar caixa sem diferença) em celular,
  tablet e computador. CI guarda as fotos por 3 dias e o relatório de erro
  por 1 dia, para não lotar a cota de artefatos do GitHub. Decidido com o
  dono (04/12): o que muda o fluxo ficou para depois, no roadmap.
- Página de venda: o print do Estoque agora mostra custo, markup e margem
  (o texto da aba deixou de dizer que ficam escondidos) e entrou uma quinta
  aba, "Financeiro", com contas a pagar, a receber e saldos de exemplo.
  Só a página pública muda (`public/site`), sem migração.

- Estornar baixa (migração 0056). Na ficha de um aparelho baixado por
  engano, o quadro "Estornar baixa" pede o motivo e confirma; o aparelho
  volta ao estoque como "Em revisão", com o preço que tinha. Nada se apaga:
  a baixa continua no histórico e o estorno entra como linha nova ("Baixa
  estornada → Em revisão · motivo"), com quem fez, e na auditoria. Sem
  prazo. Permissão nova "Estornar baixa", só no perfil Dono por padrão (a
  migração liga nos perfis Dono que já existem). Não estorna a baixa feita
  pelo próprio sistema (troca devolvida ao cliente no cancelamento, compra
  desfeita) nem aparelho cujo IMEI já voltou ao estoque em outro registro.
  O banco só aceita sair da baixa pela função `estornar_baixa`.

- Aprovação de lojas novas (B7, migração 0055). Decisão do dono do
  produto: a loja criada pelo "Criar conta" espera a aprovação antes de usar
  o sistema. Enquanto espera, vê a tela "Recebemos seu cadastro" (ou
  "Cadastro não aprovado", se recusada) e nenhuma tela nem busca da loja
  abre. Quem administra o GestorCell (e-mail na tabela
  `administrador_plataforma`, incluído direto no banco) aprova ou recusa em
  `/aprovar-lojas`, com nome, dono, e-mail e WhatsApp de cada loja; recusada
  pode ser aprovada depois. Para os outros, a tela não existe. As lojas que
  já existiam ficam liberadas, e a aplicação não consegue mudar a situação
  da loja (só as funções da plataforma).
- Página de venda no endereço principal (B6, sem migração). Quem não está
  logado e abre `/` vê a página de venda aprovada pelo dono do produto
  (versão F: fundo claro com degradê e cartões de vidro): cupom de venda
  com troca e taxa da maquininha, as cinco situações em cartões que
  deslizam, prints reais das telas com dados fictícios, cartão do plano com
  tudo o que está incluso, "Grátis na fase beta" e desconto vitalício de
  loja parceira, e dúvidas. "Entrar" leva ao login e "Entrar no beta
  grátis" ao Criar conta. Quem está logado continua indo para o Início. É
  um arquivo estático (`public/site`), mostrado pelo `proxy.ts`.
- Exportar todos os dados da loja (B4, sem migração). Em Configurações >
  Loja, "Baixar todos os dados (.zip)" gera um arquivo com o LEIA-ME e uma
  planilha CSV por assunto (clientes e fornecedores, aparelhos, produtos,
  serviços, vendas com itens, pagamentos e devoluções, ordens de serviço com
  o orçamento, contas a pagar e a receber, caixas, movimentos do caixa e das
  contas). Abre no Excel; dinheiro em reais com vírgula. Leva os dados
  pessoais dos clientes (a loja é a dona deles), mas não as fotos nem a
  senha do aparelho da OS. Só quem tem "Exportar dados" baixa; cada
  exportação fica na auditoria, só com a contagem de linhas.

### Alterado

- Página de venda: deixa claro que o beta é só para lojas selecionadas.
  "Beta com lojas selecionadas" no topo, e na seção do beta e no passo 3 do
  cadastro o texto diz que pedir o cadastro não garante vaga: cada pedido é
  analisado e a loja é avisada se foi selecionada. Só textos.
- Lojas novas: a permissão "Exportar dados" vem só no perfil Dono, como no
  protótipo (antes vinha também no Gerente). Lojas que já existem continuam
  como estão; o Dono muda em Usuários e permissões.

- Canal de suporte no app (B3, sem migração). "Falar com o suporte" abre o
  WhatsApp do suporte (variável `SUPORTE_WHATSAPP`) com a mensagem pronta,
  dizendo a loja e quem está pedindo ajuda. Fica no menu (computador e
  celular), no Início, no fim das Configurações e nas telas de erro e de
  página não encontrada, onde a mensagem já leva o código do erro. Sem a
  variável, nenhum botão de suporte aparece.
- Aceite dos termos no próximo acesso (B2, sem migração). Enquanto a loja
  não aceitou a versão em vigor dos Termos de uso e da Política de
  privacidade (lojas criadas antes do B1, ou quando a versão mudar), quem
  cuida da conta (permissão "Gerenciar assinatura", por padrão só o Dono)
  vê a tela "Aceite os termos para continuar" ao entrar e aceita pela loja.
  O resto da equipe usa normalmente. O aceite é gravado com origem
  "acesso", data, versão, IP e navegador; enviar duas vezes não duplica.
- Termos de uso e Política de privacidade (B1, migração 0054). Páginas
  públicas `/termos` e `/privacidade`, como rascunho para revisão jurídica:
  a loja é controladora dos dados dos clientes dela e o sistema é operador
  (LGPD); o que depende do dono (empresa que assina, regras do beta, prazo
  para apagar dados, foro, contatos) aparece marcado "A definir". O "Criar
  conta" pede "Li e aceito" (nunca vem marcado) e o aceite fica gravado,
  com data, versão, IP e navegador, numa tabela só de inclusão, junto com a
  criação da loja. Links em Entrar, Criar conta e Configurações.
- Estados e mensagens como no protótipo (tela 23), sem migração. Busca sem
  resultado e listas vazias dizem o que fazer, com "Limpar busca" e a ação
  que resolve (Estoque, Produtos, Clientes, Vender, Vendas e Assistência).
  Telas de lista carregam com esqueleto de tabela, que guarda o espaço.
  Erro inesperado numa tela da loja mantém o menu e diz o que fazer; ficha
  que não existe também. O IMEI repetido na entrada diz qual aparelho e a
  data da entrada, com "Abrir ficha". Confirmação só para o que não volta,
  numa janela com o botão dizendo a ação: baixa do aparelho (com o custo
  que vira perda), cancelar venda, devolver, apagar exemplos e fechar caixa
  com diferença (no lugar da caixinha "confirmar"). Aviso escuro embaixo
  por 8 segundos depois de salvar o preço e de mudar a situação da OS, com
  "Desfazer" (na OS, só quando o quadro deixa voltar), e depois de
  finalizar a venda. No Vender, aviso de "Sem internet" para não fechar a
  tela. Decidido com o dono (04/12): venda sem internet e estorno de baixa
  ficam para depois.

- Primeiro acesso como no protótipo (tela 10), com a migração 0052. Enquanto
  falta passo, o Início abre com "Bem-vindo, <nome>" e a frase "Sua loja já
  vem com dados de exemplo… Faltam N passos". O "Começar a usar" fica com 6
  passos na ordem do protótipo (Dados da loja, Formas de pagamento, Seus
  aparelhos, Seus clientes, Sua equipe, Primeira venda); sai "Conta da loja",
  que já nascia feito. "O que já vem pronto" traz as marcas do catálogo, o
  botão de apagar os exemplos (no lugar do aviso separado, que volta só
  quando a lista some) e "Falar com o suporte" pelo WhatsApp quando a
  variável `SUPORTE_WHATSAPP` está preenchida. A loja nova também ganha 5
  clientes de exemplo (sem WhatsApp, nome terminado em "(exemplo)"). Antes
  de apagar, a tela avisa quantas vendas de teste com item de exemplo
  existem: elas continuam em Vendas e no caixa e saem cancelando. Decidido
  com o dono (04/12). O vídeo de 2 minutos entra quando existir.

- Troca com termo e Vender no celular como no protótipo (telas 11 e 9), sem
  migração. O aparelho da troca já entra no estoque com o preço sugerido
  pela margem-alvo da condição (seminovo ou usado, das Configurações),
  arredondado para cima de R$ 10 em R$ 10; o painel mostra esse preço antes
  de confirmar, e ele muda na ficha, na revisão (decisão do dono). O painel
  avisa que o termo sai impresso junto com o recibo para o cliente assinar.
  No celular, o Vender ganha o botão "Escanear IMEI com a câmera" no topo
  (a mesma leitura do inventário) e o "Guardar venda para depois" vira um
  ícone no cabeçalho; o resumo da troca no carrinho fica em verde, como no
  protótipo. Ficaram de fora, por decisão do dono: a tabela de avaliação por
  modelo e bateria (o valor da troca continua digitado), fotos e documento
  do cliente dentro do painel (as fotos seguem na ficha, depois da venda) e
  assinatura na tela.
- Calculadora de cobrança como no protótipo (tela 12), sem migração: escolha
  da maquininha, "Repassar a taxa?" (começa em "Sim, o cliente paga a
  taxa"; em "Não", a tabela mostra quanto a loja recebe), tabela com taxa,
  cobrar, parcelas e o que a loja recebe, "Forma escolhida" com a previsão
  de entrada pelo prazo da maquininha e a mensagem para o cliente (com o
  preço à vista no Pix quando a taxa é repassada). No Vender, abre num
  painel lateral já preenchida com o que falta pagar; "Usar na venda" põe o
  pagamento no cartão com a maquininha e as parcelas escolhidas e, se a taxa
  é repassada, sobe o preço do item de maior valor (decisão do dono), por
  isso só para quem pode mudar preço. Valores no centavo exato, parcelas
  iguais. O atalho do Início continua abrindo a página `/calculadora`.
  Taxa e "Loja recebe" só aparecem para quem vê custo e lucro.
- Configurações completas como no protótipo (tela 8): abas **Checklist de
  entrada** e **Margens-alvo** (migração 0051). No checklist, dois blocos
  (Troca e compra de usado; Ordem de serviço): a loja desliga itens que não
  usa, cria itens próprios (até 15 por checklist) e, na troca, escolhe o que
  é obrigatório. "iCloud ou conta Google desvinculada" continua sempre
  obrigatório. O PDV, a compra de usado na Entrada e a Nova OS usam o
  checklist da loja; a ficha da OS, o comprovante e o link do cliente mostram
  o que foi conferido naquela OS (também itens desligados depois). Item não
  se renomeia nem se apaga: desliga-se e cria-se outro, para o histórico não
  mudar. Margens-alvo por categoria (lacrado 12%, seminovo 22%, usado 25%,
  acessórios 80%, peças 50%, outros produtos 40% de padrão): a Entrada sugere
  o preço de cada aparelho pela margem da condição (o campo de margem agora
  vem vazio e serve para usar uma margem só naquela entrada), e a ficha do
  aparelho e a do produto avisam quando o preço fica abaixo da margem-alvo
  (só para quem vê custo e lucro).

- Caixa e contas como no protótipo (tela 18). O fechamento fica na própria
  tela do Caixa: cartões do topo (Vendas hoje, Entradas no caixa em dinheiro,
  Saídas com "1 sangria · 1 compra de usado" e a Diferença ao vivo) e a
  conferência por forma. Só o dinheiro se conta, e o esperado do dinheiro só
  aparece depois de digitar o contado; Pix e cartões já vêm como "Conferido
  pelo extrato/na maquininha · ok" e pedem o valor só se a pessoa tocar em
  "Não bate". Sangria e Suprimento viraram botões ao lado de "Fechar caixa e
  enviar resumo ao dono". Ao fechar, a página do fechamento mostra o resumo
  do dia (vendas, entradas, saídas, conferência, diferença e motivo) e o
  botão que abre o WhatsApp com o texto pronto, direto na conversa do dono
  quando o número está cadastrado (Configurações › Loja › Resumo do caixa,
  migração 0050) ou escolhendo o contato quando não está. Para quem vê o
  financeiro, "Onde está o dinheiro": cada conta com o que recebe (dinheiro,
  Pix) e o saldo, e cada maquininha com o que ainda vai cair nos próximos 30
  dias, já sem a taxa, pela data prevista de cada venda; atalhos para
  transferir entre contas e criar conta. `/caixa/fechar` agora leva para
  `/caixa`.

- Assistência como no protótipo (telas 4 e 17). O quadro tem os números do
  topo (Abertas, Aguardando aprovação, Entregas hoje e, para quem vê
  faturamento, Faturado em serviços no mês), 4 colunas (Recebido, Orçamento,
  Em reparo e Pronto; "Aguardando peça" fica em Em reparo com selo) e cartões
  com o defeito e o prazo colorido ("Aguardando cliente há 2 dias", "Entrega
  hoje", "Atrasada desde 29/11", "Pronto · avisar cliente"). Tocar num cartão
  abre o painel ao lado: defeito, resumo do checklist, peças, mão de obra e
  total do orçamento, situação do link de aprovação, QR para fotos, garantia
  e senha guardada, "Enviar no WhatsApp" e a próxima etapa (avança direto
  "Peça chegou" e "Avançar para Pronto"; orçamento e entrega abrem a ficha no
  lugar certo). Filtros por situação e a lista continuam. A Nova OS virou 3
  passos (Aparelho e defeito, Checklist de entrada, Orçamento): defeitos e
  riscos do reparo em pílulas (com texto livre), checklist em pílulas de 3
  estados (cada toque: Ok, Problema, Não testado; entraram Botões e Carcaça
  sem amassado), "Deixou junto" em pílulas, rascunho salvo no navegador (sem
  a senha) e o passo Orçamento opcional: com itens, a OS já nasce com o
  orçamento enviado para o cliente aprovar, tudo numa transação só; sem
  itens, "Criar OS e orçar depois". Sem migração.

- Etiquetas com QR Code (Estoque › Imprimir etiquetas), como na tela do
  protótipo: modelos da loja com o que sai na etiqueta (modelo, condição,
  bateria, preço, preço parcelado, código de barras do IMEI, QR Code que abre
  a ficha no sistema e logo da loja), tamanho (50 × 25, 50 × 30, 60 × 40,
  100 × 50 mm ou folha A4 6180 de 3 colunas) e cópias por aparelho, com
  prévia que muda na hora, "Imprimir teste" e "Salvar modelo". Toda loja
  nasce com Vitrine (aparelhos, 60 × 40, padrão), Acessórios (produtos,
  50 × 25, padrão) e Interna (aparelhos, 50 × 25, sem preço); dá para criar
  outros e trocar o padrão. O preço parcelado ("ou 10x de R$ …") usa a taxa
  da maquininha padrão, como a Calculadora de cobrança (a loja recebe o preço
  da etiqueta). A logo da loja é enviada ali mesmo e fica no Storage privado.
  As etiquetas da entrada ("Imprimir etiquetas ao salvar"), do produto e do
  lote saem com o modelo padrão ou o escolhido, cada tamanho na sua página de
  impressão. Mudar modelo e logo pede a permissão "Configurar a loja".
  Migração 0049 (só acrescenta: tabela `modelo_etiqueta`, função
  `modelos_etiqueta_padrao`, gatilho na empresa nova e `empresa.logo_caminho`).

- Compra de cliente (usado) na Entrada de aparelhos: os botões principais
  agora são "Compra de fornecedor" e "Compra de cliente (usado)", e
  "Cadastrar estoque que já tenho" virou um link menor (o passo "Seus
  aparelhos" do primeiro acesso já abre nele). Na compra de cliente: busca ou
  cadastro rápido de quem vende, CPF obrigatório (vai no termo e fica no
  cadastro), o mesmo checklist da troca em cada aparelho (sem iCloud ou conta
  Google desvinculada a loja não compra), pagamento em dinheiro ou Pix que sai
  do caixa aberto (movimento "Compra de aparelho usado"), sem dólar, frete
  nem conta a pagar, e o aparelho entra em revisão. Ao salvar abre o termo de
  compra para imprimir e assinar (com o que a avaliação apontou), e dali as
  etiquetas. "Desfazer compra" (perfil com "Dar baixa no estoque"), com
  motivo, só enquanto o mesmo caixa está aberto e os aparelhos seguem em
  revisão ou disponíveis: o dinheiro volta ao caixa ("Compra desfeita") e os
  aparelhos são baixados. A ficha do aparelho mostra de quem foi comprado e
  o link do termo. Migração 0048 (só acrescenta: tipo de entrada "cliente",
  `cliente_id`, movimentos de caixa novos, tabelas `compra_cliente_item` e
  `compra_desfeita`, funções `registrar_compra_cliente` e
  `desfazer_compra_cliente`).
- Vender qualquer produto, não só celular: o tipo novo "Outro produto"
  (caixa de som, patinete, games…) ao lado de Acessório e Peça, e a
  "Categoria" da própria loja, com a lista "Categorias de produto" em
  Configurações › Listas (padrão: Capas e películas, Carregadores e cabos,
  Fones e caixas de som, Informática, Games, Mobilidade elétrica). A aba
  "Acessórios e peças" virou "Produtos", com filtro por tipo e busca também
  pela categoria; botão "Novo produto" no Estoque; no Vender, quando a busca
  não acha nada, um atalho abre o cadastro com o nome já digitado. Produto
  com número de série e garantia (bicicleta elétrica, console) entra como
  aparelho "Outro com nº de série". Migração 0047 (só acrescenta: tipo
  "outro", coluna `grupo` opcional e a lista nova em todas as lojas).
- Entrada de aparelhos como no protótipo: os aparelhos ficam numa tabela
  (modelo, IMEI, condição, bateria, custo, frete rateado e preço de venda, com
  o sugerido já mostrado), com "Sem IMEI? Nº de série" na própria linha e × para
  tirar. Pagamento ao fornecedor em dois botões, "Pago agora" e "A prazo" (com
  o vencimento, que aparece no resumo). "Imprimir etiquetas ao salvar" abre as
  etiquetas da entrada assim que ela é salva. Importar planilha em dois passos:
  "1. Colunas" (cada coluna da planilha, um exemplo e para onde vai) e "2.
  Conferência" (cada linha com ok, IMEI pendente, Revisar ou IMEI repetido, e o
  aviso de quantas precisam de atenção). O que é gravado não mudou. Compra de
  cliente (usado), restrição do IMEI e anexar a nota do fornecedor não existem
  ainda e não aparecem.

- Perfis de acesso editáveis (Configurações, Usuários e permissões):
  "+ Novo perfil" e "Editar permissões", com as permissões normais e as
  sensíveis em grupos. Sem escalar privilégio: ninguém dá permissão que não
  tem, nem muda um perfil com permissão que não tem, nem o próprio perfil
  (assim ninguém tira o próprio acesso de gerenciar a equipe). Nome sem
  repetir na loja; tudo vai para a auditoria. Vale na hora para quem usa o
  perfil. Sem migração.
- Inventário como no protótipo. Computador: cartões (no sistema, bipados com
  "há N min", faltando, divergências), campo grande para bipar (F2 volta para
  ele), tabela da contagem com Modelo, IMEI, situação no sistema e o selo da
  contagem (Encontrado, Não encontrado, Fora da loja, Bipado mas consta
  vendido), "Pausar", "Concluir e ajustar", "Registrar baixa do que falta"
  (abre o resultado com a baixa marcada) e "Exportar Excel" (também no
  inventário concluído). Celular: barra de progresso, botão "Escanear próximo
  IMEI" que lê o código de barras pela câmera (Android e iPhone), "Precisa de
  atenção" com "Registrar baixa" (abre a ficha na baixa) ou "Abrir ficha", e
  "Concluir inventário". Aparelho em conserto que não foi bipado agora fica
  "Fora da loja" e não conta como faltando nem entra na baixa. Acessórios e
  peças continuam sendo contados, numa parte abaixo. Biblioteca nova:
  `@zxing/browser` (só carrega quando a câmera abre).

- Estoque e ficha do aparelho como no protótipo. Estoque: cartões de
  disponíveis, valor em custo, valor de venda, markup médio e margem média;
  colunas de markup e margem; bateria em verde (90% ou mais) e laranja (abaixo
  de 85%); botão "Importar planilha" que já abre o importador da entrada.
  Ficha: selo "Em garantia" com a barra dos dias que faltam, resultado da venda
  (custo, valor vendido, taxa da maquininha, lucro e margem) ou, antes de
  vender, preço, custo, markup e margem; "Nova venda com este aparelho" e
  "Abrir OS de garantia" já preenchidos (aparelho, IMEI e cliente da venda);
  baixa com o motivo em botões. Marcadores livres da loja ("Bateria trocada",
  "Vitrine"), que também entram na busca do estoque. "Nova venda" no resumo do
  cliente agora leva o cliente para o PDV. Migração 0045.

- Clientes como no protótipo: tabela com origem, compras, total gasto,
  situação do crediário e garantias ativas, e o resumo do cliente ao lado
  (cliente desde, compras, quem indicou, último aparelho, OS e aparelhos com
  IMEI). Pós-venda por janela (7, 15, 30 e 90 dias) com contagem, sugestão e
  "Marcar como feito": o cliente fica na lista até alguém marcar ou chegar o
  próximo marco, e o sistema grava quem marcou e quando. Mensagens novas (15
  dias pede avaliação no Google, com o link em Configurações, Pós-venda; 30
  dias película e capa; 90 dias troca por um modelo mais novo). Campo
  "Indicado por" no cadastro (WhatsApp ou nome de outro cliente). Aniversariantes
  dos próximos 30 dias com "Hoje", "Amanhã" e o dia da semana. Migração 0044.

- Plano até o beta: terminar as telas e funções do protótipo (A1 a A13 no
  roadmap), depois o código do beta (termos, aceite, suporte, exportar
  dados). Checklist do lançamento em `docs/beta.md`.

- Devolver valor na venda que é a entrega de uma OS (serviço que não
  resolveu ou cobrança errada, como prevê o CDC art. 20): na venda, "Devolver
  valor ao cliente" escolhe o serviço e/ou a peça, e o reembolso sai do caixa
  aberto em dinheiro ou Pix, sem passar do que foi pago. A peça usada no
  reparo não volta ao estoque (o custo dela continua como gasto). A OS segue
  "Entregue" e ganha a anotação no histórico. "Cancelar esta venda" some
  nessas vendas (antes mostrava o erro só depois de preencher). Migração 0043.

### Alterado

- Fotos menores antes do envio, para caber mais lojas no 1 GB do Storage
  (decisão do dono, 04/12), sem migração. A foto do aparelho e da OS vai com
  lado maior de 1.280 px em WebP 0,75; onde o navegador não gera WebP (como o
  Safari do iPhone) vai em JPEG 0,70. Uma foto de exemplo de 4226 × 3170
  (6,8 MB) caiu de 314 KB (1.600 px, JPEG 0,82) para 108 KB (WebP) ou 162 KB
  (JPEG), com o IMEI legível. A logo da loja, que ia sem redução, vai com
  lado maior de 800 px em WebP 0,9 ou PNG, mantendo a transparência (a maior
  etiqueta imprime 35 mm). Imagem pequena que já é menor que a reduzida vai
  como veio.

- Listas das Configurações como no protótipo: cada lista num cartão, itens
  em pílulas (× desativa; os desativados ficam em "Desativados" com ↺ para
  reativar) e "+ Adicionar". Ordem e nomes do protótipo: Origens de cliente,
  Motivos de baixa, Defeitos de OS e a lista nova **Etiquetas de aparelho**
  (Vitrine, Anunciado no Instagram, Bateria trocada, Tela trocada), que vira
  sugestão no "+ Adicionar" marcador da ficha do aparelho. Numeração inicial
  em tabela (Documento, Próximo número, Começar a partir de). Migração 0046:
  tipo novo de lista e os quatro itens para cada loja; nenhum item existente
  muda.
- Clientes com layout melhor (aprovado pelo dono do produto). A busca voltou ao
  tamanho de um campo comum (esticava até ~390px), fica na mesma linha do
  "N clientes" e a dica diz só "Nome" (continua achando por WhatsApp e CPF).
  O WhatsApp aparece embaixo do nome, a coluna "Garantias ativas" virou
  "Garantias" e a tabela ganhou espaço. O resumo do cliente tem 300px,
  acompanha a rolagem e só fica ao lado da lista quando cabe; senão, vai
  embaixo. No celular, cada cliente é um cartão compacto: nome, WhatsApp,
  selos de origem e crediário e uma linha com compras, total e garantias.

- Configurações como no protótipo: abas no topo (Usuários e permissões,
  Maquininhas e taxas, Termos de garantia, Listas e numeração e Loja). Nada
  saiu: cada parte que estava na página longa agora fica na sua aba
  (`/configuracoes?aba=...`). Usuários e permissões mostra os perfis à
  esquerda e o perfil escolhido à direita, com as permissões sensíveis
  (Permitido ou Bloqueado) separadas; a tabela que compara todos os perfis
  continua em "Comparar todos os perfis". As maquininhas aparecem dentro da
  aba (a página `/configuracoes/maquininhas` continua). A aba Loja, pedida
  pelo dono do produto, junta dados da loja, Pix e sinal, pós-venda e passos
  dispensados. Ficaram de fora, por enquanto, as abas do protótipo que ainda
  não têm função: Checklist de entrada e Margens-alvo.

### Corrigido

- CI: quando a cota de artefatos do GitHub enche, o envio das fotos das
  telas não reprova mais o job de ponta a ponta (os testes já passaram); o
  aviso fica no job e as fotos voltam quando a cota liberar.
- Apagar os dados de exemplo não dá mais erro quando um cliente de exemplo
  foi usado numa OS, venda em espera, orçamento ou compra de usado: ele
  fica e vira cadastro comum (migração 0052).

- Apagar os dados de exemplo não dá mais erro quando a loja usou um exemplo
  na assistência (migração 0053). A peça de exemplo que está no orçamento de
  uma OS fica e vira cadastro comum, com o estoque que tiver; o aparelho de
  exemplo ligado a uma OS sai, e a OS perde só o vínculo (aparelho e IMEI
  continuam escritos nela). Decidido com o dono (04/12).

- Início, "Começar a usar": todo passo que falta ganha o botão "Fazer agora"
  (antes só o próximo da lista tinha). Com a maquininha e a equipe faltando
  ao mesmo tempo, "Sua equipe" ficava só com "Trabalho sozinho"; agora
  "Fazer agora" leva a Configurações › Equipe para quem pode gerenciar
  usuários. O marcador escuro continua só no próximo passo.

- Maquininha: depois de um erro ao salvar (uma taxa digitada errado, por
  exemplo), "Parcela até" voltava sozinho para 1x, com as caixas das
  parcelas ainda na tela. Ao corrigir e salvar, só a taxa à vista era
  gravada. Agora a escolha se mantém, e o servidor recusa salvar quando há
  taxa preenchida além de "Parcela até". Maquininha que já ficou só com a
  taxa à vista: abra "Editar taxas e prazos", escolha as parcelas e preencha
  de novo.

- Relatórios: os cartões que abriam a mesma tela viraram um só ("Vendas por
  período", com o lucro, e "Estoque e aparelhos parados").
- Exportar para o contador: a planilha passa a trazer as contas que já
  nasceram pagas (entrada de aparelhos paga na hora e contas pagas antes da
  baixa parcial existir), pela data do pagamento. Antes só saíam os
  pagamentos feitos pela baixa. Dado de exemplo não sai.
- Teste do banco do orçamento vencido falhava entre 21h e meia-noite de
  Brasília: a validade de "ontem" era calculada em UTC, e a regra confere no
  fuso de Brasília. Só o teste mudou; a regra continua a mesma.
- Orçamento de venda cuja venda foi cancelada aparece como cancelado na lista e
  no link do cliente (antes continuava "Vendido"). Migração 0040. Ajustes na
  página do cliente e nos botões da lista; some a barra de rolagem ao lado das
  abas (Vendas, Clientes, Estoque, Financeiro e Relatórios).
- Venda em espera com aparelho de IMEI pendente: ao retomar, o PDV mostra
  "IMEI pendente" e pede o IMEI antes de finalizar.
- Recebimento do crediário entra no caixa do dia (dinheiro ou Pix), como o
  cliente paga no balcão; "direto na conta" continua para depósito ou Pix
  sem vir à loja. Antes ia sempre direto para uma conta. Migração 0038.

### Adicionado

- Cancelar OS: na ficha da OS, "Cancelar OS" com motivo obrigatório, para a
  OS aberta por engano ou o cliente que desistiu. Pode em qualquer situação
  antes de "Entregue"; com sinal guardado, pede para devolver o sinal antes.
  A OS cancelada mantém o número e o histórico (motivo e auditoria), sai do
  quadro, das abertas e dos relatórios, e não muda mais. Permissão nova
  "Cancelar OS", só do perfil Dono por padrão (a loja pode dar a outro
  perfil). Migração 0042: liga a permissão no perfil Dono das lojas que já
  existem.
- Relatórios como no protótipo: a tela abre num catálogo de cartões em quatro
  grupos (Vendas, Estoque, Assistência e Financeiro), com "Exportar para o
  contador". Cada cartão abre um relatório que já existe; cartão sem relatório
  pronto não aparece, e quem não pode abrir a tela não vê o cartão. Os
  relatórios ganham "‹ Relatórios" para voltar.
- Painel da loja (`/relatorios/painel`, pelo botão em Relatórios e pelo link
  "Ver painel da loja" no mês do Início): o bloco de hoje e o mês até agora do
  Início, OS abertas e prontas, aparelhos na loja e parados há 90+ dias,
  crediário em aberto e vencido, e, no período escolhido, formas de pagamento,
  vendedores e margem por tipo (aparelhos, acessórios e peças, serviços; antes
  das taxas). Cada bloco só com a permissão de ver; um botão "Ocultar valores"
  para a tela toda, com o mesmo cookie do Início.
- Vender como no protótipo: "Nova venda" com o campo de bipar grande (F2 põe o
  cursor nele), itens e troca num cartão só, com o IMEI na etiqueta amarela, e
  os botões Adicionar troca, Desconto, Calculadora e Guardar para depois. À
  direita, "Total a cobrar" em destaque e um botão por forma de pagamento
  (Pix, Crédito, Débito, Dinheiro, Crediário): o botão cobra o total naquela
  forma, e "Dividir" abre as linhas para combinar formas, como antes. A nota
  embaixo mostra a taxa da maquininha em R$ e % (só para quem vê lucro). Lucro
  da venda escondido, com Mostrar/Ocultar (lembra a escolha, como no Início).
  A troca abre num painel ao lado, "Aparelho na troca", com checklist em
  botões, valor e a prévia do termo de responsabilidade (o mesmo do recibo).
  No celular, barra fixa com o Total e "Cobrar". O que é gravado na venda não
  mudou. NFC-e, consulta de restrição do IMEI, fotos e assinatura na troca não
  existem e não aparecem.
- Financeiro como no protótipo: Exportar para o contador (planilha com cada
  pagamento e recebimento do mês, CNPJ só de empresa), Novo lançamento, Fechar
  caixa e Crediário no topo; cartões Saldo em caixa e bancos (abre Contas e
  saldos), A receber e A pagar dos próximos 30 dias e Taxas de cartão no mês
  (só com a permissão de ver custo e lucro); abas Contas a pagar, Contas a
  receber e Crediário, com a tabela de vencimento, descrição, categoria,
  origem, valor e situação. Pagar e Receber abrem a baixa abaixo da tabela;
  na aba Crediário, Cobrar abre o WhatsApp. Fora do protótipo, com
  autorização do dono do produto: coluna Origem no lugar de Forma (a conta
  não guarda a forma), filtros e busca mantidos (o Início usa a busca), sem
  Conciliar (não há conciliação da maquininha) e "Quanto sobrou" como link
  abaixo.
- Crediário como no protótipo: cartões Em aberto, Em atraso e Recebido no mês;
  tabela "Clientes com crediário" (em aberto, dias de atraso e próximo
  vencimento) ao lado da ficha do cliente escolhido, com a venda, o limite, a
  multa e os juros e todas as parcelas (pagas também), com o juro somado na
  atrasada. Receber, Baixa parcial e Abrir WhatsApp para cobrar na ficha.
  "Novo crediário" leva ao Vender. Fora do protótipo, com autorização do dono
  do produto: limites por cliente, multa e juros e importar crediário
  continuam abaixo; crediário importado aparece como "Sistema anterior";
  atraso de até 7 dias em amarelo, acima disso em vermelho.
- Início como no protótipo: data e saudação, botões Vender, Entrada de
  aparelhos, Nova OS e Calculadora, "Precisa de você hoje" (contas vencidas ou
  de hoje, crediário atrasado, OS prontas, aparelhos parados há mais de 30 dias
  e itens abaixo do mínimo, com o link para resolver), "Vendas de hoje" com
  Ocultar valores e o mês até agora com gráfico e comparação com os mesmos dias
  do mês anterior. Cada bloco respeita as permissões. Estoque ganha o filtro
  "Parados há mais de 30 dias".
- Menu do computador como no protótipo: ordem, visual sem ícones, Configurações
  pela marca da loja e aviso do caixa (aberto desde quando e por quem, ou
  fechado), que abre o Caixa. A barra do celular não muda.
- Busca geral como no protótipo (Ctrl K, no menu e no Início): aparelho por
  IMEI ou modelo, cliente, venda e OS, só com o que a pessoa pode ver. Setas e
  Enter para abrir, F2 para Nova venda e bipe de IMEI a qualquer momento.
- "Começar a usar" some quando todos os passos estão feitos, e o passo que a
  loja não usa pode ser dispensado ("Trabalho sozinho", "Não uso
  maquininha"...), com Desfazer no Início e em Configurações. Migração 0041.
- Orçamento de venda (Vendas › Orçamentos): no PDV, "Salvar como orçamento"
  gera o OV com número, validade, cliente, itens, desconto, troca e o
  parcelado da maquininha padrão (já com a taxa). "Enviar no WhatsApp" manda
  um link sem login em que o cliente vê o resumo e toca em "Quero comprar"; a
  loja vê o aviso no Início, em Vender e em Vendas. "Virar venda" abre o PDV
  preenchido, confere preço e estoque de novo e liga a venda ao orçamento.
  Não reserva estoque. Migração 0039.
- Importar clientes por planilha (Clientes › Importar planilha): .xlsx, .csv
  ou células coladas, com as colunas reconhecidas pelo cabeçalho, prévia e
  problemas por linha; só o nome é obrigatório e quem já existe (mesmo
  WhatsApp ou CPF) fica como está. Aceita a data de nascimento do Excel.
- "Começar a usar" no Início vai até a primeira venda: dados da loja,
  aparelhos, maquininha, clientes, equipe e primeira venda.
- Comissão da equipe (Configurações › Equipe): percentual de cada pessoa
  sobre as vendas e sobre os serviços das OS em que é o técnico; a loja
  escolhe se a comissão da venda é sobre o total ou sobre o lucro. O
  percentual fica gravado na venda e na entrega da OS (mudar depois não muda
  o passado). Relatório de comissão do período por pessoa, com o detalhe de
  cada venda e OS e a planilha. Migração 0033.
- Importar crediário em aberto (Financeiro › Crediário › Importar crediário):
  uma linha por parcela (cliente, vencimento e valor; WhatsApp, CPF, o que
  comprou e o número da parcela se houver), por .xlsx, .csv ou células
  coladas. As parcelas entram direto no Crediário, sem venda, estoque nem
  caixa; o cliente é achado pelo WhatsApp, CPF ou nome, ou cadastrado; a
  mesma parcela não entra duas vezes. Migração 0034.
- Aparelho com IMEI pendente: na entrada (formulário ou planilha), o aparelho
  sem IMEI nem número de série pode entrar no estoque, marcado "IMEI
  pendente". O IMEI é informado na ficha ou no PDV, que pede o IMEI ao
  escolher o aparelho; o banco não deixa vender sem ele. Migração 0035.
- Catálogo com a linha Apple além do iPhone (iPad, MacBook, Apple Watch e
  AirPods) e as marcas mais vendidas no Brasil. Modelo que falta no catálogo
  a loja cadastra na própria entrada de aparelhos ("cadastre como modelo
  novo"), e só ela enxerga. Migração 0036. Na importação por planilha, o
  modelo que não está no catálogo também se cadastra ali mesmo, e a próxima
  planilha com o mesmo texto já sabe qual é.
- Devolução parcial (Vendas › venda › Devolver itens): o cliente devolve
  parte dos itens sem cancelar a venda inteira. O valor de cada item é o
  que foi pago (com o desconto), o aparelho volta em revisão ou disponível,
  o acessório volta ao saldo e o reembolso sai do caixa aberto (dinheiro ou
  Pix), sem passar do que o cliente pagou. Relatórios, quanto sobrou,
  comissão e total do cliente descontam a devolução. Migração 0037.

## [0.6.0] — Etapa 4: financeiro e clientes

PRs #52 a #59, todos com CI verde (tipos, testes, banco e ponta a ponta em
celular, tablet e computador). Migrações 0029 a 0032 aplicadas na produção
antes de cada merge.

### Adicionado

- Financeiro (menu Financeiro): contas a pagar e a receber com resumo
  (vencido, vence hoje, próximos 7 dias, falta no mês), filtros e busca.
  Conta nova única, parcelada (o valor é dividido) ou todo mês (aluguel,
  sistema), com categoria do plano de contas simples (fixa ou variável). Baixa
  total ou parcial com data (fica no histórico de baixas, que não se apaga);
  conta lançada à mão sem baixa pode ser cancelada. As contas da entrada de
  aparelhos e dos cartões das vendas aparecem aqui (migração 0029).
- Contas e saldos (Financeiro › Contas e saldos): contas onde o dinheiro fica
  (caixa/cofre, bancos, conta da maquininha), com saldo pelo extrato, conta
  nova com o saldo de hoje e transferência entre contas. Toda loja começa com
  "Caixa da loja" e "Conta bancária". Pagar ou receber uma conta pede a conta
  de onde saiu ou para onde entrou o dinheiro. No fechamento do caixa, o Pix
  conferido vai para a conta do Pix e o dinheiro do dia (contado − troco −
  suprimentos + sangrias) para a conta do dinheiro (migração 0030).
- Crediário: forma de pagamento no PDV (1 a 12 parcelas mensais, primeiro
  vencimento escolhido), só para cliente com limite e dentro do disponível.
  Não passa pelo caixa: vira parcelas a receber no nome do cliente. Em
  Financeiro › Crediário: parcelas em aberto por cliente com atraso, multa e
  juros (até 2% de multa, pelo CDC; juros por dia), recebimento total ou
  parcial na conta escolhida (multa e juros entram como receita à parte, ou
  são dispensados), botão "Cobrar no WhatsApp" com a mensagem pronta e
  limites por cliente (limite, devendo, disponível). Cancelar a venda cancela
  as parcelas, se nenhuma foi paga (migração 0031).
- Quanto sobrou (Financeiro › Quanto sobrou): resultado do mês (vendas −
  custo do que foi vendido − taxas de cartão = margem; − despesas fixas e
  variáveis + outras receitas = quanto sobrou, com a porcentagem), despesas
  por categoria e troca de mês; só para quem vê custo e lucro. Fluxo de caixa
  previsto: saldo de hoje nas contas e o que vence a receber e a pagar em 30,
  60 e 90 dias, com as vencidas em aberto à parte.
- Clientes (menu Clientes): lista com busca (nome, WhatsApp, CPF), total gasto,
  última compra e quem deve no crediário; cadastro com só nome e WhatsApp
  obrigatórios (mais PF/PJ com CPF/CNPJ, e-mail, aniversário com ou sem ano,
  endereço, origem e observação); ficha 360º com total gasto, compras,
  aparelhos comprados, OS, crediário e garantias ativas (da venda e do
  reparo). Pós-venda: quem comprou há 7, 15, 30 e 90 dias, com mensagem pronta
  para cada momento no WhatsApp. Aniversariantes do dia, da semana e do mês,
  com o total já gasto e o botão "Dar parabéns" (migração 0032).
- Relatórios (menu Relatórios), com período e botões "Exportar planilha"
  (CSV que abre no Excel em português) e "Imprimir" (só o conteúdo): vendas
  (faturado, ticket médio, lucro após custo e taxas, por vendedor, por forma
  de pagamento e venda a venda); estoque (aparelhos com dias parado, custo,
  preço e margem, destacando os parados há 60 e 90 dias); assistência por
  técnico (entregues, faturado, lucro e abertas); crediário em aberto. Custo e
  lucro só para quem tem "Ver custo e lucro".

## [0.5.0] — Etapa 3: assistência

PRs #44, #45 e #47 a #50 (e a revisão de layout, #46), todos com CI verde
(tipos, testes, banco e ponta a ponta em celular, tablet e computador).
Migrações 0023 a 0028 aplicadas na produção antes de cada merge.

### Adicionado

- Assistência (menu Assistência): nova OS com cliente (busca ou cadastro
  rápido), aparelho (pelo IMEI acha o do estoque e as OS anteriores),
  defeitos da lista da loja, relato, checklist de entrada (ok, problema ou
  não testado), senha ou desenho cifrados pelo servidor (quem vê fica na
  auditoria), acessórios, risco do reparo, previsão e técnico; tipo Nova ou
  Retorno em garantia (com a OS original). Lista por situação, ficha com
  histórico, comprovante de entrada (A4 e 80 mm, com termo e o risco) e link
  de acompanhamento para o cliente sem login (migração 0023).
- Quadro da assistência: colunas por situação (Orçamento, Aguardando
  aprovação, Aguardando peça, Em reparo, Pronto, Sem conserto) com "Mover
  para" em cada OS e previsão atrasada destacada; alterna para a lista. Na
  ficha: mudar situação com nota, anotação interna (o cliente não vê),
  técnico e previsão, tudo no histórico. Só as mudanças permitidas passam
  (tabela igual no core e no banco); "Entregue" só pela entrega (migração
  0024).
- Orçamento da OS: cadastro de serviços com preço de tabela (Assistência ›
  Serviços e preços), itens do orçamento com serviço da tabela ou avulso e
  peça do estoque (mostra o saldo; a peça só sai na entrega), preço ajustável
  e total conferido pelo banco. "Enviar para o cliente aprovar" gera o link e
  a mensagem do WhatsApp; o cliente vê os itens e aprova ou recusa pelo link de
  acompanhamento, sem login. A loja também registra a resposta dada no balcão
  ou por telefone. Aprovado vai para Em reparo; recusado volta para Orçamento.
  Enviado, o orçamento não muda por baixo: para mexer, a OS volta para
  Orçamento (migração 0025).
- Entrega da OS: na OS Pronta, "Entregar ao cliente" cobra o orçamento com
  desconto (dentro do limite do perfil) e uma ou mais formas de pagamento
  (dinheiro, Pix, débito, crédito parcelado pela maquininha), grava laudo e
  garantia do reparo (padrão em Configurações) e marca a OS como entregue. O
  pagamento vira uma venda ligada à OS: entra no caixa, cartão vai para
  contas a receber, as peças saem do estoque e aparece em Vendas. OS Sem
  conserto é entregue sem cobrar. O comprovante vira comprovante de entrega,
  com laudo e termo de garantia do reparo (também no link do cliente). A
  venda de uma OS não se cancela (migração 0026).
- Pix do sinal: em Configurações, chave Pix da loja (nome e cidade) e
  percentual do sinal. Com sinal configurado, o link do orçamento mostra o
  valor do sinal, a chave e o Pix copia e cola com o valor (padrão do Banco
  Central, sem integração bancária). Na ficha da OS, a loja registra o sinal
  recebido (Pix ou dinheiro; entra no caixa) ou devolve com motivo (estorno no
  caixa). Na entrega, o sinal abate do total como pagamento já feito, sem
  entrar de novo no caixa (migração 0027).
- Fotos da OS: na ficha, fotos de como o aparelho chegou (até 10, reduzidas
  no navegador, guardadas no bucket privado e vistas por link temporário) e um
  QR Code que abre no celular a página de fotos da OS, já com a câmera
  traseira. As fotos tiradas no celular aparecem na ficha (migração 0028).

### Alterado

- No celular e no tablet, as telas fora da barra de baixo (Clientes,
  Financeiro, Configurações) ficam numa linha no topo que rola de lado.

- Telas de acesso (entrar, criar conta, senha): fundo em relevo (faixas
  retas em diagonal em tons de verde, desenho próprio) e cartão com sombra e
  borda verde no topo; na tela de entrada, a marca no topo, botão de olho
  para mostrar ou esconder a senha e "Esqueci minha senha" logo abaixo do campo.

- Revisão de layout em todas as telas: espaço entre campo e botão, entre
  linhas de campos e entre seções; campos da mesma linha alinhados e com a
  mesma altura; rótulos longos encurtados (o detalhe foi para a ajuda);
  campos da ficha da OS com o visual padrão; links neutros em verde; botão
  "Mostrar lucro" não invade mais o painel de cima. O CI guarda uma foto de
  cada tela (celular, tablet e computador) para revisar o layout.
- No celular, a barra de baixo tem Início, Vender, Assistência, Estoque e
  Caixa; Configurações vai para o topo da tela.

## [0.4.0] — Etapa 2: vender

PRs #36 a #42, todos com CI verde (tipos, testes, banco e ponta a ponta em
celular, tablet e computador). Migrações 0017 a 0022 aplicadas na produção
antes de cada merge.

### Adicionado

- Maquininhas (Configurações › Maquininhas e taxas): taxa do débito, taxa de
  cada parcela do crédito (até 21x), prazos de recebimento e uma padrão
  (migração 0017).
- Calculadora de cobrança (atalho no Início): o lojista digita quanto quer
  receber e vê quanto cobrar no débito e em cada parcela, com parcelas
  iguais e a loja recebendo pelo menos o valor; copia a simulação para o
  cliente sem mostrar taxas. Contas no core (`simularCobranca`,
  `lerPercentual`).
- Caixa (menu Caixa): abrir com o troco da gaveta, sangria (com motivo, sem
  passar do dinheiro do caixa) e suprimento, e fechar com conferência por
  forma de pagamento: o sistema mostra o esperado, a pessoa informa o
  contado e a diferença exige motivo. Um caixa aberto por loja; movimentos
  somente inclusão e só com o caixa aberto; caixa fechado não muda
  (migração 0018). Histórico de fechamentos para quem vê o financeiro.
- Vender (PDV, menu Vender): busca por IMEI, série, código de barras ou nome
  (código + Enter do leitor adiciona direto), carrinho com aparelhos e
  acessórios, preço editável para quem pode, desconto em R$ ou % com limite
  por perfil, cliente opcional com cadastro rápido (nome, WhatsApp e de onde
  conheceu a loja), pagamento misto (Pix, dinheiro com troco, débito e
  crédito parcelado pela maquininha) e lucro ao vivo para quem vê custo.
  Finalizar grava tudo pela `registrar_venda`, que confere os totais de
  novo e usa o custo do banco: aparelho vendido com garantia, acessório sai
  do estoque, pagamento entra no caixa e cartão vira previsão de
  recebimento (migração 0019). Lista e detalhe das vendas.
- Configurações › Garantia e desconto: dias de garantia por condição e limite
  de desconto sem liberação.
- Recibo e termo de garantia: imprimir em folha A4 ou bobina de 80 mm, e
  mandar ao cliente pelo WhatsApp um link que abre o recibo sem login (token
  aleatório por venda; a função `recibo_publico` libera só aquela venda e não
  mostra custo). Configurações › Recibo e termo de garantia: endereço,
  WhatsApp da loja e texto do termo (vem um padrão) (migração 0020).
- Troca na venda: o aparelho do cliente entra como parte do pagamento, com
  modelo do catálogo, IMEI ou série, condição, bateria, checklist (sem a
  conta iCloud/Google desvinculada a loja não aceita) e valor. Precisa do
  cliente (CPF opcional, vai para o cadastro). Vira entrada do tipo troca e
  o aparelho fica "Em revisão" com custo igual ao valor da troca; não entra
  no caixa. O recibo traz o termo de responsabilidade da troca (migração
  0021).
- Venda em espera: "Guardar para depois" no PDV salva o carrinho (orçamento ou
  pedido) sem reservar estoque; a lista em Vender retoma ou descarta. Ao
  retomar, os itens vêm do banco de novo e o que não está mais à venda sai
  do carrinho; finalizar tira a venda da espera.
- Cancelar venda (permissão "Cancelar venda"): com motivo, pela função
  `cancelar_venda`: aparelhos voltam como disponíveis (sem garantia),
  acessórios voltam ao saldo, pagamentos saem do caixa aberto como estorno,
  previsões de cartão ficam canceladas e o aparelho da troca é devolvido ao
  cliente (sai do estoque como baixa; se já foi vendido, não deixa
  cancelar). A aplicação não altera a venda direto (migração 0022).

### Corrigido

- Formulários não perdem mais o que foi digitado quando o servidor recusa
  (o React 19 limpava todos os campos a cada envio): cadastro e movimentos
  de produto, ações da ficha do aparelho, dados da loja, numeração, listas,
  convite da equipe, inventário, dados de exemplo, caixa e maquininhas.
  Componente `Formulario`; os de adicionar e registrar limpam só quando dá
  certo.

## [0.3.0] — Etapa 1c: estoque completo

PRs #25 a #34, todos com CI verde (tipos, testes, banco e ponta a ponta em
celular, tablet e computador). Migrações 0010 a 0016 aplicadas na produção
antes de cada merge.

### Adicionado

- PWA: o GestorCell pode ser instalado na tela inicial do celular e do
  computador (manifesto, ícones gerados no build, ícone do iPhone). Sem cache
  offline de dados: tudo continua vindo do servidor.
- Listas editáveis em Configurações: motivos de baixa, origens de cliente e
  defeitos. Loja nova nasce com os padrões (migração 0010, igual ao core);
  a baixa na Ficha usa os motivos da loja.
- Acessórios e peças por quantidade (Estoque › Acessórios e peças):
  cadastro com código de barras, preço e estoque mínimo; entrada com custo,
  ajuste pela contagem e baixa com motivo; saldo e custo médio ponderado
  atualizados pelo banco a cada movimento (migração 0011), sem saldo negativo;
  alerta de abaixo do mínimo.
- Etiquetas com código de barras (Code 128, `bwip-js`): escolher aparelhos e
  quantidades de acessórios, folha A4 (6180, 30 por folha) ou térmica
  50 × 30 mm; atalhos depois da entrada, na ficha do aparelho e do produto.
- Inventário (Estoque › Inventário): bipar IMEI, serial ou código de barras
  com retorno na hora (conferido, repetido, fora do estoque, não encontrado),
  quantidade para acessórios e "Desfazer"; um inventário aberto por loja, que
  várias pessoas podem bipar. O resultado mostra aparelhos faltando e
  sobrando e a diferença de cada acessório; ao concluir, a pessoa escolhe
  ajustar os saldos, zerar os não bipados e dar baixa (Balanço) nos
  faltantes. O resultado fica guardado no histórico (migração 0013).
- Importar aparelhos de planilha na Entrada de aparelhos: arquivo .xlsx ou
  .csv (inclusive o CSV do Excel em português) ou células coladas do Excel e
  do Google Planilhas. O sistema acha o cabeçalho, sugere qual coluna é o
  quê, casa o texto do fornecedor com o catálogo (modelo, capacidade e cor) e
  pergunta só o que não souber; colunas e modelos escolhidos ficam lembrados
  para a próxima planilha (migração 0014). As linhas entram no formulário,
  que confere e salva como sempre. Sem dependência nova.
- Importar acessórios e peças de planilha (Estoque › Acessórios e peças ›
  Importar planilha): mesmo leitor de .xlsx, .csv e células coladas. Produto
  novo é cadastrado (com a primeira entrada, se tiver quantidade e custo); o
  que já existe pelo código de barras ou, sem código, pelo nome recebe a
  quantidade como entrada, sem mudar o cadastro. Problemas apontados por
  linha antes de gravar; tudo numa transação (entra tudo ou nada). As colunas
  ficam lembradas.
- Fotos do aparelho na Ficha: até 10 por aparelho, reduzidas no navegador
  (lado maior 1.600 px, JPEG) antes de enviar. Ficam no Supabase Storage em
  bucket privado ("fotos"), com caminho começando pela empresa, e aparecem
  por link assinado de 1 hora; o servidor confere o tipo pelo conteúdo
  (JPEG, PNG ou WebP). Incluir e remover exigem "Editar itens e ajustar
  estoque" e ficam na auditoria (migração 0015).
- Dados de exemplo: a loja nova já vem com 4 aparelhos, 4 acessórios, uma
  entrada (número 0, sem gastar a numeração) e um fornecedor fictícios,
  marcados como "Exemplo". Um aviso no Início e uma seção em Configurações
  apagam tudo num clique; Configurações também carrega de novo, para
  demonstração. Apagar é uma função do banco que só toca o que é exemplo; o
  histórico continua somente inclusão, com a única exceção do histórico dos
  próprios exemplos (migração 0016).

- Registro dos erros que acontecem no navegador das pessoas (tela "Algo deu
  errado"): mensagem técnica, tela, navegador e idioma, sem dados da loja
  (migração 0012; a aplicação só inclui, não lê).

### Corrigido

- Elementos escondidos para leitor de tela (como o campo de arquivo das
  fotos) não ganham mais largura das regras de campo, o que criava rolagem
  lateral no tablet e no computador.

### Alterado

- O sistema pede ao navegador para não traduzir a página: a tradução
  automática (Chrome, Edge) quebra telas feitas com React.
- Migração nova vai para a produção depois do CI verde e antes do merge
  (o merge publica o código na hora).

## [0.2.0] — Etapa 1b: aplicação web

No ar em https://gestorcell.vercel.app (Vercel, região São Paulo).

### Adicionado

- `apps/web`: base da aplicação em Next.js 16 (App Router), React 19 e
  TypeScript estrito, usando o `@gestorcell/core`; rota `/api/saude` para o deploy.
- `apps/web/lib/db`: `comEmpresa`, a única porta para os dados de uma empresa:
  abre transação, define `app.empresa_id` e `app.usuario_id` só para ela e
  traduz erros do banco com código para `ErroDominio`. `bigint` chega como
  inteiro seguro. Testes de integração em Postgres 17 no CI (isolamento entre
  empresas, contexto que não sobra no pool, rollback) e teste que proíbe
  acesso ao banco fora de `lib/db`.
- Login com e-mail e senha (Supabase Auth, `@supabase/ssr`): tela Entrar,
  Sair, `proxy.ts` que renova a sessão e manda para Entrar quem não está
  logado, e no servidor `exigirSessao` / `exigirPermissao` (sessão → usuário →
  empresa e perfil → `pode()` do core). Link de volta só aceita caminho interno.
- Migração 0006: `sessao_por_auth(auth_id)` devolve empresa, usuário e
  permissões do login, sem abrir a tabela de usuários para a aplicação.

- Cadastro da loja: tela Criar conta (nome da loja, seu nome, e-mail e
  senha) com validação no servidor; retorno do link de confirmação do e-mail
  (`/auth/confirmar`, formatos `code` e `token_hash`); tela Concluir cadastro
  para login sem loja, que chama `criar_empresa` com os perfis padrão
  (`perfisParaCadastro()` no core). Funciona com a confirmação de e-mail do
  Supabase ligada ou desligada.

- Estrutura das telas da loja: menu lateral no computador e barra inferior
  no celular, só com telas prontas e permitidas ao perfil; link para pular
  ao conteúdo.
- Início com "Começar a usar" (tela Primeiro acesso do protótipo): passos
  marcados pela situação real da loja e "O que já vem pronto" com números
  reais do catálogo e dos perfis.

- Tela Estoque: resumo (disponíveis, em estoque, valor de venda; custo e
  margem só para quem pode ver, ocultos por padrão com botão Mostrar),
  filtro por situação, busca por parte do IMEI (aceita o formato da
  etiqueta), série, modelo, cor ou fornecedor, paginação, IMEI como etiqueta
  amarela e lista em cartões no celular. Custo não sai do servidor para
  perfis sem permissão.

- Entrada de aparelhos (tela única): compra de fornecedor (escolhido ou
  cadastrado na hora) ou estoque que já tenho; custo em real ou dólar com
  cotação; frete rateado; vários IMEIs colados viram linhas; modelo do
  catálogo; preço sugerido pela margem; resumo calculado na hora com o core;
  pago na data ou a prazo. Salva numa transação (`registrar_entrada`), aponta
  por linha IMEI que já está no estoque e volta ao Estoque com aviso.

- Ficha do aparelho: identificação, histórico (entrada, frete rateado,
  mudanças de situação com quem fez, preço), valores com custo e margem
  ocultos por padrão, e ações com permissão: alterar preço, mudar situação
  (só transições manuais permitidas) e dar baixa com motivo. Cada ação vai
  para a auditoria. Lista do Estoque com link para a ficha.

- Configurações: dados da loja (nome e CNPJ), numeração de vendas, OS e
  entradas (continua a sequência, nunca volta) e perfis de acesso com o que
  cada um pode fazer. Alterações vão para a auditoria.
- CNPJ alfanumérico (Receita, desde julho de 2026): validação com dígito
  verificador no core (`cnpjValido`, `formatarCnpj`) e migração 0009, que
  aceita o formato novo na empresa e no documento de clientes e fornecedores.

- Equipe com convite por e-mail (Supabase Auth): convidar com perfil,
  mudar perfil, reenviar, desativar (também bloqueia o login) e reativar.
  Ninguém dá perfil acima do próprio, altera o próprio acesso ou mexe em
  quem tem mais permissões. Telas de aceitar convite e criar senha.
- "Esqueci minha senha" na tela Entrar, sem revelar quais e-mails têm conta.

- Testes de ponta a ponta (Playwright) no CI contra um Supabase local
  (banco, login e caixa de e-mail): criar conta, confirmar pelo e-mail,
  criar a loja, entrada, busca por IMEI e ficha, CNPJ alfanumérico, convite
  e aceite da vendedora e conferência de permissões, em celular (375),
  tablet (768) e computador (1280), checando rolagem lateral em toda tela.
- Tela "Sem acesso" quando o perfil abre uma página que não pode ver.

### Corrigido

- Valores sensíveis (custo, margem) ficam ocultos por padrão em qualquer
  tela; só aparecem dentro da área com o botão Mostrar ativo.
- Configuração faltando não quebra mais a tela com erro genérico em inglês:
  ao iniciar, o servidor confere as variáveis e diz no log, em português, o
  que falta ou está errado (inclusive conexão com o usuário `postgres`, que
  ignora a RLS). Cadastro sem `APP_URL` mostra aviso no formulário.
- Páginas de erro e de página não encontrada em português, com o código
  do erro para o suporte achar no log.
- Migração 0007: a política `usuario_por_auth_id` calcula `app.auth_id` uma
  vez por consulta, não por linha (aviso do verificador de desempenho).
- Migração 0008: a mesma política no formato que o verificador reconhece.

### Alterado

- Instalação com pnpm e `pnpm-lock.yaml` commitado; CI instala com
  `--frozen-lockfile` e passa a fazer o build da aplicação.

## [0.1.2] — Ajustes do verificador de segurança do Supabase

### Corrigido

- Migração 0004: `search_path` fixo nas 13 funções do schema public
  (lint 0011 do Supabase). Teste 12 impede função nova sem `search_path`.

### Adicionado

- Migração 0005: índices para as 8 chaves estrangeiras apontadas pelo
  verificador de desempenho do Supabase.

### Alterado

- CI do banco em Postgres 17, a mesma versão do projeto no Supabase.
- Produção: estrutura aplicada no projeto GestorCell (São Paulo, `sa-east-1`),
  com controle de versões em `controle.migracao`.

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
