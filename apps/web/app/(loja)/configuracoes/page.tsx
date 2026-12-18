import type { Metadata } from 'next';
import Link from 'next/link';
import { formatarCnpj, hojeNoFuso, maximoNomeItem, pode, PERMISSOES, ROTULO_LISTA, ROTULO_USO_CHECKLIST, TIPOS_LISTA, USOS_CHECKLIST, type Permissao } from '@gestorcell/core';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { lerConfiguracoes } from '@/lib/configuracoes/dados.ts';
import { abasVisiveis, escolherAba, NUMERACOES, PERMISSOES_SENSIVEIS } from '@/lib/configuracoes/regras.ts';
import { listarMaquininhas } from '@/lib/maquininhas/dados.ts';
import { perfilQueUso } from '@/lib/perfis/dados.ts';
import { motivoParaNaoEditarPerfil } from '@/lib/perfis/regras.ts';
import { FormularioPerfil } from './FormularioPerfil.tsx';
import { PainelMaquininhas } from './maquininhas/PainelMaquininhas.tsx';
import { comEmpresa } from '@/lib/db/index.ts';
import { podeExportarTudo } from '@/lib/exportar/regras.ts';
import { lerListas } from '@/lib/listas/dados.ts';
import { adicionarFornecedorAcao, definirAtivoFornecedorAcao } from '@/lib/fornecedores/acoes.ts';
import { LISTAS_FORNECEDOR, lerFornecedores, ROTULO_FORNECEDOR } from '@/lib/fornecedores/dados.ts';
import { ApagarExemplos, AvisoExemplos, CarregarExemplos } from '@/components/DadosExemplo.tsx';
import { DispensarPasso } from '@/components/DispensarPasso.tsx';
import { lerDadosInicio } from '@/lib/inicio/dados.ts';
import { passosPrimeiroAcesso } from '@/lib/inicio/passos.ts';
import { contarExemplos } from '@/lib/exemplos/dados.ts';
import { resumoExemplos, totalExemplos } from '@/lib/exemplos/regras.ts';
import { configVenda } from '@/lib/vendas/dados.ts';
import { garantiaReparoPadrao } from '@/lib/os/entrega.ts';
import { configPix } from '@/lib/os/sinal.ts';
import { linkAvaliacao } from '@/lib/clientes/dados.ts';
import { ConfigAvaliacao } from '../clientes/Formularios.tsx';
import { ConfigPix } from './ConfigPix.tsx';
import { ConfigWhatsappDono } from './ConfigWhatsappDono.tsx';
import { whatsappDono } from '@/lib/caixa/painel.ts';
import { ConfigVenda } from './ConfigVenda.tsx';
import { ConfigRecibo } from './ConfigRecibo.tsx';
import { configRecibo } from '@/lib/recibo/dados.ts';
import { ListaEditavel } from './Listas.tsx';
import { ChecklistEditavel, FormularioMargens } from './ConfigChecklist.tsx';
import { checklistsDaLoja, lerMargensAlvo } from '@/lib/checklist/dados.ts';
import { FormularioDadosLoja, FormularioNumeracao } from './Formularios.tsx';
import { PainelLogo } from '../estoque/etiquetas/PainelLogo.tsx';
import { caminhoDaLogo } from '@/lib/etiquetas/modelos.ts';
import { linkDaLogo } from '@/lib/etiquetas/logo.ts';
import { linkSuporte } from '@/lib/suporte/regras.ts';
import { lerAssinatura } from '@/lib/cobranca/dados.ts';
import { PRECO, recadoDaVolta, telaAssinatura } from '@/lib/cobranca/tela.ts';
import { BotaoDaAssinatura } from './PainelAssinatura.tsx';

export const metadata: Metadata = { title: 'Configurações · Givtec' };

