# Beta: plano e checklist

Beta = lojistas usando o sistema de graça, por um tempo combinado, antes de
pagar. Nota fiscal e cobrança do plano ficam para depois do beta.

## A ordem

1. **Terminar as telas e as funções do protótipo** (A1 a A13 em
   `docs/roadmap.md`). Decisão do dono do produto: nada de beta com tela pela
   metade.
2. **Código do beta** (B1 a B5 em `docs/roadmap.md`, etapa 5): termos e
   privacidade, aceite no cadastro, suporte, exportar dados e convite com
   botão "Aceitar".
3. **Abrir o beta** quando todos os itens que bloqueiam (abaixo) estiverem
   feitos.
4. Nota fiscal depois. **Mudou em 16/12/2026 (ADR 0005): não há mais beta grátis**; as lojas pagam desde o começo (R$ 59,90/mês de fundador, 7 dias de teste). As regras do beta abaixo ficam como histórico até a parte C7 trocar os termos.

**O que o dono pode adiantar já**, enquanto o código anda (não depende das
telas e alguns demoram semanas): regras do beta, advogado, SMTP, número de
suporte, nome e domínio.

## Checklist

Custos aproximados em dez/2026; confira o preço na hora de contratar.

| Item | Quem resolve | Custo aproximado | Bloqueia o beta? |
|---|---|---|---|
| **SMTP próprio** no Supabase (ex.: Resend, Brevo): e-mail de confirmação e convite em português e sem o limite do e-mail de teste do Supabase | Dono contrata e configura. Links prontos (B5): cole os 3 modelos de `supabase/templates/` (convite, confirmação, recuperação) em Authentication > Emails no painel, depois do SMTP, e confira que o Site URL é o endereço do app | Grátis até uns 3 mil e-mails/mês | **Sim.** Sem ele, lojista de fora pode não receber o link para confirmar a conta |
| **Supabase Pro** e proteção contra senhas vazadas | Dono | US$ 25/mês | **Sim, antes de dado real de loja.** No plano grátis o projeto pausa se ficar parado e não tem backup próprio do Supabase (o nosso backup diário continua) |
| **Vercel Pro** | Dono | US$ 20/mês | Não para o beta grátis; **sim antes de cobrar** (o plano Hobby é para uso não comercial) |
| **Domínio** (nome decidido: Givtec, em 16/12/2026; falta o .com.br) | Dono | ~R$ 40/ano | Não, mas trocar o endereço depois do beta incomoda as lojas. Melhor decidir antes |
| **Termos de uso e política de privacidade** | Código escreve o rascunho (B1, B2); dono leva ao advogado | Incluído na revisão abaixo | **Sim** |
| **Revisão jurídica** dos termos, da privacidade, do termo de garantia (`TERMO_GARANTIA_PADRAO`) e do termo da troca (`termoDaTroca`) | Dono contrata advogado | R$ 1.500 a R$ 5.000 (estimativa) | **Sim**, antes de usar com cliente real |
| **Canal de suporte** (WhatsApp) | Dono escolhe o número; código mostra o link no app (B3) | Grátis | **Sim** |
| **Exportar todos os dados da loja** | Código (B4) | — | **Sim**: os termos prometem que a loja leva os dados dela |
| **Teste em Android** de verdade (PWA, fotos, leitor pela câmera) | Dono testa; código corrige | Grátis | **Sim** |
| **Testes de impressora e leitor** (etiqueta A4 6180 e térmica 50 × 30 mm, recibo 80 mm, leitor de código de barras) | Dono testa; código corrige | Grátis, com os aparelhos | Não: pode entrar no beta como "em teste" |
| **Regras do beta**: quanto dura, quantas lojas, o que acontece no fim (vira pago, preço de quem testou, em quantos dias os dados são apagados se a loja não seguir) | Dono decide; o texto vai para os termos (B1) | — | **Sim**: sem elas não dá para fechar os termos |

## Regras do beta decididas (09/12/2026, já nos termos)

- Duração: 3 meses desde a criação da conta da loja, prorrogáveis com aviso.
- Lojas: número limitado, por convite (o dono pensa em umas 10).
- No fim: a loja escolhe se continua; ninguém é cobrado sem aceitar antes;
  quem testou ganha desconto vitalício.
- Dados: 30 dias para exportar depois do fim da conta, depois são apagados.
  Registros de acesso: 6 meses.
- Foro: Valinhos (SP).
- Ainda "A definir" nos termos: empresa e CNPJ (o dono abre a empresa
  quando tiver clientes), e-mail de contato, encarregado de dados,
  fornecedor de e-mail (SMTP) e valor máximo da responsabilidade (com o
  advogado). Quando chegarem, troque o texto e a `VERSAO_TERMOS`.

## Perguntas para o dono antes do B1 (histórico)

- Duração do beta e se há data para acabar.
- No fim: a loja vira pagante automaticamente ou precisa escolher? Tem
  desconto para quem testou?
- Prazo para apagar os dados de quem não seguir (sugestão: 30 dias depois do
  fim, com aviso antes, para dar tempo de exportar).
- Nome da empresa (razão social e CNPJ) que vai assinar os termos como
  fornecedora do sistema.
