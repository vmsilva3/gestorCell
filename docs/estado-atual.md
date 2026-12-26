# Estado atual e próximo passo

Atualizado em 24/12/2026 (v0.6.0 e o que está em "Não lançado" no CHANGELOG). Leia isto primeiro ao abrir uma sessão nova: a
conversa onde o projeto começou não fica disponível para outras sessões.

**Nome:** o sistema se chama **Givtec** desde 16/12/2026 (decisão do dono,
`docs/decisoes/0004-nome-givtec.md`). Tudo o que a pessoa vê já diz Givtec.
Por dentro continuam `gestorcell`: pacotes `@gestorcell/*`, papéis
`gestorcell_app` e `gestorcell_web`, marcas de sessão `gestorcell.*`,
migrações aplicadas, chaves do navegador, sal da cifra da senha da OS,
endereço `gestorcell.vercel.app` e os projetos da Vercel e do Supabase. Não
troque sem autorização do dono (a ADR diz o que cada troca exige).

O teste `apps/web/lib/auth/regra-navegador.test.ts` guarda as regras de
proteção do navegador (rotas, ações do servidor, cabeçalhos e cookie do
login).

Link com cara de botão não leva sublinhado: a regra fica no começo do
`apps/web/app/globais.css` (`a:is([class*='botao'], .atalho, ...)`). Classe nova
de botão usada em link: ponha "botao" no nome ou acrescente na regra (o teste
`apps/web/lib/botoes-sem-sublinhado.test.ts` avisa). Os cabeçalhos ficam em `apps/web/next.config.ts`; ao usar algo novo do
navegador (microfone, localização, tela embutida), ajuste ali.

Rascunho da Entrada de aparelhos (melhoria 1 do backlog de usabilidade,
separado do cronograma; uma melhoria por sessão, com desenho aprovado antes):
`apps/web/lib/entrada/rascunho.ts`, no `localStorage`, por loja e usuário,
vence em 7 dias (o da Nova OS não tem prazo). Campo novo no formulário da
Entrada: acrescente em `RascunhoEntrada`; CPF, documento e WhatsApp nunca
entram. `salvarEntradaAcao` devolve `destino` em vez de redirecionar, para a
tela apagar o rascunho só depois de salvar. Rascunho novo em outra tela: ponha
o prefixo em `apagarRascunhos` (`lib/os/rascunho.ts`), chamado ao Sair. O aviso
de saída (`estoque/entrada/AvisoSairEntrada.tsx`) usa `lib/navegacao/saida.ts`,
o mesmo do Vender.

Entrada mais rápida (melhoria 8 do mesmo backlog; decisão do dono em
24/12/2026: o preço de venda digitado também se repete): as regras do
"Adicionar igual" e do IMEI lido pela câmera ficam em
`apps/web/lib/entrada/repetir.ts`. Campo novo no aparelho: diga ali se ele se
repete. A etiqueta é `repetido` na linha, também no rascunho; o servidor
ignora. O leitor é o mesmo `components/Escanear.tsx` do Vender e do inventário.
No E2E, `cameraMostra` (`e2e/apoio.ts`) simula a câmera com um código de barras.

Lista de Vendas (melhoria 2 do backlog de usabilidade): os filtros moram na
URL e são validados em `apps/web/lib/vendas/filtros.ts`; a lista, a contagem e
a soma saem de `lib/vendas/consulta.ts`, sempre com o mesmo filtro. A soma é
faturamento: sem `dados.faturamento` ela não sai do servidor. Filtro novo:
acrescente em `lerFiltrosVendas`, `enderecoVendas` e `filtrosNoEndereco`. A
venda aberta pela lista leva `?lista=` para o "‹ Vendas" voltar igual.

Custos da venda (decisão do dono em 24/12/2026; desenho aprovado no artefato
"Custos da venda"): `venda_custo` (migração 0068) só recebe gravação por
`adicionar_custo_venda` e `remover_custo_venda`, que somam ou tiram o valor de
`venda.custo`. Por isso relatórios, Início e comissão já descontam sem mudar;
não some `venda_custo` de novo em cima de `venda.custo`. A conta a pagar ligada
a venda concluída sai das despesas em `dadosDre` (só a parte ligada). O
formulário é `components/FormularioCusto.tsx` (Vender e ficha). Venda em espera
e orçamento guardam os custos; quem não vê o lucro não os recebe, e o servidor
usa os guardados ao finalizar (`custosDoCarrinho`). O lucro por item nos
relatórios continua só com o custo do item. Ficou de fora: cobrar frete do
cliente.

Aviso do caixa aberto no Financeiro (desenho aprovado pelo dono em 26/12/2026):
`foraDoSaldo` e `textoForaDoSaldo` no core (`caixa.ts`) repetem a conta de
`caixa_lancar_nas_contas` (banco), que põe Pix e dinheiro no saldo só ao fechar.
Mudou uma, mude a outra: o teste em `lib/caixa/dados.banco.ts` compara o valor
avisado com o que o fechamento lança.

Repasse da maquininha (decisão do dono em 26/12/2026: só o aviso): a venda no
cartão cria sozinha a conta a receber, sem a taxa e fora do "Quanto sobrou". A
conta a receber lançada à mão entra em "Outras receitas" (`dadosDre`), então o
depósito lançado de novo conta a venda duas vezes. `NovaConta.tsx` avisa em "A
receber"; o cálculo não mudou. Categoria fora da conta e alerta no resultado
ficaram de fora, para rever se alguma loja errar. Dinheiro de venda no cartão
anterior ao Givtec: "Ajustar saldo", quando cair.

Borda dos campos (melhoria 11 do mesmo backlog): campo de digitar ou de
escolher usa `--borda-campo` no `globais.css`; `--linha` e `--borda` são só para
cartões, tabelas e divisórias. O teste `lib/tema/contraste.test.ts` e o
`bordaDosCampos` dos testes de ponta a ponta acusam campo novo com borda fraca.

Listas curtas no celular (melhoria 3 do mesmo backlog): abaixo de 900 px, a
tabela com a classe `tabela-curta` (Estoque, contas do Financeiro, movimentos
do Caixa) vira 2 linhas por item; a posição de cada célula sai do
`data-rotulo`, no `globais.css`. Coluna nova nessas tabelas: diga ali onde ela
fica no celular, ou esconda e garanta que aparece na ficha. `so-celular` e
`so-computador` mostram um trecho só num dos formatos. As outras tabelas
continuam em cartões.

Limite do crediário na venda (melhoria 4 do mesmo backlog; decisão do dono em
24/12/2026: a mesma permissão do Financeiro, `financeiro.editar`): o quadro é
`vender/LimiteCrediario.tsx`, a conta é `usoDoLimite` no core (igual à da
`registrar_venda`) e a leitura é `limiteNaVenda`. Quem não pode definir recebe
do servidor só o disponível, nunca a dívida. Sem internet ou com erro na
consulta a venda não trava: o banco confere ao finalizar ou no envio.

Editar a troca na venda (melhoria 6 do mesmo backlog): o `Pdv.tsx` guarda em
`painelTroca` qual troca está aberta (`indice`, null = nova) e como ela estava
ao abrir. `trocaMudou` (`lib/vendas/pdv-regras.ts`) decide se fechar pergunta;
campo novo na avaliação: acrescente ali. Com o painel pela metade, o aviso de
sair do Vender não oferece "Guardar e sair", porque a avaliação não iria junto.

Modelo em três toques (melhoria 9 do mesmo backlog; decisões do dono em
24/12/2026: "Não sei" só na OS, e cadastrar modelo pela Troca só com
`estoque.entrada`): o campo é um só, `components/SeletorModelo.tsx`, com as
regras em `lib/modelos/escolha.ts`. As telas continuam guardando o **texto** do
modelo ("iPhone 13 128 GB Estelar"), por isso rascunho, venda em espera e
"Editar" da troca não mudaram; o id sai do texto. Tela nova que pede modelo:
use esse componente (`modo="estoque"` exige o catálogo, `modo="os"` aceita
texto livre). A importação de planilha segue com a lista própria.

Repassar a taxa no crédito (pedido e desenho aprovados pelo dono em 24/12/2026):
a caixinha é o `repassarTaxa` do pagamento no `Pdv.tsx`; começa desmarcada e
qualquer vendedor usa. O valor do pagamento e o preço na tela continuam **sem**
a taxa; `repassarTaxas`, no core, põe o acréscimo no preço de um item e no
pagamento. `montarVenda` refaz a conta no servidor, confere com o `cobrado` que
a tela mostrou (`TAXA_MUDOU`) e mede o limite de desconto sobre o preço sem a
taxa. Espera e orçamento não guardam a forma de pagamento, então nem a caixinha.
Ficou de fora: a mesma opção no débito (lá a Calculadora sobe o preço).
Sem internet, a venda com a caixinha entra pelo valor cobrado. Se a taxa mudar
antes do envio, ela fica em "Não entrou" (`TAXA_MUDOU`); para entrar pelo valor
que o cliente já pagou, hoje é preciso voltar a taxa antiga, abrir no Vender e
marcar o pagamento de novo (a venda guardada não traz a forma de pagamento).

Criar conta com logo, olho e link do site (desenho aprovado pelo dono em
26/12/2026; a tela não existe no protótipo): o olho é o `senhaComOlho` do
`Campo`. O formulário tem `action` e `onSubmit` de propósito: o `onSubmit`
guarda a senha e o aceite quando volta erro, e o `action` evita que o navegador
mande a senha no endereço antes de a página carregar toda. A caixinha maior
vale também em Concluir cadastro e Aceitar termos (`CaixaAceite`).

