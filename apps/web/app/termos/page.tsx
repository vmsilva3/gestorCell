import type { Metadata } from 'next';
import Link from 'next/link';
import { ADefinir, DocumentoLegal } from '@/components/DocumentoLegal.tsx';

// Rascunho para revisão jurídica (B1). Mudou o texto? Troque VERSAO_TERMOS em
// lib/termos/regras.ts: quem aceitou a versão anterior aceita de novo.
export const metadata: Metadata = { title: 'Termos de uso · GestorCell' };

export default function Termos() {
  return (
    <DocumentoLegal
      titulo="Termos de uso"
      resumo="As regras para usar o sistema na sua loja. Ao criar a conta, você aceita estes termos em nome da loja."
      outro={{ href: '/privacidade', rotulo: 'Política de privacidade' }}
    >
      <h2>1. Quem fornece o sistema</h2>
      <p>
        O GestorCell é um sistema de gestão para lojas de celular (estoque por IMEI, vendas com troca, assistência
        técnica, financeiro e relatórios), usado pela internet. Ele é fornecido por{' '}
        <ADefinir>razão social, CNPJ e endereço da empresa fornecedora (a empresa ainda será aberta)</ADefinir>, chamada aqui de “fornecedora”.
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

      <h2>4. Fase de testes (beta)</h2>
      <p>
        Enquanto o sistema estiver em fase de testes, o uso é gratuito e algumas funções ainda podem mudar ou ter
        falhas. Confira os valores importantes (preço, troco, taxas) antes de fechar com o cliente.
      </p>
      <ul>
        <li>
          <strong>Duração:</strong> 3 meses a partir da criação da conta da loja. A fornecedora pode prorrogar esse
          prazo, avisando dentro do sistema.
        </li>
        <li><strong>Quem participa:</strong> um número limitado de lojas, por convite da fornecedora.</li>
        <li>
          <strong>No fim do beta:</strong> a loja escolhe se quer continuar com o plano pago. Nenhuma loja é cobrada
          sem antes aceitar o plano e o preço. Quem participou do beta e decidir continuar ganha um{' '}
          <strong>desconto vitalício</strong> no plano, enquanto mantiver a conta ativa.
        </li>
        <li>
          Se a loja não quiser continuar, a conta é encerrada e os dados seguem a regra do item 10 (prazo para
          exportar e depois a exclusão).
        </li>
      </ul>
      <p>Avisaremos com antecedência, dentro do sistema e por e-mail, antes do fim do beta e antes de qualquer cobrança.</p>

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
        A loja pode parar de usar o sistema quando quiser, pedindo ao suporte. Depois do fim da conta (ou do beta,
        se a loja não seguir), os dados ficam disponíveis para exportar por{' '}
        <strong>30 dias</strong>, com aviso antes de apagar, e depois são apagados. As cópias de
        segurança antigas expiram sozinhas em até 365 dias.
      </p>

      <h2>11. Limites de responsabilidade</h2>
      <p>
        A fornecedora responde pelos danos que causar, nos limites da lei. Não responde por decisões da loja tomadas a
        partir dos dados que ela mesma cadastrou, nem por falhas da internet, do aparelho ou da impressora da loja.{' '}
        <ADefinir>valor máximo da responsabilidade, a ser escrito com o advogado (sugestão: o valor pago pela loja nos últimos 12 meses; no beta gratuito, só o que a lei obrigar)</ADefinir>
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
        <ADefinir>e-mail de contato (e-mail próprio da empresa, a criar)</ADefinir>.
      </p>
    </DocumentoLegal>
  );
}
