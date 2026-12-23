# Lançamento: plano e checklist

**Mudou em 16/12/2026 (ADR 0005): não há beta grátis.** As lojas pagam desde
o começo: R$ 59,90/mês (preço de loja parceira), com 7 dias de teste sem
cartão, cobrança pela Stripe. As regras estão nos termos desde a C7
(17/12/2026, versão `2026-12-17`). O nome do arquivo ficou `beta.md` para não
quebrar links; "beta" abaixo quer dizer o lançamento para as primeiras lojas.

## A ordem

1. **Terminar as telas e as funções do protótipo** (A1 a A13 em
   `docs/roadmap.md`). Decisão do dono do produto: nada de beta com tela pela
   metade.
2. **Código do beta** (B1 a B5 em `docs/roadmap.md`, etapa 5): termos e
   privacidade, aceite no cadastro, suporte, exportar dados e convite com
   botão "Aceitar".
3. **Abrir o beta** quando todos os itens que bloqueiam (abaixo) estiverem
   feitos.
4. Nota fiscal do plano depois, quando houver CNPJ (a Stripe não emite).

**O que o dono pode adiantar já**, enquanto o código anda (não depende das
telas e alguns demoram semanas): regras do beta, SMTP, número de
suporte, nome e domínio.

## Checklist

Custos aproximados em dez/2026; confira o preço na hora de contratar.

| Item | Quem resolve | Custo aproximado | Bloqueia o beta? |
|---|---|---|---|
| **SMTP próprio** no Supabase (Resend, configurado pelo dono em 16/12/2026; citado na privacidade): e-mail de confirmação e convite em português e sem o limite do e-mail de teste do Supabase | Dono contrata e configura. Links prontos (B5): cole os 3 modelos de `supabase/templates/` (convite, confirmação, recuperação) em Authentication > Emails no painel, depois do SMTP, e confira que o Site URL é o endereço do app | Grátis até uns 3 mil e-mails/mês | Feito: SMTP em 16/12/2026 e modelos colados em 17/12/2026, segundo o dono. Versão com a nova identidade visual colada em 23/12/2026; falta conferir um e-mail recebido (não trava) |
| **Supabase Pro** e proteção contra senhas vazadas | Dono | US$ 25/mês | Não por enquanto: o dono decidiu ficar no Free até as lojas pagarem (18/12/2026), com sinal de vida diário no banco e conferência de senha vazada pelo servidor no lugar do Pro. Trocar quando o banco passar de ~350 MB ou as fotos de ~700 MB. No plano grátis o projeto pausa se ficar parado e não tem backup próprio do Supabase (o nosso backup diário continua) |
| **Vercel Pro** | Dono | US$ 20/mês | Não por enquanto: o dono decidiu em 18/12/2026 ficar no Hobby (que não permite uso comercial). Trocar quando a receita cobrir ou se a Vercel avisar |
| **Domínio** `givtec.com.br` (responde desde 17/12/2026) | Dono confirma `APP_URL` na Vercel e Site URL e Redirect URLs no Supabase (`docs/deploy.md`) | ~R$ 40/ano | Feito: `APP_URL` e Site URL confirmados pelo dono em 18/12/2026 |
| **Termos de uso e política de privacidade** | Texto final em 17/12/2026, com as respostas do dono (fornecedora Givion, sem CNPJ; contato suporte.givion@gmail.com) | — | Feito |
| **Advogado** | Dono decidiu não contratar (17/12/2026). Os termos de garantia e da troca são modelos que cada loja revisa (Termos de uso, item 5) | — | Não |
| **Canal de suporte** (WhatsApp) | Dono escolhe o número; código mostra o link no app (B3) | Grátis | Feito (B3) |
| **Exportar todos os dados da loja** | Código (B4) | — | Feito (B4) |
| **Teste em Android** de verdade (PWA, fotos, leitor pela câmera) | Dono testa; código corrige | Grátis | Não: o dono decidiu em 18/12/2026 fazer depois |
| **Testes de impressora e leitor** (etiqueta A4 6180 e térmica 50 × 30 mm, recibo 80 mm, leitor de código de barras) | Dono testa; código corrige | Grátis, com os aparelhos | Não: pode entrar no beta como "em teste" |
| **Regras do plano** (preço, teste, atraso, cancelamento) | Decididas na ADR 0005; nos termos desde a C7 | — | Feito |
| **Chaves reais da Stripe** (chave restrita `rk_live_` e o `whsec_` do aviso de produção) na Vercel, só em Production | Dono | — | Feito em 17/12/2026, com um pagamento real testado, estornado e cancelado |
| **Contador**: receber a mensalidade no CPF | Dono | — | Feito: o dono já conversou com o contador (18/12/2026) |

## Regras do plano nos termos (C7, 17/12/2026)

- Um plano só, R$ 59,90/mês (preço de loja parceira), mantido enquanto a
  assinatura continuar ativa.
- 7 dias de teste sem cartão; sem assinatura no fim, a loja só vê e exporta.
- Pagamento que falha: aviso na hora; depois de 15 dias, só ver e exportar.
  Nada é apagado por atraso.
- Cancelar quando quiser, sem multa; vale até o fim do mês já pago.
- Mudança de preço com 30 dias de aviso.
- Sem devolução de valores já pagos (os 7 dias grátis servem para conhecer).
- Sem nota fiscal enquanto não houver CNPJ; o recibo vem da Stripe por e-mail.

## Texto final dos termos (17/12/2026)

Decisões do dono, sem advogado: fornecedora **Givion** (sem CNPJ, CPF nem
endereço publicados), contato e encarregado de dados pelo e-mail
suporte.givion@gmail.com (sem o nome do encarregado), Resend para os
e-mails, responsabilidade limitada ao valor pago nos últimos 12 meses (salvo
o que a lei não permite limitar). A faixa "Rascunho" e os trechos "A
definir" saíram, com a versão `2026-12-18` (as lojas aceitam de novo).
Quando houver CNPJ, atualize o texto (empresa e nota
fiscal) e a `VERSAO_TERMOS`.

## Regras do beta grátis (09/12/2026, substituídas pela ADR 0005; histórico)

- Duração: 3 meses desde a criação da conta da loja, prorrogáveis com aviso.
- Lojas: número limitado, por convite (o dono pensa em umas 10).
- No fim: a loja escolhe se continua; ninguém é cobrado sem aceitar antes;
  quem testou ganha desconto vitalício.
- Dados: 30 dias para exportar depois do fim da conta, depois são apagados.
  Registros de acesso: 6 meses.
- Foro: Valinhos (SP).
- Os "A definir" daquela versão foram resolvidos no texto final de
  17/12/2026 (acima).

## Perguntas para o dono antes do B1 (histórico)

- Duração do beta e se há data para acabar.
- No fim: a loja vira pagante automaticamente ou precisa escolher? Tem
  desconto para quem testou?
- Prazo para apagar os dados de quem não seguir (sugestão: 30 dias depois do
  fim, com aviso antes, para dar tempo de exportar).
- Nome da empresa (razão social e CNPJ) que vai assinar os termos como
  fornecedora do sistema.