Finalizar à mão no celular (melhoria 13 do mesmo backlog; desenho aprovado pelo
dono em 24/12/2026, sem pergunta de confirmação): abaixo de 900 px, o único
Finalizar é o da `.barra-cobrar` do `Pdv.tsx`; o do fim do pagamento e o F12 são
do computador. O que a barra diz sai de `barraDaVenda`
(`lib/vendas/pdv-regras.ts`). Motivo novo que trave a venda: acrescente em
`pendencias` e diga em `irParaOQueFalta` qual campo resolve, senão o botão leva
só até o pagamento. Por ser fixa, a barra é filha direta do `.pdv`, que no
celular é flex (em grid ela não andaria). O erro some quando a venda muda.

Área de toque (melhoria 16 do mesmo backlog; desenho aprovado pelo dono em
24/12/2026: 36 px à vista e 44 px de toque, em todas as telas): `.pilula-troca`,
`.filtro-conta`, `.pilula-adicionar` e `.tirar-marcador` crescem por um
`::after`, no começo da parte de pílulas do `globais.css`. Botão novo desse
tipo: acrescente na regra, deixe 8 px entre as linhas e confira com
`areaDeToque` (`e2e/apoio.ts`), porque `boundingBox` não vê o `::after`.

Botão de fechar caixa (melhoria 14 do mesmo backlog; desenho aprovado pelo
dono em 24/12/2026, diferente do protótipo): "Fechar caixa" só fecha; o envio
do resumo ao dono é na tela seguinte, e a linha `proximo-passo` diz isso.

Orçamento da OS com nome nos valores (melhoria 12 do mesmo backlog): só a
tabela da ficha da OS (`tabela-itens-os`). Abaixo de 900 px, as colunas Qtd. e
Unitário somem e a conta aparece embaixo do nome do item. O link do cliente, o
comprovante e o passo Orçamento da Nova OS não mudaram.

Vermelho só para o que apaga (melhoria 10 do mesmo backlog): `.link-botao` é
verde; o que apaga, desativa ou cancela de vez leva também `link-perigo`. O
teste `lib/vermelho-so-apaga.test.ts` confere cada botão das telas.

Financeiro abre no que vence agora (melhoria 5 do mesmo backlog): os filtros
da lista moram na URL e são validados em `apps/web/lib/financeiro/filtros.ts`;
as datas de cada filtro saem de `vencimentosDoFiltro`, no core, que também
define os 30 dias dos cartões (`DIAS_A_VENCER`). `listarContas` e
`totalDasContas` usam o mesmo filtro, e o total soma só o que falta, para bater
com `resumoFinanceiro`. O cartão "A receber" é a soma das abas Contas a receber
e Crediário. Link para uma conta que pode vencer depois dos 30 dias leva
`filtro=todas`.

Filtros e ordem do Estoque (melhoria 7 do mesmo backlog): moram na URL e são
validados em `apps/web/lib/estoque/filtros.ts`; a lista e a contagem saem de
`lib/estoque/consulta.ts` com as mesmas condições. O "Ver 8 aparelhos" vem de
`/api/estoque/contagem`, que só conta. Filtro novo: acrescente em `lerFiltros`,
`enderecoEstoque`, `SEM_FILTROS`, `etiquetasDosFiltros` e `condicoesDoFiltro`.
Decisão do dono em 24/12/2026: lacrado sem bateria informada passa no filtro de
bateria; seminovo e usado sem a informação ficam de fora e a tela avisa quantos.

Mudar preço de vários aparelhos (melhoria 18 do mesmo backlog; decisão do dono
em 24/12/2026: a mesma permissão da ficha, `estoque.editar`, e abaixo do custo
avisa, mas salva): a tela é `estoque/precos`, com os filtros do Estoque na URL. A
conta é `calcularPrecoNovo`, no core; a prévia e a leitura do pedido ficam em
`apps/web/lib/estoque/precos.ts` e a gravação em `lib/estoque/mudar-precos.ts`,
que salva todos ou nenhum e recusa se o preço visto não for mais o atual. Sem
`dados.custo_lucro`, o custo não sai do servidor e o aviso não aparece.

Etapa da OS num toque (melhoria 17 do mesmo backlog; desenho aprovado em
24/12/2026): as regras ficam no core (`packages/core/src/os.ts`).
`etapaSeguinteOs` diz o botão do cartão, `outrasEtapasOs` o que vai em "Outra
etapa" e `perguntaAntesDeMudarOs` o que pede confirmação; o teste garante que
toda mudança da tela pergunta antes ou tem Desfazer. A tela é
`assistencia/EtapasOs.tsx` (cartão e painel); a ficha segue com a lista e a nota
(`MoverOs.tsx`). `TRANSICOES_OS` não mudou, mas `mudarStatusOsAcao` recusa
"Aguardando aprovação": só `enviar_orcamento` leva a OS para lá.

"Indicado por" com lista (pedido do dono em 24/12/2026, fora dos 18 do
backlog): `clientes/CampoIndicadoPor.tsx`. O formulário manda `indicadoPorId`
(escolhido na lista) ou `indicadoPor` (texto digitado, aceito como antes), e só
quando muda; sem nenhum dos dois, `salvarCliente` deixa a indicação como está.

Busca de clientes mostra o que aceita (melhoria 15 do backlog): só o texto do
campo em `clientes/page.tsx` e a letra da dica (14px até 899px), para caber em
360px; `listarClientes` não mudou. Limite conhecido: WhatsApp colado com o +55
não é achado, porque o número é guardado sem o 55.

Senha vazada: o Supabase fica no plano Free (decisão do dono em
18/12/2026), sem a proteção de senhas vazadas. O nosso servidor confere no
"Criar conta" e no "Definir senha" (`apps/web/lib/auth/senha-vazada.ts`,
parte pura em `packages/core/src/senha-vazada.ts`). Tela nova que define
senha chama `senhaJaVazou`. O aviso "Leaked password protection" no
verificador de segurança do Supabase continua e é esperado. No CI,
`SENHA_VAZADA_CONFERENCIA=simulada` (não chama o serviço).