export default async function Configuracoes({ searchParams }: { searchParams: Promise<{ exemplos?: string; aba?: string; perfil?: string; novo?: string; editar?: string; salvo?: string; assinatura?: string }> }) {
  const s = await exigirPermissaoTela('config.loja');
  const [c, listas, exemplos, cfgVenda, cfgRecibo, garantiaReparo, cfgPix, inicio, avaliacao, maquininhas, meuPerfil, zapDono, checklists, margens, fornecedores] = await comEmpresa(contexto(s), async (tx) => [await lerConfiguracoes(tx), await lerListas(tx), await contarExemplos(tx), await configVenda(tx), await configRecibo(tx), await garantiaReparoPadrao(tx), await configPix(tx), await lerDadosInicio(tx), await linkAvaliacao(tx), await listarMaquininhas(tx), await perfilQueUso(tx, { empresaId: s.empresaId, usuarioId: s.usuarioId, permissoes: s.permissoes }), await whatsappDono(tx), await checklistsDaLoja(tx), await lerMargensAlvo(tx), await lerFornecedores(tx)] as const);
  const dispensados = passosPrimeiroAcesso(inicio).filter((p) => p.dispensado);
  const verPerfis = pode(s.permissoes, 'config.usuarios');
  const verAssinatura = pode(s.permissoes, 'config.assinatura');
  const { exemplos: avisoExemplos, aba: abaPedida, perfil: perfilPedido, novo, editar, salvo, assinatura: volta } = await searchParams;
  const aba = escolherAba(abaPedida, verPerfis, verAssinatura);
  const assinatura = aba === 'assinatura' ? telaAssinatura(await comEmpresa(contexto(s), lerAssinatura), hojeNoFuso()) : null;
  const recado = aba === 'assinatura' ? recadoDaVolta(volta) : null;
  const logo = aba === 'loja' ? await linkDaLogo(await comEmpresa(contexto(s), caminhoDaLogo)) : null;
  const todas = Object.keys(PERMISSOES) as Permissao[];
  const sensiveis = new Set<Permissao>(PERMISSOES_SENSIVEIS);
  const perfil = c.perfis.find((p) => p.id === perfilPedido) ?? c.perfis[0];
  const motivoPerfil = perfil ? motivoParaNaoEditarPerfil({ permissoes: s.permissoes, perfilId: meuPerfil }, perfil) : null;
  const criando = novo === '1';
  const editando = !criando && editar === '1' && perfil && !motivoPerfil;
  const suporte = linkSuporte(process.env.SUPORTE_WHATSAPP, { loja: s.empresaNome, usuario: s.usuarioNome });

  return (
    <div className="pagina">
      <header className="cabecalho-pagina">
        <h1>Configurações</h1>
        <p className="discreto">Tudo já vem pronto; mude só o que for diferente na sua loja.</p>
      </header>

      <nav className="abas-clientes" aria-label="Seções das configurações">
        {abasVisiveis(verPerfis, verAssinatura).map((a) => (
          <Link key={a.chave} href={`/configuracoes?aba=${a.chave}`} className="aba-clientes" aria-current={a.chave === aba ? 'page' : undefined}>{a.rotulo}</Link>
        ))}
      </nav>

      {aba === 'permissoes' && verPerfis ? (
        <>
          <div className="colunas colunas-perfis">
            <section className="painel lista-perfis" aria-labelledby="t-perfis">
              <h2 id="t-perfis">Perfis</h2>
              <ul>
                {c.perfis.map((p) => (
                  <li key={p.id}>
                    <Link href={`/configuracoes?aba=permissoes&perfil=${p.id}`} className="perfil-opcao" aria-current={p.id === perfil?.id ? 'true' : undefined}>
                      {p.nome} <span className="discreto">· {p.usuarios} {p.usuarios === 1 ? 'usuário' : 'usuários'}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              <Link href="/configuracoes?aba=permissoes&novo=1" className="botao-novo-perfil" aria-current={criando ? 'true' : undefined}>+ Novo perfil</Link>
              <Link href="/configuracoes/equipe" className="botao-neutro botao-pequeno">Gerenciar equipe</Link>
            </section>

            {criando ? (
              <section className="painel perfil-detalhe" aria-labelledby="t-perfil-novo">
                <h2 id="t-perfil-novo">Novo perfil</h2>
                <p className="discreto">Marque o que as pessoas deste perfil podem fazer. Você só pode dar permissões que também tem.</p>
                <FormularioPerfil nome="" marcadas={[]} minhas={s.permissoes} sensiveis={PERMISSOES_SENSIVEIS} />
              </section>
            ) : editando && perfil ? (
              <section className="painel perfil-detalhe" aria-labelledby="t-perfil-editar">
                <h2 id="t-perfil-editar">Editar perfil: {perfil.nome}</h2>
                <p className="discreto">Vale na hora para as {perfil.usuarios} {perfil.usuarios === 1 ? 'pessoa' : 'pessoas'} com este perfil.</p>
                <FormularioPerfil id={perfil.id} nome={perfil.nome} marcadas={perfil.permissoes} minhas={s.permissoes} sensiveis={PERMISSOES_SENSIVEIS} />
              </section>
            ) : perfil ? (
              <section className="painel perfil-detalhe" aria-labelledby="t-perfil-atual">
                <div className="cabecalho-com-acoes">
                  <h2 id="t-perfil-atual">Perfil: {perfil.nome}</h2>
                  {motivoPerfil ? null : <Link href={`/configuracoes?aba=permissoes&perfil=${perfil.id}&editar=1`} className="botao-neutro botao-pequeno">Editar permissões</Link>}
                </div>
                {salvo ? <p className="aviso-ok" role="status">{salvo === 'criado' ? 'Perfil criado.' : 'Perfil salvo.'}</p> : null}
                <p className="discreto">O que este perfil pode fazer. O servidor confere a permissão em toda ação.</p>
                {motivoPerfil ? <p className="ajuda">{motivoPerfil}</p> : null}
                <ul className="permissoes-perfil">
                  {todas.filter((k) => !sensiveis.has(k)).map((k) => (
                    <li key={k}><span>{PERMISSOES[k]}</span>{pode(perfil.permissoes, k) ? <span className="sim">Sim</span> : <span className="discreto">Não</span>}</li>
                  ))}
                </ul>
                <h3>Permissões sensíveis</h3>
                <ul className="permissoes-perfil">
                  {todas.filter((k) => sensiveis.has(k)).map((k) => (
                    <li key={k}><span>{PERMISSOES[k]}</span>{pode(perfil.permissoes, k) ? <span className="selo-permitido">Permitido</span> : <span className="selo-bloqueado">Bloqueado</span>}</li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>

          <section className="painel" aria-labelledby="t-perfis-todos">
            <h2 id="t-perfis-todos">Perfis de acesso</h2>
            <details>
              <summary className="link-acao">Comparar todos os perfis</summary>
              <div className="tabela-rolavel">
                <table className="tabela tabela-perfis">
                  <thead>
                    <tr>
                      <th scope="col">Permissão</th>
                      {c.perfis.map((p) => <th key={p.id} scope="col" className="centro-tabela">{p.nome}<br /><span className="discreto numero">{p.usuarios} {p.usuarios === 1 ? 'pessoa' : 'pessoas'}</span></th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {todas.map((k) => (
                      <tr key={k}>
                        <th scope="row" className="rotulo-permissao">{PERMISSOES[k]}</th>
                        {c.perfis.map((p) => (
                          <td key={p.id} className="centro-tabela" data-rotulo={p.nome}>
                            {pode(p.permissoes, k) ? <span className="sim">Sim</span> : <span className="discreto">Não</span>}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </section>
        </>
      ) : null}

      {aba === 'maquininhas' ? (
        <>
          <p className="discreto">As taxas entram no lucro de cada venda, na calculadora de cobrança e no PDV.</p>
          <PainelMaquininhas lista={maquininhas} />
        </>
      ) : null}

      {aba === 'garantia' ? (
        <>
          <section className="painel" aria-labelledby="t-garantia">
            <h2 id="t-garantia">Garantia e desconto</h2>
            <p className="discreto">Dias de garantia da loja por condição (contam do dia da venda) e o desconto que o vendedor pode dar sozinho.</p>
            <ConfigVenda config={cfgVenda} garantiaReparo={garantiaReparo} />
          </section>

          <section className="painel" aria-labelledby="t-recibo-cfg">
            <h2 id="t-recibo-cfg">Recibo e termo de garantia</h2>
            <p className="discreto">O que sai no recibo impresso e no link que vai para o cliente.</p>
            <ConfigRecibo config={cfgRecibo} />
          </section>
        </>
      ) : null}

      {aba === 'checklist' ? (
        <>
          <p className="discreto">O que a loja confere no aparelho que recebe. Item desligado some das telas novas; trocas e OS antigas continuam mostrando o que foi conferido.</p>
          {USOS_CHECKLIST.map((u) => (
            <ChecklistEditavel key={u} uso={u} titulo={ROTULO_USO_CHECKLIST[u].titulo} ajuda={ROTULO_USO_CHECKLIST[u].ajuda} itens={checklists[u]} />
          ))}
        </>
      ) : null}

      {aba === 'margens' ? (
        <section className="painel" aria-labelledby="t-margens">
          <h2 id="t-margens">Margens-alvo por categoria</h2>
          <p className="discreto">Quanto a loja quer ganhar sobre o preço de venda. A entrada de aparelhos sugere o preço por elas, e a ficha avisa quando o preço fica abaixo (só para quem vê custo e lucro).</p>
          <FormularioMargens margens={margens} />
        </section>
      ) : null}

      {aba === 'listas' ? (
        <>
          <section className="painel" aria-labelledby="t-numeracao">
            <h2 id="t-numeracao">Numeração inicial</h2>
            <div className="tabela-rolavel">
              <table className="tabela tabela-numeracao">
                <thead>
                  <tr><th scope="col">Documento</th><th scope="col">Próximo número</th><th scope="col">Começar a partir de</th></tr>
                </thead>
                <tbody>
                  {NUMERACOES.map((n) => (
                    <FormularioNumeracao key={n.chave} chave={n.chave} rotulo={n.rotulo} prefixo={n.prefixo} proximo={c.numeracao[n.chave]} />
                  ))}
                </tbody>
              </table>
            </div>
            <p className="aviso-info">Quem vem de outro sistema continua a mesma sequência. O número só pode aumentar; registros antigos não mudam.</p>
          </section>

          <p className="discreto">Listas: opções que aparecem nas telas. Desativar esconde das telas novas e mantém o histórico.</p>
          <div className="grade-listas">
            {LISTAS_FORNECEDOR.map((l) => (
              <ListaEditavel key={l} tipo={l} titulo={ROTULO_FORNECEDOR[l].titulo} ajuda={ROTULO_FORNECEDOR[l].ajuda} itens={fornecedores[l]} maximo={160}
                adicionar={adicionarFornecedorAcao} definirAtivo={definirAtivoFornecedorAcao} />
            ))}
            {TIPOS_LISTA.map((t) => (
              <ListaEditavel key={t} tipo={t} titulo={ROTULO_LISTA[t].titulo} ajuda={ROTULO_LISTA[t].ajuda} itens={listas[t]} maximo={maximoNomeItem(t)} />
            ))}
          </div>

          <section className="painel" aria-labelledby="t-exemplos">
            <h2 id="t-exemplos">Dados de exemplo</h2>
            <AvisoExemplos aviso={avisoExemplos} />
            {totalExemplos(exemplos) > 0 ? (
              <>
                <p className="discreto">A loja tem {resumoExemplos(exemplos)}.</p>
                <ApagarExemplos idPrefixo="config-exemplos" voltar="configuracoes" vendasDeTeste={exemplos.vendasDeTeste} />
              </>
            ) : (
              <>
                <p className="discreto">Sem dados de exemplo. Para mostrar o sistema a alguém, carregue aparelhos, acessórios e clientes fictícios; depois apague tudo num clique.</p>
                <CarregarExemplos />
              </>
            )}
          </section>
        </>
      ) : null}

      {aba === 'loja' ? (
        <>
          <section className="painel" aria-labelledby="t-dados">
            <h2 id="t-dados">Dados da loja</h2>
            <p className="discreto">Aparecem no recibo, nos termos e no orçamento. A logo também vai nas etiquetas.</p>
            <FormularioDadosLoja nome={c.empresa.nome} cnpj={c.empresa.cnpj ? formatarCnpj(c.empresa.cnpj) : ''} />
            <PainelLogo logo={logo} podeEditar />
          </section>

          <section className="painel" aria-labelledby="t-pix-cfg">
            <h2 id="t-pix-cfg">Pix e sinal da assistência</h2>
            <p className="discreto">Com sinal configurado, o link do orçamento mostra o valor do sinal e o Pix copia e cola para o cliente pagar.</p>
            <ConfigPix config={cfgPix} />
          </section>

          <section className="painel" aria-labelledby="t-resumo-caixa">
            <h2 id="t-resumo-caixa">Resumo do caixa</h2>
            <p className="discreto">Ao fechar o caixa, o resumo do dia (vendas, conferência e diferença) abre no WhatsApp deste número.</p>
            <ConfigWhatsappDono numero={zapDono} />
          </section>

          <section className="painel" aria-labelledby="t-posvenda-cfg">
            <h2 id="t-posvenda-cfg">Pós-venda</h2>
            <p className="discreto">A mensagem de 15 dias pede ao cliente uma avaliação da loja no Google.</p>
            <ConfigAvaliacao link={avaliacao} />
          </section>

          {podeExportarTudo(s.permissoes) ? (
            <section className="painel" aria-labelledby="t-exportar">
              <h2 id="t-exportar">Exportar dados da loja</h2>
              <p className="discreto">Um arquivo .zip com uma planilha por assunto: clientes e fornecedores, aparelhos, produtos, serviços, vendas, ordens de serviço e financeiro. Abre no Excel. As fotos não vão no arquivo.</p>
              <p className="discreto">O arquivo tem dados pessoais dos seus clientes, como CPF e WhatsApp. Guarde com cuidado e não compartilhe.</p>
              <div className="acoes-pronto">
                <a href="/configuracoes/exportar" className="botao-neutro" download>Baixar todos os dados (.zip)</a>
              </div>
            </section>
          ) : null}

          {dispensados.length ? (
            <section className="painel" aria-labelledby="t-dispensados">
              <h2 id="t-dispensados">Passos dispensados</h2>
              <details>
                <summary className="link-acao">Mostrar passos dispensados ({dispensados.length})</summary>
                <p className="discreto">Passos do "Começar a usar" que a loja marcou que não usa. Ao desfazer, o passo volta para o Início.</p>
                <ul className="passos-dispensados">
                  {dispensados.map((p) => (
                    <li key={p.chave}><span>{p.titulo} <span className="discreto">· {p.dispensar}</span></span><DispensarPasso passo={p.chave} dispensar={false} texto="Desfazer" rotulo={`Desfazer: ${p.titulo}`} /></li>
                  ))}
                </ul>
              </details>
            </section>
          ) : null}
        </>
      ) : null}
      {assinatura ? (
        <div className="colunas">
          <section className="painel painel-largo painel-assinatura" aria-labelledby="t-assinatura">
            {recado ? <p className={recado.tom === 'ok' ? 'aviso-ok' : 'aviso'} role="status">{recado.texto}</p> : null}
            <span className={`selo-assinatura selo-assinatura-${assinatura.selo.tom}`}>{assinatura.selo.texto}</span>
            <h2 id="t-assinatura">{assinatura.titulo}</h2>
            {assinatura.aviso ? <p className={assinatura.aviso.tom === 'erro' ? 'aviso-erro' : 'aviso-atencao'}>{assinatura.aviso.texto}</p> : null}
            {assinatura.texto ? <p>{assinatura.texto}</p> : null}
            {assinatura.preco ? (
              <p className="preco-assinatura"><strong className="numero">{PRECO}</strong> <span className="discreto">por mês · plano Givtec completo</span></p>
            ) : null}
            {assinatura.botao ? <BotaoDaAssinatura botao={assinatura.botao} /> : null}
          </section>
          <section className="painel" aria-labelledby="t-duvidas-assinatura">
            <h2 id="t-duvidas-assinatura">Dúvidas</h2>
            <dl className="duvidas-assinatura">
              <dt>Quanto custa?</dt>
              <dd>{PRECO} por mês, sem fidelidade. É o preço de loja parceira: fica o mesmo enquanto a assinatura estiver ativa.</dd>
              <dt>Como eu pago?</dt>
              <dd>No cartão de crédito, cobrado todo mês. O pagamento é feito na página segura da Stripe; o Givtec não guarda o número do cartão.</dd>
              <dt>Posso cancelar?</dt>
              <dd>Quando quiser, em &quot;Gerenciar pagamento&quot;. A loja continua liberada até o fim do mês já pago.</dd>
              <dt>E se o pagamento não passar?</dt>
              <dd>Avisamos aqui e a Stripe tenta de novo. Depois de 15 dias sem pagamento, a loja fica só para ver e exportar até acertar. Nada é apagado.</dd>
            </dl>
          </section>
        </div>
      ) : null}
      {suporte ? (
        <section className="painel" aria-labelledby="t-suporte">
          <h2 id="t-suporte">Precisa de ajuda?</h2>
          <p className="discreto">Fale com o suporte do Givtec pelo WhatsApp. A mensagem já vai com o nome da loja e o seu.</p>
          <div className="acoes-pronto">
            <a href={suporte} target="_blank" rel="noopener noreferrer" className="botao-neutro">Falar com o suporte</a>
          </div>
        </section>
      ) : null}
      <p className="links-legais"><Link href="/termos">Termos de uso</Link> · <Link href="/privacidade">Política de privacidade</Link></p>
    </div>
  );
}
