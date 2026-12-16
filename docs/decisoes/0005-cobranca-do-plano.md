# 0005 · Cobrança do plano pela Stripe, sem beta grátis

Data: 2026-12-16 · Situação: aceita (decisões do dono do produto)

## Decisão

- **Gateway: Stripe.** A conta começa no CPF do dono (a Stripe aceita pessoa
  física no Brasil) e passa para o CNPJ quando a empresa for aberta.
- **Sem beta grátis:** as lojas pagam desde o começo, com preço baixo
  ("o que é gratuito o povo não dá valor"). Substitui as regras do beta de
  09/12/2026 que estavam nos termos (3 meses grátis, desconto vitalício).
- **Um plano só**, com tudo e equipe sem limite. **R$ 59/mês de preço de
  fundador** para a primeira leva, mantido enquanto a conta ficar ativa;
  quem entrar depois paga o preço cheio (por exemplo R$ 99, a definir).
- **7 dias de teste** com o cartão cadastrado no início; sem cancelar, a
  primeira cobrança vem no 8º dia.
- **Pagamento que falha:** aviso na tela desde a falha; a Stripe tenta de
  novo; depois de **15 dias** a loja só vê e exporta (e acerta a assinatura).
  **Nada é apagado por atraso**: apagar só segue a regra dos termos quando a
  conta é encerrada (30 dias para exportar).
- **Lojas novas** ficam liberadas sozinhas ao cadastrar o cartão; a tela de
  aprovação (B7) continua para recusar ou bloquear.
- O cartão é digitado na página da Stripe (Checkout) e trocado ou cancelado
  no portal da Stripe: o número nunca passa pelo nosso servidor.

## Por quê

Comparação feita em 11/12/2026 (preços de tabela): Asaas, Efí, Stripe,
Pagar.me, Mercado Pago e Iugu. Nenhum tem mensalidade; Asaas, Efí e Stripe
aceitam CPF. A Stripe sai mais cara no cartão (3,99% + R$ 0,39 + 0,7% do
Billing, cerca de R$ 5,03 numa mensalidade de R$ 99, contra cerca de R$ 3,45
no Asaas), não emite NFS-e e só repete o Pix pelo Pix Automático. O dono
escolheu a Stripe mesmo assim.

Fontes: https://stripe.com/br/pricing, https://stripe.com/br/billing/pricing,
https://support.stripe.com/questions/brazil-specific-information-to-open-a-stripe-account,
https://www.asaas.com/precos-e-taxas, https://sejaefi.com.br/tarifas,
https://pagar.me/ofertas.

## Consequências

- Antes da primeira cobrança: **Vercel Pro** (o Hobby é só para uso não
  comercial) e **Supabase Pro**; termos e privacidade novos, revisados pelo
  advogado; o dono conversa com um contador sobre receber no CPF.
- Nota fiscal do plano: a Stripe não emite; quando houver CNPJ, outro serviço
  (pode ser o mesmo da nota fiscal das lojas, parte 5-2).
- Regras no core (`packages/core/src/assinatura.ts`); o banco guarda a
  situação e os avisos da Stripe (somente inclusão, sem repetir o mesmo aviso).
- Plano em partes (C1 a C7) em `docs/roadmap.md`.
