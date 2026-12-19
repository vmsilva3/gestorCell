import type { Metadata } from 'next';
import Link from 'next/link';
import { DocumentoLegal } from '@/components/DocumentoLegal.tsx';
import { enderecoCompleto } from '@/lib/site/endereco.ts';

// Texto final, decidido pelo dono do produto (sem advogado). Mudou o texto? Troque VERSAO_TERMOS em
// lib/termos/regras.ts: quem aceitou a versão anterior aceita de novo.
export const metadata: Metadata = {
  title: 'Termos de uso · Givtec',
  description: 'Termos de uso do Givtec, sistema para loja de celular: teste grátis, assinatura, cancelamento e responsabilidades.',
  alternates: { canonical: enderecoCompleto('/termos') },
};

export default function Termos() {
  return (
    <DocumentoLegal
      titulo="Termos de uso"
      resumo="As regras para usar o sistema na sua loja. Ao criar a conta, você aceita estes termos em nome da loja."
      outro={{ href: '/privacidade', rotulo: 'Política de privacidade' }}
    >
      <h2>1. Quem fornece o sistema</h2>
      <p>
        O Givtec é um sistema de gestão para lojas de celular (estoque por IMEI, vendas com troca, assistência
        técnica, financeiro e relatórios), usado pela internet. Ele é fornecido por <strong>GIVION Technology &amp; Innovation</strong> (<a href="https://www.giviontech.com.br/" target="_blank" rel="noopener noreferrer">giviontech.com.br</a>),
        chamada aqui de “fornecedora”.
        O nome comercial do sistema pode mudar; estes termos continuam valendo.
      </p>

      <h2>2. Quem pode usar</h2>
      <p>
        O sistema é para lojas (pessoa jurídica ou MEI). Quem cria a conta precisa ter 18 anos ou mais e poder
        representar a loja. Essa pessoa vira o <strong>dono da conta</strong>: convida a equipe, escolhe o que cada
        perfil pode fazer e responde pelo uso da conta.
      </p>

      <h2>3. Conta, senha e equipe</h2>
      <ul>
        <li>Cada pessoa usa o próprio acesso. Não compartilhe senha.</li>
        <li>O dono da conta cuida de quem tem acesso e remove quem sai da loja.</li>
        <li>Se suspeitar de acesso indevido, troque a senha e avise o suporte.</li>
      </ul>

      <h2>4. Plano, teste grátis e pagamento</h2>
      <p>
        O sistema tem um plano só, com todas as funções e equipe sem limite de pessoas. Confira os valores
        importantes (preço, troco, taxas) antes de fechar com o cliente.
      </p>
      <ul>
        <li>
          <strong>Teste grátis:</strong> 7 dias a partir da criação da conta da loja, com tudo liberado e sem
          cadastrar cartão. Nada é cobrado no teste.
        </li>
        <li>
          <strong>Preço:</strong> R$ 59,90 por mês (preço de loja parceira), mantido enquanto a assinatura da loja
          continuar ativa. O preço em vigor aparece em Configurações, Assinatura, antes de assinar.
        </li>
        <li>
          <strong>Como pagar:</strong> o dono da conta assina em Configurações, Assinatura, e cadastra o cartão na
          página de pagamento da Stripe, empresa que processa os pagamentos. O número do cartão vai direto para a
          Stripe; a fornecedora não o vê nem o guarda. A cobrança é mensal e automática no cartão, até a loja
          cancelar. Quem assina durante o teste só é cobrado quando o teste acaba (ou na hora, se faltarem menos de
          2 dias). O recibo de cada cobrança chega por e-mail.
        </li>
        <li>
          <strong>Teste acabou sem assinatura:</strong> a loja continua entrando, mas só para ver e exportar os
          dados, até assinar. Nada é apagado.
        </li>
        <li>
          <strong>Pagamento que não passa:</strong> o sistema avisa na tela e a Stripe tenta cobrar de novo. Se
          continuar sem pagamento por 15 dias, a loja passa a só ver e exportar até acertar o pagamento. Nada é
          apagado por atraso.
        </li>
        <li>
          <strong>Cancelar:</strong> o dono da conta cancela quando quiser, em Configurações, Assinatura, sem multa. O
          acesso completo continua até o fim do mês já pago; depois, a loja só vê e exporta.
        </li>
        <li>
          <strong>Devolução:</strong> não há devolução de valores já pagos: os 7 dias grátis servem para conhecer o
          sistema antes de pagar. Ao cancelar, o acesso completo continua até o fim do mês já pago.
        </li>
        <li>
          <strong>Mudança de preço:</strong> avisaremos dentro do sistema e por e-mail com pelo menos 30 dias de
          antecedência. A loja pode cancelar antes de o novo preço valer.
        </li>
        <li>
          <strong>Nota fiscal:</strong> enquanto a fornecedora não tiver CNPJ, não há nota fiscal; o recibo de cada
          cobrança chega por e-mail, enviado pela Stripe.
        </li>
      </ul>

      <h2>5. O que é responsabilidade da loja</h2>
      <ul>
        <li>Os dados que a loja cadastra (clientes, aparelhos, vendas, ordens de serviço) e a correção deles.</li>
        <li>
          Cumprir as leis da atividade: Código de Defesa do Consumidor, garantia, regras fiscais e a Lei Geral de
          Proteção de Dados (LGPD) com os clientes dela. A loja é a controladora dos dados dos clientes dela (veja a{' '}
          <Link href="/privacidade">Política de privacidade</Link>).
        </li>
        <li>
          Os termos de garantia, de troca e de entrada de OS que a loja imprime. O sistema traz modelos prontos como
          sugestão: revise e ajuste ao seu negócio.
        </li>
        <li>Ter o direito de usar as fotos e a logo que envia.</li>
      </ul>

      <h2>6. O que o sistema não faz</h2>
      <ul>
        <li>Ainda não emite nota fiscal (NFC-e, NF-e ou NFS-e).</li>
        <li>Não substitui contador nem advogado: cálculos de taxa e lucro dependem das taxas e custos que a loja informa.</li>
        <li>Não envia mensagens sozinho: os links de WhatsApp são abertos e enviados pela própria loja.</li>
      </ul>

      <h2>7. Funcionamento e cópias de segurança</h2>
      <p>
        Fazemos o possível para o sistema ficar no ar o tempo todo, mas pode haver paradas para manutenção ou por
        falha de fornecedores. Os dados têm cópia de segurança diária, criptografada, com teste de restauração todo mês.
      </p>

      <h2>8. Os dados da loja são da loja</h2>
      <p>
        A loja pode levar os dados dela quando quiser: o dono da conta exporta clientes, estoque, vendas, ordens de
        serviço e financeiro num arquivo só. A fornecedora usa esses dados só para prestar o serviço, como explica a
        Política de privacidade, e não os vende.
      </p>

      <h2>9. Uso não permitido</h2>
      <ul>
        <li>Cadastrar aparelho roubado, furtado ou de origem que a loja não consiga comprovar.</li>
        <li>Tentar acessar dados de outra loja, burlar a segurança ou sobrecarregar o sistema de propósito.</li>
        <li>Usar o sistema para qualquer atividade ilegal.</li>
      </ul>
      <p>Nesses casos, a conta pode ser suspensa, com aviso ao dono da conta sempre que possível.</p>

      <h2>10. Cancelamento e fim da conta</h2>
      <p>
        A loja pode cancelar a assinatura quando quiser (item 4) e pedir ao suporte o fim da conta. Depois do fim
        da conta, os dados ficam disponíveis para exportar por{' '}
        <strong>30 dias</strong>, com aviso antes de apagar, e depois são apagados. As cópias de
        segurança antigas expiram sozinhas em até 365 dias.
      </p>

      <h2>11. Limites de responsabilidade</h2>
      <p>
        A fornecedora responde pelos danos que causar, nos limites da lei. Não responde por decisões da loja tomadas a
        partir dos dados que ela mesma cadastrou, nem por falhas da internet, do aparelho ou da impressora da loja.
        Em qualquer caso, a responsabilidade da fornecedora fica limitada ao valor pago pela loja nos últimos 12
        meses, salvo o que a lei não permite limitar.
      </p>

      <h2>12. Mudanças nestes termos</h2>
      <p>
        Se estes termos mudarem, avisaremos dentro do sistema antes de a mudança valer, e o dono da conta precisará
        aceitar a nova versão para continuar usando. Cada aceite fica registrado com data e versão.
      </p>

      <h2>13. Lei e foro</h2>
      <p>
        Estes termos seguem as leis do Brasil. Fica escolhido o foro da comarca de Valinhos (SP) para
        resolver qualquer questão, salvo quando a lei disser outro.
      </p>

      <h2>14. Contato</h2>
      <p>
        Dúvidas, pedidos e suporte: pelo botão “Falar com o suporte” no Início do sistema (WhatsApp) ou pelo e-mail{' '}
        <a href="mailto:suporte.givion@gmail.com">suporte.givion@gmail.com</a>.
      </p>
    </DocumentoLegal>
  );
}