**Identidade visual** (decisão do dono em 18/12/2026,
`docs/decisoes/0006-identidade-visual.md`): parte 1, o sistema, no ar (PR
#185). Parte 2, a página de venda sempre escura com os prints refeitos, no ar
(PR #187). Parte 3, os e-mails de `supabase/templates/`: no código desde
23/12/2026 (PR #188), com o logo já abrindo no site; o dono colou os 3
modelos no painel do Supabase em 23/12/2026 e confirmou o e-mail de nova
senha recebido com o logo. As 3 partes estão concluídas. Cor nova: variável no `globais.css`, com o par
escuro e o par no `contraste.test.ts`.

## Como chegamos aqui

1. Estudo de mercado e de viabilidade de um sistema para lojas de celular.
2. Mapeamento funcional de dois sistemas concorrentes, documentos privados do
   dono do produto: não copie nomes, textos nem dados de demonstração deles.
3. Especificação do produto e protótipo de 25 telas (links no `CLAUDE.md`).
   O protótipo é a referência visual e de fluxo das telas.
4. Etapa 1a entregue: núcleo de regras (`packages/core`) e banco
   (`packages/db`), com CI.
5. Infraestrutura no Supabase decidida e aplicada (decisão 0003).
6. Etapa 1b entregue (`v0.2.0`, PRs #6 a #24): aplicação web no ar em
   https://gestorcell.vercel.app.
7. Etapa 1c entregue (`v0.3.0`, PRs #25 a #34): estoque completo.
8. Etapa 2 entregue (`v0.4.0`, PRs #36 a #42): vender.
9. Revisão de layout de todas as telas (PR #46) e etapa 3 entregue
   (`v0.5.0`, PRs #44, #45 e #47 a #50): assistência técnica.
10. Etapa 4 entregue (`v0.6.0`, PRs #52 a #55, #57 e #59): financeiro,
    crediário, clientes e relatórios; nova tela de entrada (PRs #56 e #58,
    fundo "Relevo" escolhido pelo dono do produto entre protótipos).

## O que está pronto

| Parte | Situação |
|---|---|
| `packages/core` | Dinheiro, percentual, IMEI, CPF, CNPJ (numérico e alfanumérico), WhatsApp, taxas e calculadora de cobrança (`simularCobranca`), preço e margem, status do aparelho, cálculo de entrada, permissões, garantia e termo padrão, listas padrão, produtos, caixa (esperado, conferência, sangria), venda (`calcularVenda`: desconto rateado, troco, taxas, lucro), troca (checklist, termo), OS (checklist de entrada, desenho, transições do quadro, termo de entrada), orçamento (itens, total, situação), entrega (laudo, garantia e termo do reparo) e Pix (copia e cola com CRC16, chave, sinal). |
| `packages/db` | Migrações 0001 a 0068. Testes do banco numerados de 1 a 73 (RLS, isolamento de toda tabela por loja, regras, API pública fechada, `search_path`, sessão, CNPJ, produtos, inventário, importação, fotos, exemplos, maquininhas, caixa, venda, recibo pelo link, troca, cancelamento, OS, quadro, orçamento, entrega, sinal, fotos da OS, contas a pagar/receber, contas do dinheiro, crediário, clientes, comissão, crediário importado, IMEI pendente, catálogo e modelo da loja, devolução parcial, recebimento do crediário no caixa, orçamento de venda, passos dispensados, cancelar OS, devolver valor da entrega da OS, indicação e pós-venda feito, marcadores do aparelho, lista de etiquetas de aparelho, produto de qualquer tipo, compra de cliente, modelos de etiqueta, WhatsApp do dono, checklist de entrada e margens-alvo, apagar exemplos com cliente em uso, apagar exemplos usados na assistência, aceite dos termos, liberação de loja nova, estornar baixa, venda guardada sem internet, teto do registro de erros, fornecedores de aparelhos e de contas, editar conta, ajustar saldo, assinatura e avisos da Stripe, logo pelo link do cliente, cortesia, prazo dos links do cliente, sinal de vida diário, custos da venda). |
| `apps/web` | Next.js 16 na Vercel (`gru1`). `lib/db`: única porta para o banco (`comEmpresa`; `lerReciboPublico` para o link do cliente). `lib/auth`: login (Supabase Auth; o Entrar repassa o endereço de quem tenta, o que depende de "IP Address Forwarding" ligado no painel), `exigirSessao`, `exigirPermissao` (ações) e `exigirPermissaoTela` (páginas). Telas: Entrar, Criar conta (com o aceite dos termos), Concluir cadastro, Aceitar termos (próximo acesso, só quem cuida da conta), Termos de uso e Política de privacidade (`/termos` e `/privacidade`, públicas, rascunho), Esqueci minha senha, Início ("Bem-vindo" e "Começar a usar" enquanto falta passo, com "Fazer agora" em cada passo pendente e "O que já vem pronto" com apagar exemplos e suporte; depois, saudação, atalhos, "Precisa de você hoje", vendas de hoje e mês até agora), Vender (PDV com troca e espera), Vendas e detalhe da venda (recibo, cancelamento), Orçamentos de venda (salvos no PDV; enviar no WhatsApp, virar venda) e o link do cliente `/o/<token>` ("Quero comprar"), Recibo (A4 e 80 mm) e o link público `/r/<token>`, Caixa e contas como no protótipo (abrir; cartões do topo; fechamento na mesma tela contando só o dinheiro, com Pix e cartões já conferidos; sangria, suprimento; resumo do fechamento no WhatsApp do dono; onde está o dinheiro, com o a receber das maquininhas), Calculadora de cobrança (página e painel no Vender com "Usar na venda"), Estoque (aparelhos, acessórios e peças, inventário com câmera no celular e planilha), Entrada de aparelhos (com planilha; compra de fornecedor, compra de cliente usado com checklist, pagamento pelo caixa e termo de compra `/termo-compra/<id>` com "Desfazer compra", e estoque que já tenho), Ficha do aparelho (com fotos e "Estornar baixa"), Ficha do produto, Importar acessórios, Etiquetas (modelos da loja com prévia, QR Code que abre a ficha, logo (que também sai no topo do recibo, do comprovante da OS, do termo de compra e do orçamento, e se envia também em Configurações › Loja), preço parcelado pela maquininha padrão, 5 tamanhos e impressão em lote), Configurações em abas como no protótipo (Usuários e permissões, Maquininhas e taxas, Termos de garantia, Checklist de entrada, Margens-alvo, Listas e numeração e Loja: dados, numeração, garantia e desconto, recibo e termo, Pix e sinal, pós-venda, maquininhas, listas, dados de exemplo, perfis) e Equipe. Assistência: quadro e lista, Nova OS, ficha (orçamento, sinal, entrega, fotos com QR Code, andamento, histórico), Serviços e preços, fotos pelo celular, comprovante (A4 e 80 mm) e o link do cliente `/acompanhar/<token>` (aprova o orçamento e vê o Pix do sinal). Estados e mensagens da tela 23 em todas as telas: busca sem resultado e lista vazia com o que fazer (`SemResultado`), esqueleto de tabela ao carregar (`CarregandoLista`), erro e página não encontrada dentro da loja com o menu, confirmação só para o que não volta (`Confirmar`, janela com a ação no botão) e aviso com Desfazer por 8 segundos (`mostrarAviso`, em preço e situação da OS); venda sem internet no Vender (guarda no aparelho, comprovante provisório e envio quando a conexão volta). PWA instalável. |
| CI | GitHub Actions: tipos, mais de 200 testes de unidade (inclui `regra-permissao.test.ts`: tela, ação ou rota nova sem conferência de login e permissão reprova), build, testes do banco e de integração (`*.banco.ts`) em Postgres 17, e ponta a ponta (Playwright) contra um Supabase local (banco, login, e-mail e Storage) em celular, tablet e computador, com checagem de rolagem lateral. Os testes de unidade também travam os limites de tamanho de listas e envios. |
| Backup | `backup.yml` diário às 03:17 (Brasília), criptografado, com contagem de linhas, guardado só na Backblaze B2 (bucket `givtec-copias`, bloqueado contra apagar até vencer: diária 30 dias, semanal 90, mensal 365). Teste de restauração automático todo mês a partir da B2 (`restaurar-backup.yml`) e aviso (issue) se falhar. Ver `docs/backup.md`. |
| Produção | App: https://gestorcell.vercel.app (Vercel, projeto `gestorcell`, `docs/deploy.md`). Banco, login e arquivos: Supabase, projeto **GestorCell** (o identificador fica só no painel do Supabase), São Paulo (`sa-east-1`), Postgres 17, plano Free. |

### Banco de produção

- Custos da venda (PR #207): migração 0068 aplicada na produção em
  24/12/2026, antes do merge, com autorização do dono.
- Sinal de vida diário: migração 0067 aplicada na produção em 18/12/2026,
  antes do merge do PR #178, com autorização do dono. Ligou o pg_cron e
  agendou o job `givtec_sinal_de_vida` (todo dia às 09:23 UTC, 06:23 em
  Brasília), que grava a hora em `controle.sinal_de_vida`. Conferir de vez
  em quando: `SELECT * FROM controle.sinal_de_vida` (hora do último sinal) e
  `cron.job_run_details`. Protege o plano Free contra a pausa por uma semana
  sem uso, sem depender do GitHub.
- Logo nos documentos: migração 0064 (`logo_do_link`) aplicada na produção
  em 17/12/2026 e PR #168 juntado.
- Prazo dos links do cliente: migração 0066 aplicada na produção em
  18/12/2026, antes do merge do PR #175, com autorização do dono. Nenhum link
  já enviado estava fora do prazo.
- Cortesia (`feat/cortesia-lojas-novas`): precisa da migração 0065
  (`lojas_da_plataforma`, `definir_cortesia` e uma política de leitura que
  só vale dentro das funções da plataforma; só acrescenta). Aplicar na
  produção depois do CI verde e antes do merge, só com autorização do dono.
- ⓘ nos cartões "A receber" e "A pagar" do Financeiro, pedido pelo dono (não
  está no protótipo). Sem migração. A explicação é um balão suspenso escuro
  (`financeiro/ExplicacaoCartao.tsx`), visual aprovado pelo dono em 16/12/2026;
  antes abria dentro do cartão e esticava a fileira.
- Ajustar saldo (PR #151): seção em Contas e saldos. A migração 0061 foi
  aplicada em 12/12/2026 antes do merge, com autorização do dono.
- Editar conta (PR #150): botão "Editar" no Financeiro, fora do protótipo com
  autorização do dono. A migração 0060 foi aplicada em 11/12/2026 antes do
  merge, também com autorização.
- Migrações 0001 a 0062 aplicadas e registradas em `controle.migracao` (a 0056, do estorno de baixa, entrou com o PR #128 em 09/12/2026; a 0057, da venda sem internet, aplicada em 09/12/2026 antes do merge do PR #131; a 0058 e a 0059, dos fornecedores de contas, também registradas, a 0059 aplicada em 11/12/2026 antes do merge do PR #149; a 0060 idem, antes do merge do PR #150; a 0061 idem, antes do merge do PR #151; a 0062, da assinatura, em 16/12/2026 antes do merge do PR #158). Esse
  schema foi criado pelo pacote de instalação inicial e não existe nos bancos
  de teste.
- Migração nova: aplicar pelo conector do Supabase (`apply_migration`)
  **depois do CI verde e antes do merge** (o merge publica o código na hora),
  e conferir em seguida com `get_advisors` (segurança e desempenho). Toda
  migração só acrescenta: o código que está no ar continua funcionando.
- Data API do Supabase desativada no projeto; `anon` e `authenticated` sem
  nenhum acesso (conferido a cada migração).
- Storage: bucket privado `fotos` (5 MB, JPG, PNG e WebP), sem política para
  `anon` ou `authenticated`; só o servidor, com a chave secreta, lê e grava.
  Plano Free com 1 GB no total: o navegador reduz antes de enviar
  (`lib/fotos/reduzir.ts`, regras `REDUCAO_FOTO` e `REDUCAO_LOGO` em
  `lib/fotos/regras.ts`). Foto: 1.280 px em WebP 0,75 (JPEG 0,70 no Safari),
  ~100 a 150 KB. Logo: 800 px em WebP 0,9 ou PNG, com transparência. As fotos
  enviadas antes disso (uma, de 388 KB) continuam como estão.
- Venda: só as funções `registrar_venda` (confere totais e usa o custo do
  banco) e `cancelar_venda` (`SECURITY DEFINER`) gravam e mudam a venda; a
  aplicação não tem UPDATE no status nem DELETE.
- Assistência: "cancelada" só pela `cancelar_os` (`SECURITY DEFINER`, marca
  `gestorcell.cancelando_os`, motivo no histórico e na auditoria; recusa OS
  entregue ou com sinal guardado). OS cancelada não muda mais (gatilho
  `os_cancelada_congelada`). A permissão `os.cancelar` é só do perfil Dono
  por padrão (0042 ligou nos perfis Dono existentes).
- Assistência: a venda da entrega da OS não se cancela, mas aceita devolução
  de valor pela `devolver_itens` (0043): reembolso no caixa aberto, nada volta
  ao estoque (custo da devolução zero) e nota no histórico da OS.
- Assistência: "entregue" só pela `entregar_os` (`SECURITY DEFINER`, liga a
  marca `gestorcell.entregando_os`; o gatilho exige `current_user <>
  session_user`). A entrega gera a venda pela `registrar_venda`, que aceita
  linha de serviço e pagamento "sinal" só dentro dela (marca
  `gestorcell.faturando_os`). Sinal: `registrar_sinal_os` e
  `devolver_sinal_os` (na aplicação, as duas pedem `venda.criar` e
  `os.criar`: sinal é dinheiro no caixa). Link do cliente: `os_publica(token)` e
  `decidir_orcamento_publico`.
- Orçamento de venda: link `orcamento_publico(token)` e
  `aceitar_orcamento_publico`. São as duas gravações sem login do sistema
  (com a da OS). O `resumo` mostrado ao cliente é montado no servidor
  (`lib/orcamentos/regras.ts`); não reserva estoque. Ao finalizar, a mesma
  transação liga a venda; orçamento já fechado desfaz a venda. Venda
  cancelada: a lista e o link mostram o orçamento como cancelado.
- Recibo pelo link: `recibo_publico(token)` roda como a aplicação; a política
  `venda_por_recibo` libera só a venda do token ligado naquela chamada.
- Verificador de segurança: só o aviso de proteção contra senhas vazadas
  (configuração do Supabase Auth). Avisos de "índice não usado" são
  esperados enquanto o banco estiver quase vazio.
- Usuário de conexão da aplicação: `gestorcell_web` (LOGIN, membro de
  `gestorcell_app`, sem superusuário nem bypass de RLS). A senha está com o
  dono do produto, nunca no repositório.
- Tabelas e funções pertencem a `postgres`. Funções `SECURITY DEFINER`
  **não** são protegidas pela RLS (o `postgres` do Supabase a ignora): toda
  função assim precisa filtrar a empresa explicitamente. O banco de teste
  imita isso (dono com `BYPASSRLS`).
- Erros do navegador ficam em `erro_cliente` (só o suporte lê, pelo painel ou
  `execute_sql`). A linha 1 é um teste do deploy.
- Segredos do GitHub Actions: `SUPABASE_DB_URL` (session pooler, usuário
  `postgres`), `BACKUP_PASSPHRASE`, `B2_KEY_ID`, `B2_APPLICATION_KEY` e
  `B2_BUCKET`.

## Pendências fora do código

- Novo nome Givtec (ADR 0004): os 3 modelos de `supabase/templates/` foram
  colados no painel do Supabase em 17/12/2026, segundo o dono; conferir se
  os assuntos dizem "Givtec". Domínio `givtec.com.br`: responde desde
  17/12/2026 (`/api/saude` conferido); `APP_URL` e Site URL em
  givtec.com.br confirmados pelo dono em 18/12/2026 (passo a passo e riscos
  em `docs/deploy.md`, seção "Domínio"; os Redirect URLs entram junto).
  O endereço antigo fica no ar. Em 16/12/2026 o projeto da Vercel já se
  chamava `givtec` (https://givtec.vercel.app) e `gestorcell.vercel.app`
  redirecionava para ele. Os prints da página de venda já dizem Givtec (só o nome foi
  trocado na imagem; os dados são os mesmos da conta de teste).

- Backup: a `BACKUP_PASSPHRASE` está anotada fora do GitHub (confirmado pelo
  dono em 18/12/2026); faltam as fotos do Storage na cópia (`docs/backup.md`).
- Testes que dependem do dono do produto: leitor de código de barras (PDV e
  inventário), impressora de etiquetas (A4 6180 e térmicas 50 × 25, 50 × 30, 60 × 40 e 100 × 50 mm, com o "Imprimir teste"; o QR Code lido pelo celular),
  impressora de recibo de 80 mm, planilha real de fornecedor e de estoque de
  sistema antigo, taxas reais da maquininha, e o link do recibo aberto no
  WhatsApp de um cliente.
- Testar o Pix copia e cola do sinal num app de banco real (valor pequeno,
  para a própria chave da loja) e a página de fotos da OS no celular pelo QR.
- A pessoa que viu "Algo deu errado" no Edge ia tentar de novo: conferir o
  `erro_cliente` se ela relatar outra vez.

## Ambiente local

- Node 22 e pnpm (via corepack). `pnpm install`, depois `pnpm dev`.
- `apps/web/.env.local` (fora do git), modelo em `apps/web/.env.example`:
  `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (valores
  públicos, no painel do Supabase), `SUPABASE_SECRET_KEY` (convites, fotos e a chave que cifra a senha do
  aparelho na OS: **trocar essa chave torna ilegíveis as senhas já
  guardadas**) e
  `DATABASE_URL` do pooler em modo transação com o usuário `gestorcell_web`
  (senha com o dono do produto).
- `APP_URL` só é obrigatório em produção (link de confirmação do e-mail e do
  recibo).
- Os testes de integração do `lib/**` rodam pelo `pnpm test:db` (precisa de Postgres 17).

## Dados de teste na produção

Loja Teste, com a conta de teste do Dono e um Vendedor Teste (os e-mails ficam
só no painel do Supabase). Entradas EN 000001
(2 aparelhos de exemplo, um deles baixado) e EN 000002 (Fornecedor Teste).
Podem ser apagados quando o dono do produto pedir. Lojas criadas a partir da
v0.3.0 nascem com dados de exemplo (apagáveis no Início ou em Configurações).

## Cobrança do plano (em andamento, 5-3)

Decisões do dono em 16/12/2026 (ADR 0005): **Stripe**, **sem beta grátis**
(as lojas pagam desde o começo), um plano de **R$ 59,90/mês de fundador**, **7
dias de teste sem cartão** (o cartão vem para continuar; sem ele, no 8º dia
só ver e exportar), aviso desde a falha de pagamento e **só ver e
exportar após 15 dias**, nada apagado por atraso, loja nova liberada sozinha
ao criar a conta. Isso muda as regras do beta que ainda estão nos termos
e na página de venda (parte C7). Partes C1 a C7 em `docs/roadmap.md`.
Feito: **C1** (regras em `packages/core/src/assinatura.ts`: `acessoDaLoja`,
`acaoLiberada`, `conferirAcao`, `situacaoPelaStripe`) e **C2** (migração
0062: `assinatura`, uma linha por loja; loja nova nasce `em_teste` sem
cartão, com `teste_ate` no 7º dia (gatilho `empresa_assinatura_nova`); as
lojas que já existiam em `cortesia`; o core trata o teste sem cartão: no 8º
dia sem assinar, só ver e exportar; `evento_cobranca`, somente inclusão, id do
aviso único; a aplicação só lê e grava por `ligar_cliente_stripe`, na loja
da sessão, e `registrar_evento_stripe`, sem login, que acha a loja pelo
cliente da Stripe, ignora aviso repetido e não deixa aviso mais velho voltar
a situação) e **C3** (ligação com a Stripe em `lib/cobranca`: ações
`assinarAcao` e `gerenciarPagamentoAcao`, rota `/api/stripe/aviso`; o aviso
só diz qual assinatura mudou, a situação é lida de novo na Stripe e a hora da
leitura vai para o banco). Conta Stripe do dono no CPF: modo de teste
"Área restrita de Givion" e produção "Givion" (Claude só consulta a
produção). Feito no painel pela ligação da Stripe (16/12/2026), no teste e na
produção: produto Givtec e preço R$ 59,90/mês (lookup_key
`givtec_fundador_mensal`); portal (trocar cartão, faturas, dados, cancelar
no fim do período, sem pausar nem trocar de plano); webhook
`https://givtec.com.br/api/stripe/aviso` com os 6 avisos de
`AVISOS_TRATADOS`. A página de pagamento mostra "Givtec"
(`branding_settings`). Em 16/12/2026 o dono ativou a conta de produção
(cobranças e repasses ligados) e pôs as chaves **de teste** na Vercel
(Production e Preview): a C3 está no ar e um aviso de teste da Stripe foi
aceito. As chaves reais (`sk_live_` e o `whsec_` do webhook "(produção)")
só entram no lançamento, depois da C7.
**C4** (tela Assinatura): aba "Assinatura" em Configurações, só com
`config.assinatura` (o Dono); prévia aprovada pelo dono em 16/12/2026
(https://claude.ai/artifact/QpfBCDN4mPaiwYVaisNNTW). O que aparece em cada
situação mora em `lib/cobranca/tela.ts` (com teste); a Stripe devolve para
`/configuracoes?aba=assinatura&assinatura=ok|cancelada`.
**C5** (aviso e só leitura): `exigirPermissao` confere também o acesso da
loja (`lib/cobranca/acesso.ts`, uma leitura por requisição); só ver e
exportar recusa tudo menos `dados.exportar` e `config.assinatura`. O que só
consulta usa `exigirPermissaoConsulta` (lista CONSULTAS em
`regra-permissao.test.ts`). A casca mostra a faixa (teste acabando em 2 dias,
pagamento atrasado, só ver e exportar); a ação recusada cai na tela de erro,
que explica a assinatura. O e2e muda a assinatura direto no banco local
(`mudarAssinatura` em `e2e/apoio.ts`).
**C6** (migração 0063): loja nova entra liberada sozinha (padrão de
`empresa.situacao` passa a `liberada`; as que já existem não mudam) e o
teste de 7 dias sem cartão começa aí. `/aprovar-lojas` virou "Lojas novas":
mostra as criadas nos últimos 30 dias (para recusar, que bloqueia a
entrada), as esperando do tempo da aprovação e as recusadas (podem voltar).
O cadastro diz "São 7 dias grátis, sem cartão".
**Cortesia** (migração 0065, 17/12/2026): "Lojas novas" mostra todas as
lojas, em grupos, com a assinatura de cada uma, e dá ou tira a cortesia.
Tirar dá 7 dias de teste a partir do dia; loja com assinatura na Stripe não
ganha (cancelar lá antes). Regras da tela em `lib/plataforma/regras.ts`.
**C7**: termos com o plano pago (item 4: teste de 7 dias sem cartão,
R$ 59,90/mês, Stripe, atraso de 15 dias, cancelar sem multa, aviso de 30 dias
para mudar o preço), privacidade com a Stripe, `VERSAO_TERMOS` = `2026-12-17`
(quem cuida da conta aceita de novo no próximo acesso), tela "Cadastro não
aprovado" sem "beta" e com "Falar com o suporte", `docs/beta.md` atualizado.
Cobrança do plano (C1 a C7) completa; chaves reais no ar desde 17/12/2026. O que ainda falta do dono está em
"Próximo passo: lançar".
**Termos finais** (17/12/2026, sem migração): o dono decidiu não contratar
advogado e respondeu cada "A definir". Termos e privacidade sem a faixa de
rascunho: fornecedora GIVION Technology & Innovation (giviontech.com.br, sem CNPJ;
privacidade cita os fornecedores só por tipo, sem nomes), sem devolução de valores pagos,
sem nota fiscal enquanto não houver CNPJ (recibo da Stripe), responsabilidade
limitada ao pago nos últimos 12 meses, contato e encarregado pelo e-mail
suporte.givion@gmail.com, Resend para os e-mails. O componente `ADefinir`
saiu. `VERSAO_TERMOS` = `2026-12-18` (data do merge; se o merge sair em
outro dia, use a data dele): quem cuida da conta aceita de novo. Chaves reais da Stripe e pagamento real feitos em 17/12/2026 (ver "Próximo passo: lançar").

## Próximo passo: lançar (cobrar a primeira loja)

Cronograma de 23/12/2026, com datas, o que falta do dono e da programação e o
próximo passo no topo: https://claude.ai/artifact/PbGcbBdkKecPdFeKCg8oLG.
Meta proposta: primeira loja entra em 29/12/2026 e paga a primeira
mensalidade 7 dias depois (por volta de 05/01/2027).

**Nada trava a primeira loja.** Em 18/12/2026 o dono decidiu que o teste no
Android fica para depois e não trava. A cobrança (C1 a C7) está no ar com a
chave real da Stripe: qualquer loja que assinar paga.

Conferido em 23/12/2026: PRs #183 a #188 e #190 juntados; `/api/saude` responde e o `www` redireciona (308) para
`givtec.com.br`; na produção (só leitura), a última migração é a 0067, o sinal
de vida rodou nos 5 dias (19 a 23/12), as 4 lojas estão em `cortesia` e o
banco tem 18 MB; a cópia do dia chegou à Backblaze.

**Recomendado antes da primeira loja, nesta ordem:**

1. Feito: campo "Contado" do fechamento com o visual dos outros campos
   (`.campo-tabela` em `globais.css`).
2. Feito: aviso de caixa aberto há mais de 24 horas no Caixa, no Vender e no
   menu do computador (`caixaEsquecido` no core). Só avisa, não trava.
3. Feito: sair do Vender com a venda pela metade pergunta antes e deixa
   guardar (`vender/AvisoSair.tsx`).

**Do dono:**

- Não travam: teste num Android (instalar pelo Chrome, venda, foto na ficha,
  IMEI pela câmera); ver na Stripe se algum aviso falhou em 18/12/2026,
  quando o `www` ficou invertido por um tempo, e reenviar; testar no Criar
  conta uma senha conhecida, que deve ser recusada; Google Search Console;
  impressoras, leitor, taxas reais e planilha real ("Pendências fora do
  código").
- Decisões em aberto: se a entrada de produtos e acessórios cria conta a
  pagar (hoje não cria e não avisa); alarme externo grátis das cópias
  (sugestão: Healthchecks.io).

**Programação que pode vir depois da primeira loja** (dos testes de
18/12/2026, conferida de novo no código em 23/12/2026):

- Vender: as sugestões de produto não respondem a seta e Enter (`Pdv.tsx`
  sem `listbox`/`aria-activedescendant`; a `BuscaGeral.tsx` já tem).
- Telas de acesso: Esqueci minha senha, Criar senha (`definir-senha`), Concluir
  cadastro e Aceitar termos sem o logo (`LogoGivtec`); Criar senha sem o olho;
  Entrar sem link para o site. Criar conta já está pronta.
- Simulador da página de venda (`public/site/index.html`): "Cliente paga"
  (`#o-paga`) fixo em R$ 2.449,00; sem o ajuste fino de `cobrarParaReceber`
  (1 centavo a mais com a taxa repassada); parcela arredondada para cima.
- Prints da página de venda refeitos (PR #187), mas ainda sem ampliar ao
  tocar no celular.
- Pequenos: "Cadastrar cliente novo" em cor de alerta (`.link-botao`);
  `formatarReais` (core) com hífen no negativo, enquanto o resto usa "−";
  IMEI inválido no Vender mostra "Nada à venda"; "Esqueci minha senha" sem
  título próprio na aba; lista de parcelas com `Math.floor` (`Pdv.tsx`, só no
  texto); menu de baixo do celular com letra pequena; busca do menu em 2
  linhas (`components/AbrirBusca.tsx`); coluna Crediário em Clientes mistura
  "R$ … em atraso" e "0 de 1 pagas".
- Fotos do Storage na cópia (`docs/backup.md`; precisa de uma chave criada
  pelo dono), endereço inexistente leva para o Entrar, aviso por e-mail de
  loja nova, nota fiscal (depende do CNPJ), valor sugerido na troca.

Resolvidos desde 18/12/2026: `robots.txt`, `sitemap.xml` e prévia do link no
WhatsApp (PR #184); pagamento ao fornecedor na entrada (PR #190: nada vem
marcado e o "Pago agora" sai do saldo da conta escolhida; compras antigas que
nasceram pagas não mudam, e não há botão para reabri-las); e-mails com a nova
identidade (PR #188 e modelos colados e testados pelo dono em 23/12/2026).

**Decisões do dono que continuam valendo:**

- **Hospedagem**: Vercel Hobby por enquanto. Os termos do Hobby não permitem
  uso comercial; Vercel Pro (US$ 20/mês, nada muda no sistema) quando a
  receita cobrir ou se a Vercel avisar.
- **Supabase no Free** até as lojas pagarem. Trocar para o Pro quando o banco
  passar de ~350 MB ou as fotos de ~700 MB. No lugar do Pro: sinal de vida
  diário por `pg_cron` (PR #178) e senha vazada conferida pelo servidor (PR
  #179). O aviso de senhas vazadas no verificador do Supabase é esperado.
- **Cópias só na Backblaze B2** (PR #183), criptografadas e bloqueadas até
  vencer; o teste mensal restaura a partir dela. Em 23/12/2026 o dono decidiu
  manter o repositório público por enquanto e não retomar um repositório
  separado para as cópias. Deixar privado de graça fica como pendência, para
  ele avaliar mais para frente (`docs/roadmap.md`, "Repositório privado").
- **Endereço oficial**: `givtec.com.br`; o `www` redireciona para ele, nunca
  o contrário, porque a Stripe conta redirecionamento como falha (o aviso vai
  para `https://givtec.com.br/api/stripe/aviso`). `givtec.vercel.app`
  continua abrindo, por causa dos links antigos.

Pagamento real de ponta a ponta feito em 17/12/2026 na Loja Teste (cobrança,
estorno e cancelamento, com os avisos aplicados). Para testar de novo, tire a
cortesia de uma loja em "Lojas novas" (ganha 7 dias de teste), assine,
estorne e cancele no painel da Stripe.

Dos testes de 18/12/2026 não é defeito: clientes do crediário importado com
"Compras 0" (as compras foram no sistema anterior); a caixinha "Repassar a
taxa" (o rótulo inteiro é clicável); o botão "Cliente" do Vender no celular
(atalho de propósito); o efeito de impressão do cupom (animação).

## Telas e código do beta (feito)

Plano combinado com o dono do produto (dez/2026): terminar 100% das telas e
funções do protótipo (A1 a A13 em `docs/roadmap.md`, começando por
**A1 · Clientes**, **A2 · Estoque e ficha do aparelho**, **A3 · Inventário** e
**A4 · Entrada de aparelhos** (só o visual), **A4c · Vender qualquer
produto** (tipo "Outro produto" e categorias da loja, migração 0047) e
**A4b · Compra de cliente (usado)** (termo, checklist da troca, pagamento
pelo caixa e desfazer com limite, migração 0048) e **A5 · Etiquetas com QR
Code** (modelos da loja, prévia, QR, logo, migração 0049) e **A6 ·
Assistência: quadro e Nova OS em 3 passos** (sem migração) e **A7 · Caixa**
(fechamento na mesma tela, resumo no WhatsApp do dono, migração 0050) e
**A8 · Configurações** (checklist de entrada e margens-alvo, migração
0051) e **A9 · Calculadora de cobrança** (painel no Vender com "Usar na
venda", sem migração) e **A10 · Troca com termo e Vender no celular**
(preço sugerido no aparelho da troca, câmera no Vender do celular, sem
migração) e **A11 · Primeiro acesso com dados de exemplo** (boas-vindas,
6 passos, clientes de exemplo, migração 0052) e **A12 · Estados e
mensagens** (tela 23, sem migração) e **A13 · Revisão final** (telas lado a
lado com o protótipo, ajustes visuais e o teste do dia da loja, sem
migração; lista em `docs/revisao-a13.md`), feitas. As telas do protótipo
estão terminadas; o que muda o fluxo ficou anotado no roadmap
("Pendências do protótipo"). O código do beta já tem B1 a B7
feitos (abaixo). **Próximo, do dono:** colar os 3 modelos de e-mail de
`supabase/templates/` no painel do Supabase (Authentication > Emails),
contratar o SMTP próprio e então abrir o beta. B5: o link dos e-mails abre
`/auth/aceitar` e só o botão "Aceitar" gasta o token.
Checklist do lançamento, com o que é do dono e o que custa: `docs/beta.md`.

Revisão final (A13): o teste `e2e/dia-da-loja.spec.ts` faz o dia inteiro
numa loja nova (caixa, entrada, venda com troca, OS, crediário, fechamento)
nas três larguras. Campo de arquivo novo usa `components/CampoArquivo.tsx`
(botão e nome em português; o campo do navegador fica oculto). A Entrada de
aparelhos fica em duas colunas a partir de 1.400 px (CSS no fim de
`globais.css`). CI: artefatos guardados 3 dias (fotos `telas`) e 1 dia
(relatório de erro). Se a cota do GitHub lotar, o passo "Fotos das telas"
avisa "Artifact storage quota has been hit" mas não reprova o CI (#120); as
fotos voltam quando a cota for recalculada no ciclo de cobrança.

**B1 · Termos e privacidade** (migração 0054): páginas públicas `/termos` e
`/privacidade` (`components/DocumentoLegal.tsx`), rascunho com faixa "em
revisão jurídica" e os trechos que dependem do dono marcados "A definir"
(`<ADefinir>`: empresa que assina, regras do beta, prazo para apagar dados,
foro, contato, encarregado, fornecedor de e-mail, limite de
responsabilidade, guarda dos registros de acesso). Aceite obrigatório no
Criar conta (`components/CaixaAceite.tsx`, nunca vem marcada): a versão e a
hora vão para o login (`user_metadata.termos`) e são gravadas em
`aceite_termos` (somente inclusão, um registro por documento, com IP e
navegador) na mesma transação que cria a empresa (`criarEmpresa`). Sem aceite
guardado da versão em vigor, a caixa aparece no Concluir cadastro. Versão em
`VERSAO_TERMOS` (`lib/termos/regras.ts`): mudou o texto, troque a versão.
Links em Entrar, Criar conta e no fim das Configurações.
Texto com as regras do beta (versão 09/12/2026, decisões do dono listadas em
`docs/beta.md`). Os "A definir" foram resolvidos no texto final de
17/12/2026 (acima), sem advogado. O valor sugerido na troca ficou para depois do beta
(decisão do dono, 09/12/2026).

**B2 · Aceite no próximo acesso** (sem migração): o layout da loja confere,
para quem tem `config.assinatura` (por padrão só o Dono; decisão do dono do
produto: ele aceita pela loja e a equipe usa normalmente), se a loja tem os
dois documentos da versão em vigor em `aceite_termos`. Sem isso, vai para
`/aceitar-termos` (tela nova, fora do protótipo, no visual das telas de
entrada com `CaixaAceite`). A ação `aceitarTermos` (`lib/termos/acoes.ts`,
`exigirPermissao('config.assinatura')`) grava com origem `acesso`, IP e
navegador (`registrarAceiteAcesso`, `lib/termos/dados.ts`, `on conflict do
nothing`). O layout não roda em toda navegação: o pedido aparece ao entrar
ou ao abrir uma tela da loja pelo endereço. Os termos prometem o
exportar dados, que entrou no B4.

**B6 · Página de venda em `/`** (sem migração): a página aprovada pelo dono
do produto (protótipo "versão F", artefato privado dele) mora em
`apps/web/public/site` (`index.html` e `prints/*.webp`, telas reais com dados
fictícios). O `proxy.ts` mostra essa página
(rewrite) para quem não está logado e abre `/`; logado, `/` é o Início.
`/site` é rota pública (`regras.ts`). A seção "Quanto custa" (`#preco`, a que o link "Preço" do menu abre) tinha ficado de fora e
voltou depois: cartão do plano beta e "O que está incluso", conferido contra o
que o sistema tem. Textos de preço desde 16/12/2026 (sem
beta): R$ 59,90 por mês de fundador e 7 dias grátis sem cartão; o preço cheio
de depois não aparece. A página já descreve a cobrança (C3 a C6), que
ainda não existe: o dono só abre o sistema depois dela.
Textos revistos em 18/12/2026 com o OK do dono: "Givtec" no texto (caixa alta
só no logo), "Um produto GIVION" na abertura e "GIVION Technology &
Innovation" na seção de confiança (sem dizer "empresa": ainda não há CNPJ).
"Sem taxa de implantação" só entra se o dono confirmar. Quando as fotos
entrarem na cópia diária, ajuste a dúvida "Meus dados ficam seguros?".
Contato pelo WhatsApp (24/12/2026, desenho aprovado pelo dono): "Tirar dúvida no
WhatsApp" no cartão de preço e "Chamar no WhatsApp" no fim das dúvidas levam a
`/site/whatsapp` (`app/site/whatsapp/route.ts`), que redireciona para o número de
`SUPORTE_WHATSAPP`. A página é estática e o repositório é público: nunca escreva
o número no HTML. Sem número, a rota volta para `/#duvidas`. O texto da conversa
é `MENSAGEM_DUVIDA`, em `lib/suporte/regras.ts`.
Os prints são seis (venda, estoque com custo e margem à vista, assistência,
etiquetas, financeiro e crediário), cada um em 800, 1200 e 1600 px. Para
refazer: ponha `[refazer-prints]` na descrição do PR, o CI monta uma loja
fictícia e fotografa (`e2e/prints-do-site.spec.ts`), baixe o artefato `telas`
e rode `node scripts/prints-do-site.mjs <pasta>/site`; confira se o texto
alternativo de cada print ainda diz o que a tela mostra. Google: o endereço oficial mora em
`lib/site/endereco.ts` e se repete no `<head>` da página; `app/robots.ts` e
`app/sitemap.ts`; título, descrição, preço dos dados estruturados e
`site/compartilhar.png` (1200 x 630) conferidos em
`lib/site/buscadores.test.ts`. Link de cliente fica fora do Google pelo
`noindex`, nunca pelo `robots.txt` (bloqueado, o `noindex` não é lido). Falta
o dono cadastrar o domínio no Google Search Console e enviar o sitemap. Teste de ponta a ponta: `e2e/pagina-inicial.spec.ts`. Decisão do dono: o
merge do B6 só vai junto com o **B7 · Aprovação de lojas novas** (a loja
criada fica esperando até o dono aprovar), para a página não trazer lojas
sem aprovação.

**B7 · Aprovação de lojas novas** (migração 0055): `empresa.situacao`
(`aguardando`, padrão das novas; `liberada`, as que já existiam; `recusada`),
com `situacao_em` e `situacao_por`. A aplicação perdeu o UPDATE da tabela
inteira em `empresa` e ganhou UPDATE coluna por coluna (todas menos as da
situação). `sessao_por_auth` devolve a situação; `exigirSessao` manda loja
não liberada para `/aguardando-liberacao` (tela nova, visual das telas de
entrada) e as rotas de API usam `sessaoLiberada`. Quem aprova: e-mails em
`administrador_plataforma` (sem acesso da aplicação; a linha entra à mão,
como dono do banco). `exigirPlataforma` (`lib/auth/sessao.ts`) confere o
e-mail do login no banco (`eh_administrador_plataforma`); sem isso,
`/aprovar-lojas` dá 404. As funções `lojas_para_liberar` e
`decidir_liberacao` leem e decidem entre empresas por políticas só do dono
das tabelas (`app.plataforma`, definido e limpo dentro delas). Teste do
banco 59; ponta a ponta no fluxo da loja (`aprovarLoja` em `e2e/apoio.ts`;
o job e2e põe `plataforma-e2e@exemplo.com.br` como quem administra).
**Na produção** (09/12/2026): migração 0055 aplicada (as 2 lojas existentes
ficaram `liberada`; só os avisos de desempenho das políticas novas e do índice
novo ainda sem uso apareceram) e o e-mail do dono do produto incluído em
`administrador_plataforma`. Merge junto com o B6.

**B3 · Canal de suporte** (sem migração): a variável `SUPORTE_WHATSAPP`
(DDD + número, só dígitos, já configurada na Vercel pelo dono) liga o
"Falar com o suporte" no menu lateral do computador, na folha "Mais" do
celular (ou no topo, para quem não tem "Mais"), no Início ("O que já vem
pronto"), no fim das Configurações ("Precisa de ajuda?") e nas telas de
erro e de página não encontrada da loja. A regra mora em
`lib/suporte/regras.ts` (`numeroSuporte`, `mensagemSuporte`, `linkSuporte`,
com teste): mensagem pronta só com loja, usuário e o código do erro, sem
cliente, valor ou endereço da tela. A `Casca` lê a variável no servidor e
passa o número para `components/Suporte.tsx` (`SuporteDaLoja`,
`BotaoSuporte`), porque a tela de erro roda no navegador. Sem a variável,
ou com número fora do formato, nenhum botão aparece. O protótipo só tem o
suporte no Primeiro acesso; os outros lugares vieram do pedido do B3. No
job e2e do CI a variável tem um número de teste (`11900000000`).

**B4 · Exportar dados da loja** (sem migração): painel "Exportar dados
da loja" em Configurações > Loja (fora do protótipo, que só tem a permissão;
lugar autorizado pelo dono do produto) com o link para
`/configuracoes/exportar` (rota `GET`, `exigirPermissao('dados.exportar')`,
403 com a mensagem para quem não pode). Decisões do dono do produto: .zip com
um CSV por assunto; permissão "Exportar dados" (lojas novas: só o Dono, como
no protótipo; as que já existem ficam como estão); dados pessoais dos
clientes entram; fotos ficam de fora (as planilhas dizem quantas há). A
senha do aparelho da OS nunca é lida. Leitura em `lib/exportar/dados.ts`
(`lerDadosExportacao`, dentro de `comEmpresa`, com a RLS), montagem das 14
planilhas e do LEIA-ME em `lib/exportar/regras.ts` (puras, com teste;
`gerarCsv` do core, dinheiro com "(R$)" no cabeçalho) e o .zip em
`lib/exportar/zip.ts` (sem biblioteca: deflate e CRC32 do próprio Node;
`lerZip` só para os testes). Cada exportação grava `exportar_dados` na
auditoria, com a contagem de linhas por assunto. Tudo vai na memória: a
Vercel limita a resposta a 4,5 MB, o que dá folga para uma loja pequena
(dezenas de milhares de vendas comprimem bem); se uma loja grande passar
disso, gerar o arquivo no Storage e mandar o link.

Estados e mensagens (tela 23): `components/SemResultado.tsx` (busca sem
resultado e lista vazia: título, dica e botões), `components/EsqueletoTabela.tsx`
(`loading.tsx` das telas de lista), `app/(loja)/error.tsx` e `not-found.tsx`
(com o menu), `components/Confirmar.tsx` (janela que envia `confirmar=sim`;
só baixa, cancelar venda, devolver, apagar exemplos e fechar caixa com
diferença), `components/AvisoFeito.tsx` (`mostrarAviso`, aviso de 8 s na
casca; Desfazer em preço e em situação da OS por `lib/os/aviso.ts`, só
quando `podeMudarOs` deixa voltar) e `components/SemInternet.tsx` (hook
`useOnline`).

**Venda sem internet** (migração 0057): decisões do dono do produto em
09/12: dinheiro, cartão, Pix e crediário valem; troca bloqueada; até 3 dias
guardada (aviso a partir de 24 h, `venda-guardada.ts` no core); problema ao
enviar fica pendente; comprovante provisório. `app/(loja)/vender/VenderComEnvio.tsx`
guarda no `localStorage` (chave por empresa e usuário, `lib/vendas/sem-internet.ts`),
envia ao voltar a conexão e a cada minuto, e mostra a lista "Vendas
aguardando envio" e o comprovante (impresso sozinho, `@media print`). A
busca sem internet usa o retrato (`retratoParaVenda`, até 3.000 itens e
clientes, renovado a cada 10 minutos, só na memória da tela). Toda venda
nova do Vender passa por `enviarVendaGuardada` (`lib/vendas/guardada.ts`):
trava pela chave (`pg_advisory_xact_lock`), devolve a venda se a chave já
existe, confere prazo e caixa, grava pela `registrar_venda` e liga a chave
em `venda_envio` na mesma transação. Venda retomada da espera ou do
orçamento segue pelo caminho de antes (só com internet). A lista de
pendentes e o comprovante não estão no protótipo (decididos pelo dono nas
perguntas). Falta (melhoria futura): service worker para abrir o Vender
sem internet depois de recarregar a página.

**Estornar baixa** (migração 0056, PR em `feat/estornar-baixa`): decisões do
dono do produto em 09/12: só o perfil Dono por padrão (permissão
`estoque.estornar_baixa`), volta "Em revisão", sem prazo; a tela (quadro
"Estornar baixa" na ficha, no lugar do quadro de baixa) foi aprovada numa
prévia, porque o protótipo só tem a baixa. O core tem a transição
`baixado → em_revisao` (`TRANSICOES`) e `validarEstornoBaixa`; o banco tem a
mesma linha em `transicao_status` (a 0056 acrescenta um bloco
`transicoes:inicio/fim`; o `estoque.test.ts` agora lê os blocos de todas as
migrações) e o gatilho `item_checar_status` só deixa sair de "baixado" dentro
da `estornar_baixa` (`SECURITY DEFINER`, marca `gestorcell.estornando_baixa`).
A movimentação do estorno leva o motivo (`gestorcell.motivo_estorno`), a
auditoria grava `estornar_baixa` com o motivo da baixa e o do estorno.
Recusa: baixa do sistema (motivo começando por "Devolvido ao cliente:" ou
"Compra desfeita:", `INICIO_BAIXA_DO_SISTEMA` no core, igual na função) e
IMEI que já voltou ao estoque em outro registro (`IMEI_EM_ESTOQUE`). Ainda
não existe relatório de baixas: quando existir, conte o estorno (a baixa
estornada não é perda).

Primeiro acesso (`lib/inicio/passos.ts`, `components/ComecarAUsar.tsx`):
enquanto falta passo, o topo do Início é "Bem-vindo" (`subtituloBoasVindas`)
e o aviso separado dos exemplos some (o apagar fica no "O que já vem
pronto"). Exemplos (`lib/exemplos`): 4 aparelhos, 4 acessórios/peças,
5 clientes (`CLIENTES_EXEMPLO`, sem WhatsApp) e o fornecedor;
`contarExemplos` traz `vendasDeTeste` (vendas concluídas com item de
exemplo, que ficam depois de apagar). `apagar_dados_exemplo` (0052) deixa o
cliente de exemplo usado em OS, espera, orçamento ou compra e o marca como
cadastro comum; a 0053 faz o mesmo com a peça de exemplo que está no
orçamento de uma OS e solta da OS o aparelho de exemplo (que sai). "Falar com o suporte": variável `SUPORTE_WHATSAPP` (DDD +
número) na Vercel; sem ela, o botão não aparece.

Troca no Vender (`app/(loja)/vender/TrocaPainel.tsx`, core `precoDaTroca`):
depois da `registrar_venda`, na mesma transação, `precificarTrocas`
(`lib/vendas/dados.ts`) grava o preço sugerido pela margem-alvo nos
aparelhos da troca que ainda estão sem preço. O botão de câmera é o
`components/Escanear.tsx` (o mesmo do inventário).

Calculadora (`app/(loja)/calculadora`, core `simularCobrancaCom`,
`mensagemSimulacao` e `repassarTaxaNoPreco`): um componente só, na página e
no painel do Vender (`CalculadoraPainel`). "Usar na venda" com repasse marca a
caixinha no crédito; no débito muda o preço do item no carrinho (o servidor
confere a permissão `venda.editar_preco`); com o valor igual ao que falta, vira forma única,
senão entra como mais uma linha do "Dividir".

Caixa (`app/(loja)/caixa`, `lib/caixa/painel.ts`): o fechamento manda só o
contado do dinheiro e das formas marcadas "Não bate"; forma não enviada vale
o esperado (core `conferirFechamento`), recalculado no servidor com o caixa
travado. O resumo do WhatsApp sai do core (`textoResumoFechamento`) e
aparece em `/caixa/<id>` depois de fechar. "A receber" da maquininha é o
líquido de `venda_pagamento` com previsão de amanhã a 30 dias (venda
cancelada não entra; devolução parcial ainda não desconta).

Configurações em abas como no protótipo, com a aba "Loja" a mais (pedido do
dono); perfis de acesso editáveis ("+ Novo perfil", "Editar permissões",
regras em `lib/perfis`: só dá o que tem e não edita o próprio perfil);
listas em pílulas com a lista nova de etiquetas de aparelho (0046).

Checklist de entrada (`lib/checklist`, core `checklist.ts`): o banco
(`checklist_item`) guarda só o que a loja mudou; item padrão sem linha vale
como veio, item próprio tem chave `p1` a `p15`. Telas novas usam os itens
ativos (`itensAtivos`); registros salvos mostram os itens conferidos neles
(`itensDoRegistro`, `problemasDoChecklist(bruto, itens)`). O link público da
OS recebe os nomes dos itens próprios em `checklist_proprios` (`os_publica`,
0051). O banco só confere a conta desvinculada na venda e na compra; os
outros obrigatórios o servidor confere (`conferirTroca`,
`conferirCompraCliente`). Margens-alvo (`margem_alvo`, core
`margem-alvo.ts`): sem linha, vale `MARGENS_ALVO_PADRAO`; a Entrada usa
`margemPorCondicao` quando o campo de margem fica vazio.

**Tema escuro** (sem migração; pedido do dono do produto, que escolheu numa
prévia a versão lisa, sem efeito de vidro): `lib/tema/regras.ts` tem o
`SCRIPT_TEMA`, posto no `<head>` (`app/layout.tsx` e `global-error.tsx`), que
grava `data-tema` no `<html>` antes da primeira pintura e cuida da cor da barra
(`theme-color`); `components/SeletorTema.tsx` é o seletor (escolha em
`localStorage`, por aparelho). Cores: **toda cor nova em `globais.css` é uma
variável**, com o valor claro no primeiro bloco e o escuro no bloco "Tema
escuro" no fim (que fica em `@media screen`, para a impressão sair clara). O
que é "papel" (`.recibo`, menos o orçamento do link, `.etq`,
`.folha-etiquetas`, `.moldura-previa`) recebe de novo as cores claras. No
ponta a ponta, `semRolagemLateral` também confere o contraste de todo texto
no escuro (`legivelNoEscuro`), e a galeria salva as fotos em
`telas/<largura>/escuro/`. O seletor virou uma pílula de ícones no computador
e três cartões no "Mais" (o mesmo componente; o CSS decide), e
`components/MenuLateral.tsx` mostra a barra de rolagem do menu só enquanto
rola.

## Etapa 5 (fiscal, cotação e lançamento)

Ver `docs/roadmap.md`: NFC-e/NF-e via API fiscal, Robô de Listas (cotação),
assinatura e cobrança do plano, beta com lojas reais. Divida em partes, uma
por PR, como nas etapas anteriores. O fiscal depende de escolher o provedor da
API (decisão do dono do produto) e do certificado A1 de uma loja de teste.

**Alinhamento ao protótipo em andamento** (ordem em `docs/roadmap.md`). Início
(`lib/inicio`): cada bloco só consulta o que a permissão deixa (`dados.faturamento`
para valor vendido e mês, `dados.custo_lucro` para lucro e margem, `venda.criar`
para o dinheiro da gaveta). Pendência de exemplo não entra; cotação, NFC-e e
restrição de IMEI não existem e não aparecem. A escolha de ocultar valores fica
num cookie do aparelho. "OS pronta" fica na lista até ser entregue, porque o
sistema não registra se o cliente foi avisado.

Crediário (`lib/financeiro/crediario-regras.ts`): o cliente escolhido vem
por `?cliente=<id>` (sem ele, o primeiro da lista, que é o de vencimento mais
antigo); Receber e Baixa parcial abrem o formulário abaixo da tabela por
`?receber=<parcela>` (`&parcial=1`). Quitada a parcela, a ação redireciona com
`?quitada=<encargos>`. Os endereços `/financeiro/crediario` e
`/financeiro?tipo=pagar&busca=...` do Início continuam valendo. "Baixa parcial" e "Receber" ficam numa linha própria
abaixo de cada parcela que pode receber, em todo cliente (uma coluna de ação
fazia a tabela rolar de lado; ajuste de protótipo pedido pelo dono do produto
em 10/12/2026).

Financeiro (`lib/financeiro/contas-regras.ts`): abas por `?tipo=pagar|receber|crediario`
(a receber não mostra o crediário); Pagar e Receber abrem a baixa por
`?baixar=<id>`; quitada ou cancelada, a ação volta à mesma lista com o aviso
(`voltar` só aceita `/financeiro?...`). Exportar para o contador:
`/financeiro/contador?de=&ate=` (padrão: o mês até hoje), pelas baixas
(`lancamento_baixa`) e, para a conta que já nasce paga (entrada paga na hora),
pelo `pago_em`: essa conta não tem baixa.

Pagamento da entrada (compra de fornecedor): nenhuma opção vem marcada. A conta
nasce sempre em aberto em `registrar_entrada`; no "Pago agora", `salvarEntrada`
dá a baixa na mesma transação (`baixar_lancamento`), na conta escolhida em
"Saiu de" e na data da entrada. As entradas pagas de antes dessa mudança
(PR de 23/12/2026) têm `pago_em` sem baixa e não saíram de saldo nenhum.

Entrada (`app/(loja)/estoque/entrada`): aparelhos numa tabela (`.tabela-entrada`;
no celular cada linha vira um cartão); os campos têm `aria-label` "… do aparelho N"
e mantêm os ids `modelo-N`, `imei-N`, `custo-N`. "Sem IMEI? Nº de série" abre o
campo da série na célula do IMEI. "Imprimir etiquetas ao salvar" (campo
`etiquetas` fora do JSON) faz a ação redirecionar para `/etiquetas?entrada=N`.

Etiquetas (`lib/etiquetas`, regras em `packages/core/src/etiqueta.ts`):
`/estoque/etiquetas?modelo=<id>` abre o modelo no editor (`?novo=aparelho|produto`
para criar); `/etiquetas` imprime com `?modelo=<id>` (aparelhos) e
`?modelo_p=<id>` (produtos), padrão do uso quando falta; `?teste=1&uso=&tamanho=&campos=&parcelas=`
é o "Imprimir teste" do modelo que está na tela, sem salvar. Cada grupo usa a
página nomeada do tamanho (`@page etq-60x40`). O QR leva a `APP_URL` +
`/estoque/<id>` (ou `/estoque/produtos/<id>`). Logo: `empresa.logo_caminho`
no bucket `fotos`, em `<empresa>/logo/<uuid>.<ext>`, link assinado de 1 hora.
Importador: "1. Colunas" mostra coluna → campo (`campoDaColuna`,
`mandarColunaPara`: cada campo vem de uma coluna só) e "2. Conferência" usa
`lib/entrada/conferencia.ts`. A compra de cliente (usado) ficou para a próxima
parte; o rascunho antigo está no ramo `feat/entrada-prototipo` (sem PR; a
migração dele é 0046 e precisa virar o próximo número livre).

Vender (`app/(loja)/vender`, textos em `lib/vendas/pdv-regras.ts`): um botão
por forma cobra o total naquela forma (o valor acompanha o total; no dinheiro,
"Recebido" calcula o troco); "Dividir" mostra as linhas de antes. Sem forma
escolhida, não finaliza. A troca abre num `<dialog>` (`TrocaPainel.tsx`) e o
CPF do termo é pedido lá. O lucro abre escondido, salvo se o cookie
`ocultar_valores` for `0` (quem escolheu Mostrar aqui ou no Início). As classes
antigas do PDV continuam valendo em outras telas (OS, crediário, entrada): o
visual novo fica todo sob `.pagina-vender`. Sem atalhos F5 a F12 (o navegador
usa F5 e F12), sem "Enviar no WhatsApp" ao finalizar (fica no recibo).

Relatórios (`lib/relatorios/catalogo.ts`): sem `?tipo=`, a tela é o catálogo
do protótipo; com `?tipo=vendas|estoque|os|crediario|comissao`, os relatórios
de antes. Cartões do protótipo sem relatório (origem dos clientes, trocas,
baixas, defeitos, retornos em garantia, fluxo de 30/60/90 dias) ficam de fora
até o dono pedir. Painel da loja (`/relatorios/painel`, `lerPainelRelatorios`;
cálculos `larguraDasBarras` e `margemPorTipo` no core): reaproveita o bloco do
Início (`lib/inicio/numeros.ts`, `PainelNumeros`), e dentro do
`ProvedorOcultar` um botão só esconde todos os valores. CSS sob
`.pagina-relatorios` e `.pagina-painel`.

Clientes (`lib/clientes`, CSS sob `.pagina-clientes`, que é um container:
lista e resumo ficam lado a lado só com 960px ou mais de conteúdo, resumo com
300px; no celular a lista vira cartão compacto): abas por
`?ver=posvenda|aniversariantes`; o resumo ao lado da lista vem por
`?cliente=<id>` (sem ele, o primeiro da lista) e a ficha completa (edição)
continua em `/clientes/<id>`. Pós-venda (`listaPosVenda`, `marcoDoPosVenda` no
core): janela por `?marco=7|15|30|90`; a compra fica no marco até
`posvenda_feito` ter a linha daquele marco ou chegar o próximo (o de 90 vai
até 120 dias). "Indicado por" aceita WhatsApp ou nome exato; sem mudar o
campo, a indicação fica como está. A importação de planilha não mexe na
indicação.

Busca geral (`lib/busca`, `components/BuscaGeral.tsx`, `/api/busca`): Ctrl K,
campo do menu e do Início, F2 (Nova venda) e bipe de IMEI fora de campos (menos
nas telas que já têm campo de bipar). Cada grupo só é consultado com a
permissão de ver. O texto vai por POST para não ficar em registro.

Menu hoje: no computador, lateral na ordem do protótipo e sem ícones
(`itensDoComputador`), Configurações pela marca no topo e o Caixa pelo aviso
embaixo (`AvisoCaixa`, conferido de novo a cada tela em `/api/caixa`). No celular e no tablet, barra
de baixo com ícones (Início, Vender, Assistência, Estoque) e "Mais", que abre
uma folha com Caixa, Clientes, Financeiro, Relatórios, Configurações e Sair
(`lib/menu.ts`, `dividirCelular`; com até 5 telas, todas ficam na barra).
Tela de carregamento entre telas (`(loja)/loading.tsx`), resposta ao toque,
sem zoom sozinho em campos (16px no celular) e rolagens de lado sem barra. O CI guarda o artefato `telas` com a foto de cada tela
nas três larguras: use para revisar o layout depois de mexer no CSS.

Antes de lojas reais, fora do código:

- **SMTP próprio** no Supabase: e-mails em português, mais envios por hora e
  modelos editáveis. Com ele: links com `token_hash` (funcionam em qualquer
  aparelho) e um botão "Aceitar" dentro do app antes de usar o link, porque
  leitores de link podem gastar o link de uso único (aconteceu no teste do
  convite).
- **Plano Pro** do Supabase e proteção contra senhas vazadas.
- **Vercel Pro** antes de cobrar das lojas (o Hobby é só para uso não comercial).
- Conferir o app num celular Android de verdade (no iPhone o PWA já foi
  instalado e as fotos funcionaram).

Padrão das telas: regras puras em `lib/<tela>/regras.ts` (ou no core, se for
cálculo) com teste; consulta e gravação que recebem a transação (`tx`) do
`comEmpresa`, testadas em `*.banco.ts`; página chama `exigirPermissaoTela`,
ação chama `exigirPermissao`; tela nova entra no menu (`lib/menu.ts`) e no
fluxo de ponta a ponta (`apps/web/e2e/`). Serviço externo (como o Storage)
entra por uma interface, com um falso nos testes do banco. Formulário com ação
do servidor usa `components/Formulario.tsx` (não `<form action={fn}>`).
Operação composta que mexe em dinheiro ou estoque é uma função do banco que
confere os totais de novo (ex.: `registrar_venda`).

Cuidados aprendidos:

- Parâmetro `jsonb` vai com `sql.json(objeto)`: uma string num parâmetro
  `jsonb` é codificada de novo e chega como texto.
- O resultado do driver é `Result`, não `Array`: use `[...linhas]` antes de
  `deepEqual`.
- Valores sensíveis usam `Sensivel` dentro de `ValoresSensiveis`, e o CSS os
  esconde por padrão.
- O jsonb não guarda a ordem das chaves.
- Uma tabela com RLS forçada e sem política para um comando faz o comando
  afetar zero linhas, sem erro.
- No PL/pgSQL, o `AND` não evita avaliar um campo inexistente de `OLD`: use
  IFs aninhados.
- A ação que some com a seção da própria mensagem deve redirecionar com o
  aviso no endereço.
- O React 19 limpa o `<form action={fn}>` depois de cada envio, até com erro:
  use `Formulario` (envia pelo `onSubmit`, limpa só quando dá certo, se
  pedido) ou campos controlados.
- `.visualmente-oculto` usa `!important`: regras de campo (`.campo input`)
  davam largura ao elemento escondido e criavam rolagem lateral.
- Catálogo (`modelo`): linhas com `empresa_id` nulo são de todas as lojas
  (só migração acrescenta); com `empresa_id`, é modelo cadastrado pela loja
  (`criar_modelo_loja`) e só ela enxerga (RLS forçada). A FK de
  `item_serializado.modelo_id` é simples porque o catálogo é compartilhado.
- Leitura sem login de um registro só: política de RLS que compara com um
  `current_setting` ligado pela própria função (padrão do recibo pelo link).

### Mensagem sugerida para abrir a sessão nova

> Tarefa: [o que fazer]. Leia o CLAUDE.md e o docs/estado-atual.md e siga o
> "Jeito de trabalhar". Nesta tarefa, com o CI verde, você está autorizado a
> aplicar a migração dela na produção e fazer o merge.
