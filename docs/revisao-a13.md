# A13 · Revisão final: protótipo × sistema

Feita em 04/12/2026. Comparamos as 24 telas do protótipo (sem a 6, cotação)
com as fotos do CI no celular e no computador. As fotos eram da `main` antes
do A12; as telas que o A12 mudou ganham foto nova no CI deste PR. O dono do
produto aprovou o que entrou e decidiu deixar o que muda o fluxo para depois.

Na foto de página inteira, menu, cabeçalho e painéis fixos aparecem "presos"
no meio da imagem. É efeito da foto, não erro da tela.

## Corrigido neste PR (ajustes visuais aprovados)

- **Campos de arquivo em português** (importar aparelhos, acessórios,
  clientes e crediário; logo das etiquetas): o campo do navegador mostrava
  "Choose File / No file chosen". Agora é o botão "Escolher planilha" ou
  "Escolher imagem", seguido do nome do arquivo (`components/CampoArquivo.tsx`).
- **Barra de baixo do celular** na ordem do protótipo (tela 9): Início,
  Vender, Estoque, Assistência, Mais. A cor clara continua.
- **"Fechar" dos campos de novo item** (marcadores do aparelho, listas,
  checklist) em cor neutra: era vermelho, como se fosse apagar.
- **F12 finaliza a venda** no computador, com a dica "F12" no botão (tela 2).
- **Entrada de aparelhos em duas colunas** (tela 7): formulário à esquerda,
  resumo e Salvar fixos à direita. A tabela de aparelhos precisa de espaço,
  então as duas colunas começam em telas de 1.400 px de largura (notebook
  grande e monitor). Em telas menores o resumo continua embaixo.
- **Pedidos do dono depois da lista** (vistos na produção): os filtros da
  Assistência e do Financeiro quebram linha no tablet e no computador em vez de
  rolar de lado (no celular continuam rolando com o dedo, sem barra); a barra
  de rolagem do menu lateral só aparece com o mouse em cima; e cada bloco
  ocupa só a altura do próprio conteúdo, sem esticar até a altura do vizinho
  (ficha do crediário, ficha do aparelho, Começar a usar, perfis e etiquetas).
- **Fotos novas no CI**: importação de aparelhos por planilha (a tela 14 não
  tinha foto), entrada em 1.440 px e o fechamento do caixa no fim do dia.

Conferido e já estava certo: a comparação "+x% sobre o mês anterior" do
Início aparece quando o mês passado teve vendas (a loja do teste é nova); o
fundo escuro da busca (Ctrl K) deixa o menu lateral claro, como no
protótipo; a borda verde embaixo do painel da troca era efeito da foto de
página inteira (a foto agora é do tamanho da tela).

## Ficou para depois (muda o fluxo ou é funcionalidade nova)

Registrado no `docs/roadmap.md` ("Pendências do protótipo").

| Tela | O que falta |
|---|---|
| 11 · Troca | Fotos do aparelho no painel (4 + QR Code), foto do documento do cliente, assinatura na tela do celular e a conta do valor (tabela da loja pela bateria, menos marcas na carcaça, mais ajuste do vendedor) |
| 7 · Entrada | Anexar a nota ou o recibo do fornecedor |
| 2 · Vender | "Ao finalizar: enviar recibo e garantia no WhatsApp" marcado na venda; "Emitir NFC-e" vem com a nota fiscal (5-2) |
| 21 · Relatórios | Lucro por venda, Origem dos clientes, Trocas recebidas, Baixas de estoque, Defeitos mais comuns, Retornos em garantia e Fluxo de caixa (30, 60 e 90 dias) |
| 17 · Nova OS | Fotos de entrada dentro do formulário (hoje, depois de criar a OS, pelo QR Code) |
| 10 · Primeiro acesso | Vídeo de 2 minutos (quando existir) |
| 13 · Ficha do aparelho | Consulta de restrição do IMEI (depende de serviço externo) |
| 16 · Inventário | Lista de todos os aparelhos com a situação de cada um (hoje, só o que precisa de atenção) |
| 20 · Clientes | Pós-venda e aniversariantes abaixo da lista, na mesma página (hoje, em abas) |
| 12 · Calculadora | Escolher a maquininha quando a loja tem mais de uma; mostrar a tabela antes de digitar o valor |
| 5 · Financeiro | No celular, cada conta vira um cartão alto; um cartão mais compacto deixaria a lista menor |

## Telas sem diferença que mereça ajuste

1 Início, 3 Estoque, 4 Assistência, 8 Configurações, 15 Etiquetas,
18 Caixa, 19 Crediário, 22 Busca, 23 Estados (A12), 24 Inventário no
celular e 25 Pós-venda no celular. As diferenças que sobram nelas são o que
o sistema tem a mais (filtros, abas, "Mostrar custo e margem", salvar como
orçamento), já combinadas nas etapas A1 a A12.

## Teste do dia da loja

`apps/web/e2e/dia-da-loja.spec.ts`, em celular, tablet e computador: loja
nova sem os exemplos, abrir o caixa com R$ 100, entrada de dois aparelhos,
venda com troca no Pix, OS (abrir, orçar, o cliente aprova pelo link,
entregar em dinheiro), crediário (limite, venda em 2x e a 1ª parcela
recebida no caixa) e fechar o caixa contando R$ 1.850 sem diferença.
