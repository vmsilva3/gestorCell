import type { Metadata } from 'next';
import Link from 'next/link';
import { DocumentoLegal } from '@/components/DocumentoLegal.tsx';
import { enderecoCompleto } from '@/lib/site/endereco.ts';

// Texto final, decidido pelo dono do produto (sem advogado), segundo a LGPD (Lei 13.709/2018).
// Mudou o texto? Troque VERSAO_TERMOS em lib/termos/regras.ts.
export const metadata: Metadata = {
  title: 'Política de privacidade · Givtec',
  description: 'Como o Givtec, sistema para loja de celular, guarda e protege os dados da loja e dos clientes dela.',
  alternates: { canonical: enderecoCompleto('/privacidade') },
};

export default function Privacidade() {
  return (
    <DocumentoLegal
      titulo="Política de privacidade"
      resumo="Quais dados o sistema guarda, para quê, com quem e por quanto tempo, segundo a Lei Geral de Proteção de Dados (LGPD)."
      outro={{ href: '/termos', rotulo: 'Termos de uso' }}
    >
      <h2>1. Quem é quem (LGPD)</h2>
      <ul>
        <li>
          <strong>Dados dos clientes da loja</strong> (nome, CPF, WhatsApp, aparelhos, compras, ordens de serviço): a{' '}
          <strong>loja é a controladora</strong>, porque decide o que cadastrar e para quê. A fornecedora do sistema é{' '}
          <strong>operadora</strong>: trata esses dados só para prestar o serviço, conforme as instruções da loja.
        </li>
        <li>
          <strong>Dados da conta</strong> (dono e equipe da loja) e do uso do sistema: a fornecedora é a controladora.
        </li>
      </ul>
      <p>
        Fornecedora: <strong>GIVION Technology &amp; Innovation</strong> (<a href="https://www.giviontech.com.br/" target="_blank" rel="noopener noreferrer">giviontech.com.br</a>), que fornece o Givtec. A loja deve informar aos clientes dela como usa os dados
        deles (por exemplo, num aviso no balcão ou no recibo).
      </p>

      <h2>2. Quais dados guardamos</h2>
      <ul>
        <li><strong>Conta:</strong> nome, e-mail e perfil de cada pessoa da equipe. A senha é guardada cifrada pelo serviço de login; ninguém da fornecedora a vê.</li>
        <li><strong>Loja:</strong> nome, CNPJ, endereço, WhatsApp, logo, chave Pix e configurações.</li>
        <li><strong>O que a loja cadastra:</strong> clientes, aparelhos (IMEI e número de série), fotos, vendas, trocas, ordens de serviço, crediário e financeiro. A senha do aparelho deixada numa OS fica guardada com proteção extra.</li>
        <li><strong>Uso e segurança:</strong> quem fez o quê e quando (histórico e auditoria), endereço IP, navegador e registros de erro.</li>
        <li><strong>Assinatura:</strong> situação do plano, datas do teste e dos pagamentos e os avisos que a empresa de pagamento manda sobre eles. O número do cartão nunca chega até nós.</li>
        <li><strong>Aceite destes documentos:</strong> data, versão, IP e navegador de quem aceitou.</li>
      </ul>

      <h2>3. Para que usamos e com que base legal</h2>
      <ul>
        <li>Prestar o serviço contratado pela loja: execução de contrato (art. 7º, V).</li>
        <li>Segurança, prevenção de fraude e melhoria do sistema: legítimo interesse (art. 7º, IX).</li>
        <li>Guardar registros exigidos por lei, como os de acesso: obrigação legal (art. 7º, II).</li>
        <li>Defender direitos em processo, se preciso: exercício regular de direitos (art. 7º, VI).</li>
      </ul>
      <p>Não vendemos dados, não usamos os dados dos clientes da loja para publicidade e não os compartilhamos com outras lojas.</p>

      <h2>4. Com quem compartilhamos</h2>
      <p>Só com os fornecedores necessários para o sistema funcionar, com contrato e proteção adequados:</p>
      <ul>
        <li><strong>Banco de dados e login:</strong> guardam os dados da loja, as fotos e os acessos, com servidores no Brasil.</li>
        <li><strong>Hospedagem:</strong> processa os acessos ao sistema.</li>
        <li><strong>Pagamento da assinatura:</strong> processa o cartão. O cartão é digitado direto na página da empresa de pagamento; a fornecedora não vê nem guarda o número.</li>
        <li><strong>Envio de e-mails:</strong> confirmação de conta, convites e recuperação de senha.</li>
        <li><strong>Cópias de segurança:</strong> guardadas sempre criptografadas.</li>
      </ul>
      <p>Alguns desses fornecedores podem guardar ou processar dados fora do Brasil.</p>
      <p>
        Quando há transferência para fora do Brasil, ela segue o art. 33 da LGPD. Também podemos entregar dados a
        autoridades quando a lei ou uma ordem judicial exigir.
      </p>

      <h2>5. Por quanto tempo</h2>
      <ul>
        <li>Enquanto a conta da loja existir.</li>
        <li>Depois do fim da conta, por 30 dias para a loja exportar, com aviso antes; depois, os dados são apagados.</li>
        <li>As cópias de segurança expiram sozinhas: as diárias em 30 dias, as semanais em 90 e as mensais em até 365.</li>
        <li>Registros de acesso (IP, data e hora): 6 meses, em ambiente controlado e seguro, como pede o Marco Civil da Internet (art. 15).</li>
      </ul>

      <h2>6. Como protegemos</h2>
      <ul>
        <li>Cada loja só enxerga os próprios dados: o banco separa as lojas em todas as consultas.</li>
        <li>Conexão cifrada (HTTPS), fotos em armazenamento privado e cópias de segurança criptografadas.</li>
        <li>Perfis com permissões: cada pessoa da equipe vê e faz só o que o dono liberou.</li>
        <li>Histórico de ações que não pode ser alterado nem apagado.</li>
      </ul>

      <h2>7. Seus direitos</h2>
      <p>
        Pela LGPD (art. 18), você pode pedir: confirmação de que tratamos seus dados, acesso, correção, anonimização
        ou eliminação do que for desnecessário, portabilidade, informação sobre com quem compartilhamos e revogação
        do consentimento, quando ele for a base.
      </p>
      <ul>
        <li><strong>Pessoas da equipe e donos de conta:</strong> peçam à fornecedora pelo contato abaixo.</li>
        <li><strong>Clientes de uma loja:</strong> peçam à própria loja, que é a controladora. A fornecedora ajuda a loja a atender.</li>
      </ul>

      <h2>8. Incidentes de segurança</h2>
      <p>
        Se acontecer um incidente que possa causar risco ou dano relevante, avisaremos as lojas afetadas e a Autoridade
        Nacional de Proteção de Dados (ANPD), como pede a lei, dizendo o que aconteceu e o que foi feito.
      </p>

      <h2>9. Cookies</h2>
      <p>
        Usamos só o necessário para o login funcionar (cookie de sessão) e para lembrar escolhas no seu aparelho, como
        ocultar valores. Não usamos cookies de publicidade nem de rastreamento.
      </p>

      <h2>10. Encarregado (DPO) e contato</h2>
      <p>
        O encarregado pelo tratamento de dados pode ser contatado pelo e-mail{' '}
        <a href="mailto:suporte.givion@gmail.com">suporte.givion@gmail.com</a>. Dúvidas e pedidos também pelo
        botão “Falar com o suporte” no Início do sistema.
      </p>

      <h2>11. Mudanças nesta política</h2>
      <p>
        Se esta política mudar, avisaremos dentro do sistema antes de a mudança valer, e o dono da conta aceitará a
        nova versão. Veja também os <Link href="/termos">Termos de uso</Link>.
      </p>
    </DocumentoLegal>
  );
}
