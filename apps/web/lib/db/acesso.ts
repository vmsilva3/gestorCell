import type { TransactionSql } from 'postgres';
import { ErroDominio, mascararCpf, perfisParaCadastro, type ResumoOrcamentoVenda, type SituacaoAssinatura, type StatusOrcamentoVenda } from '@gestorcell/core';
import type { Cliente } from './conexao.ts';
import { traduzirErroBanco } from './erros.ts';

/** Quem está agindo. Vem sempre da sessão conferida no servidor, nunca do navegador. */
/** Recibo como a função recibo_publico devolve (sem custo nem dados internos). */
export interface ReciboPublico {
  loja: { nome: string; cnpj: string | null; endereco: string | null; whatsapp: string | null; termo: string | null };
  numero: number;
  status: string;
  quando: string;
  cliente: string | null;
  cliente_documento: string | null;
  vendedor: string | null;
  subtotal: number;
  desconto: number;
  total: number;
  itens: { descricao: string; quantidade: number; preco: number; desconto: number; total: number; garantia: string | null }[];
  pagamentos: { forma: 'dinheiro' | 'pix' | 'debito' | 'credito' | 'troca' | 'sinal'; valor: number; parcelas: number }[];
  trocas: { descricao: string; identificacao: string; valor: number }[];
}

/** OS como a função os_publica devolve (sem senha nem dados internos). */
export interface OsPublica {
  loja: { nome: string; cnpj: string | null; endereco: string | null; whatsapp: string | null; dias_retirada: number };
  numero: number;
  tipo: 'nova' | 'garantia';
  status: 'orcamento' | 'aguardando_aprovacao' | 'aguardando_peca' | 'em_reparo' | 'pronto' | 'entregue' | 'sem_conserto' | 'cancelada';
  quando: string;
  cliente: string;
  aparelho: string;
  imei: string | null;
  serial: string | null;
  defeitos: string[];
  relato: string | null;
  checklist: Record<string, string>;
  acessorios: string | null;
  risco: string | null;
  previsao: string | null;
  tem_senha: boolean;
  historico: { status: OsPublica['status']; quando: string }[];
  /** Só depois de enviado ao cliente. */
  orcamento?: OrcamentoPublico | null;
  entrega?: EntregaPublica | null;
  sinal?: { valor: number; forma: 'dinheiro' | 'pix'; quando: string } | null;
  /** Chave Pix da loja, só quando a loja pede sinal. */
  pix?: { chave: string; nome: string; cidade: string; sinal_bps: number } | null;
  /** Nomes dos itens próprios do checklist da OS (chave → nome). */
  checklist_proprios?: Record<string, string>;
}

/** Orçamento de venda como a função orcamento_publico devolve (só o resumo montado no servidor). */
export interface OrcamentoVendaPublico {
  loja: { nome: string; whatsapp: string | null; endereco: string | null };
  numero: number;
  status: StatusOrcamentoVenda;
  validade: string;
  vencido: boolean;
  cliente: string | null;
  resumo: ResumoOrcamentoVenda;
}

export interface EntregaPublica {
  quando: string;
  laudo: string | null;
  garantia_dias: number;
  garantia_fim: string | null;
  venda_numero: number | null;
  total: number | null;
}

export interface OrcamentoPublico {
  itens: { descricao: string; tipo: 'servico' | 'peca'; quantidade: number; preco_unitario: number; total: number }[];
  total: number | null;
  enviado_em: string | null;
  aprovado_em: string | null;
  recusado_em: string | null;
}

export interface ContextoBanco {
  empresaId: string;
  usuarioId: string;
}

export type Transacao = TransactionSql;

/** Loja nova espera a aprovação de quem administra o Givtec (0055). */
export type SituacaoLoja = 'aguardando' | 'liberada' | 'recusada';

/** Loja para quem administra (nova, esperando ou recusada), como lojas_para_liberar devolve. */
/** Uma loja na tela "Lojas novas" (quem administra o Givtec vê todas). */
export interface LojaDaPlataforma {
  empresa_id: string;
  empresa: string;
  dono: string | null;
  email: string | null;
  whatsapp: string | null;
  criado_em: string;
  situacao: SituacaoLoja;
  situacao_em: string | null;
  /** Situação da assinatura (null só se a loja não tiver linha de assinatura). */
  assinatura: SituacaoAssinatura | null;
  teste_ate: string | null;
  /** Tem assinatura na Stripe. */
  paga_stripe: boolean;
}

/** Quem é o usuário logado, como o banco o conhece. */
export interface SessaoBanco {
  empresaId: string;
  empresaNome: string;
  /** Só 'liberada' usa o sistema; as outras vão para a tela de espera. */
  situacao: SituacaoLoja;
  usuarioId: string;
  usuarioNome: string;
  email: string;
  perfilNome: string;
  /** Chaves de permissão do perfil (conferidas com `pode()` do core). */
  permissoes: string[];
}

export interface NovaEmpresa {
  empresa: string;
  loja: string;
  usuario: string;
  email: string;
  authId: string;
  /** Aceite dos Termos de uso e da Política de privacidade, gravado junto com a empresa. */
  aceite: AceiteCadastro;
}

export interface AceiteCadastro {
  versao: string;
  /** ISO 8601, hora do servidor quando a pessoa aceitou. */
  aceitoEm: string;
  ip: string | null;
  navegador: string | null;
}

export interface EmpresaCriada {
  empresaId: string;
  lojaId: string;
  usuarioId: string;
}

interface SessaoJson {
  empresa_id: string;
  empresa_nome: string;
  situacao?: SituacaoLoja;
  usuario_id: string;
  usuario_nome: string;
  email: string;
  perfil_nome: string;
  permissoes: string[];
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function exigirUuid(valor: string, campo: string): string {
  if (!UUID.test(valor)) {
    throw new ErroDominio('CONTEXTO_INVALIDO', `O ${campo} da sessão é inválido. Entre de novo.`);
  }
  return valor;
}

export function criarAcesso(sql: Cliente) {
  /**
   * Única porta de entrada para os dados de uma empresa. Abre uma transação,
   * define empresa e usuário só para ela (`set_config(..., true)`: seguro com
   * pool, some no fim da transação) e roda `fn`. Erro dentro de `fn` desfaz
   * tudo. Erros do banco com código (`IMEI_DUPLICADO: ...`) viram ErroDominio.
   */
  async function comEmpresa<T>(contexto: ContextoBanco, fn: (tx: Transacao) => Promise<T>): Promise<T> {
    const empresaId = exigirUuid(contexto.empresaId, 'empresa');
    const usuarioId = exigirUuid(contexto.usuarioId, 'usuário');
    try {
      const resultado = await sql.begin(async (tx) => {
        await tx`select set_config('app.empresa_id', ${empresaId}, true), set_config('app.usuario_id', ${usuarioId}, true)`;
        return fn(tx);
      });
      return resultado as T;
    } catch (e) {
      throw traduzirErroBanco(e);
    }
  }

  /**
   * Descobre empresa, usuário e permissões a partir do id do login (Supabase
   * Auth). Só pode receber um id já conferido no servidor. Devolve null se não
   * houver usuário ativo com esse login.
   */
  async function buscarSessao(authId: string): Promise<SessaoBanco | null> {
    if (!authId.trim()) return null;
    try {
      const [linha] = await sql<{ s: SessaoJson | null }[]>`select sessao_por_auth(${authId}) as s`;
      const s = linha?.s;
      if (!s) return null;
      return {
        empresaId: s.empresa_id,
        empresaNome: s.empresa_nome,
        // sem a coluna (banco antes da 0055), a loja segue liberada como sempre
        situacao: s.situacao ?? 'liberada',
        usuarioId: s.usuario_id,
        usuarioNome: s.usuario_nome,
        email: s.email,
        perfilNome: s.perfil_nome,
        permissoes: s.permissoes,
      };
    } catch (e) {
      throw traduzirErroBanco(e);
    }
  }

  /**
   * Cria empresa, primeira loja, perfis padrão e o usuário dono, numa
   * transação (função `criar_empresa` do banco). `authId` e `email` vêm do
   * login conferido no servidor, nunca do formulário. O aceite dos termos
   * (os dois documentos) entra na mesma transação: sem ele, não há empresa.
   */
  async function criarEmpresa(dados: NovaEmpresa): Promise<EmpresaCriada> {
    try {
      return await sql.begin(async (tx) => {
        const [linha] = await tx<{ r: { empresa_id: string; loja_id: string; usuario_id: string } }[]>`
          select criar_empresa(${dados.empresa}, ${dados.loja}, ${dados.usuario}, ${dados.email}, ${dados.authId},
                               ${tx.json(perfisParaCadastro())}) as r`;
        if (!linha) throw new Error('criar_empresa não devolveu resultado');
        const criada = { empresaId: linha.r.empresa_id, lojaId: linha.r.loja_id, usuarioId: linha.r.usuario_id };
        const { versao, aceitoEm, ip, navegador } = dados.aceite;
        await tx`select set_config('app.empresa_id', ${criada.empresaId}, true), set_config('app.usuario_id', ${criada.usuarioId}, true)`;
        await tx`insert into aceite_termos (empresa_id, documento, versao, origem, aceito_em, ip, navegador)
                 select ${criada.empresaId}, d, ${versao}, 'cadastro', ${aceitoEm}, ${ip}, ${navegador}
                 from unnest(array['termos', 'privacidade']) as d`;
        return criada;
      }) as EmpresaCriada;
    } catch (e) {
      throw traduzirErroBanco(e);
    }
  }

  /** Erro do navegador (tela "Algo deu errado"); a aplicação só inclui. */
  async function registrarErroCliente(r: { rota: string; mensagem: string; pilha: string | null; digest: string | null; navegador: string | null; idioma: string | null }): Promise<void> {
    await sql`insert into erro_cliente (rota, mensagem, pilha, digest, navegador, idioma)
              values (${r.rota}, ${r.mensagem}, ${r.pilha}, ${r.digest}, ${r.navegador}, ${r.idioma})`;
  }

  /**
   * Aviso da Stripe (rota sem login, assinatura do aviso já conferida). A função
   * do banco acha a loja pelo cliente da Stripe e não aplica leitura mais velha
   * que a última (`lidaEm` é a hora em que a assinatura foi lida na Stripe).
   */
  async function registrarEventoStripe(e: {
    eventoId: string; tipo: string; lidaEm: Date; cliente: string; assinatura: string;
    situacao: string | null; testeAte: string | null; preco: number | null;
  }): Promise<'aplicado' | 'repetido' | 'antigo' | 'desconhecido'> {
    try {
      const [linha] = await sql<{ r: 'aplicado' | 'repetido' | 'antigo' | 'desconhecido' }[]>`
        select registrar_evento_stripe(${e.eventoId}, ${e.tipo}, ${e.lidaEm}, ${e.cliente}, ${e.assinatura},
                                       ${e.situacao}, ${e.testeAte}::date, ${e.preco}) as r`;
      if (!linha) throw new Error('registrar_evento_stripe não devolveu resultado');
      return linha.r;
    } catch (err) {
      throw traduzirErroBanco(err);
    }
  }

  /**
   * Recibo pelo link que a loja mandou ao cliente (sem login). A função do
   * banco liga só aquele token e aquela empresa, dentro da própria chamada.
   */
  async function lerReciboPublico(token: string): Promise<ReciboPublico | null> {
    if (!/^[A-Za-z0-9_-]{32,64}$/.test(token)) return null;
    try {
      const [linha] = await sql<{ r: ReciboPublico | null }[]>`select recibo_publico(${token}) as r`;
      const r = linha?.r ?? null;
      // o link sai da loja (WhatsApp, encaminhado): CPF só mascarado; o recibo impresso na loja continua completo
      return r && r.cliente_documento ? { ...r, cliente_documento: mascararCpf(r.cliente_documento) } : r;
    } catch (e) {
      throw traduzirErroBanco(e);
    }
  }

  /** OS pelo link de acompanhamento do cliente (sem login), no mesmo padrão do recibo. */
  async function lerOsPublica(token: string): Promise<OsPublica | null> {
    if (!/^[A-Za-z0-9_-]{32,64}$/.test(token)) return null;
    try {
      const [linha] = await sql<{ r: OsPublica | null }[]>`select os_publica(${token}) as r`;
      return linha?.r ?? null;
    } catch (e) {
      throw traduzirErroBanco(e);
    }
  }

  /**
   * Cliente aprova ou recusa o orçamento pelo link (sem login). A função do
   * banco liga só a OS do token e confere o total que o cliente viu.
   */
  async function decidirOrcamentoPublico(token: string, decisao: 'aprovado' | 'recusado', total: number): Promise<void> {
    if (!/^[A-Za-z0-9_-]{32,64}$/.test(token) || !Number.isSafeInteger(total)) {
      throw new ErroDominio('OS_NAO_ENCONTRADA', 'Link inválido. Peça um novo à loja.');
    }
    try {
      await sql.begin(async (tx) => { await tx`select decidir_orcamento_publico(${token}, ${decisao}, ${total})`; });
    } catch (e) {
      throw traduzirErroBanco(e);
    }
  }

  /** Orçamento de venda pelo link do cliente (sem login), no mesmo padrão do recibo. */
  async function lerOrcamentoPublico(token: string): Promise<OrcamentoVendaPublico | null> {
    if (!/^[A-Za-z0-9_-]{32,64}$/.test(token)) return null;
    try {
      const [linha] = await sql<{ r: OrcamentoVendaPublico | null }[]>`select orcamento_publico(${token}) as r`;
      return linha?.r ?? null;
    } catch (e) {
      throw traduzirErroBanco(e);
    }
  }

  /**
   * Caminho da logo da loja dona do link (sem login). O banco liga só aquele
   * token e devolve só a logo; o link assinado sai no servidor (bucket privado).
   */
  async function lerLogoDoLink(tipo: 'recibo' | 'os' | 'orcamento', token: string): Promise<string | null> {
    if (!/^[A-Za-z0-9_-]{32,64}$/.test(token)) return null;
    try {
      const [linha] = await sql<{ logo: string | null }[]>`select logo_do_link(${tipo}, ${token}) as logo`;
      return linha?.logo ?? null;
    } catch (e) {
      throw traduzirErroBanco(e);
    }
  }

  /** Cliente toca em "Quero comprar" (sem login). O banco confere token, situação e validade. */
  async function aceitarOrcamentoPublico(token: string): Promise<void> {
    if (!/^[A-Za-z0-9_-]{32,64}$/.test(token)) throw new ErroDominio('ORCAMENTO_NAO_ENCONTRADO', 'Link inválido. Peça um novo à loja.');
    try {
      await sql.begin(async (tx) => { await tx`select aceitar_orcamento_publico(${token})`; });
    } catch (e) {
      throw traduzirErroBanco(e);
    }
  }

  /**
   * Plataforma (quem administra o Givtec): o e-mail vem do login conferido
   * no servidor e o banco confere se ele está em administrador_plataforma.
   */
  async function ehAdministradorPlataforma(email: string): Promise<boolean> {
    if (!email.trim()) return false;
    try {
      const [linha] = await sql<{ ok: boolean }[]>`select eh_administrador_plataforma(${email}) as ok`;
      return linha?.ok === true;
    } catch (e) {
      throw traduzirErroBanco(e);
    }
  }

  async function lojasDaPlataforma(email: string): Promise<LojaDaPlataforma[]> {
    try {
      const [linha] = await sql<{ r: LojaDaPlataforma[] }[]>`select lojas_da_plataforma(${email}) as r`;
      return linha?.r ?? [];
    } catch (e) {
      throw traduzirErroBanco(e);
    }
  }

  /** Dá (true) ou tira (false) a cortesia de uma loja; o banco confere quem administra. */
  async function definirCortesia(email: string, empresaId: string, cortesia: boolean): Promise<void> {
    if (!UUID.test(empresaId)) throw new ErroDominio('LOJA_NAO_ENCONTRADA', 'Esta loja não existe mais. Atualize a lista.');
    try {
      await sql.begin(async (tx) => { await tx`select definir_cortesia(${email}, ${empresaId}, ${cortesia})`; });
    } catch (e) {
      throw traduzirErroBanco(e);
    }
  }

  async function decidirLiberacao(email: string, empresaId: string, decisao: 'liberada' | 'recusada'): Promise<void> {
    if (!UUID.test(empresaId)) throw new ErroDominio('LOJA_NAO_ENCONTRADA', 'Esta loja não existe mais. Atualize a lista.');
    try {
      await sql.begin(async (tx) => { await tx`select decidir_liberacao(${email}, ${empresaId}, ${decisao})`; });
    } catch (e) {
      throw traduzirErroBanco(e);
    }
  }

  return { comEmpresa, buscarSessao, criarEmpresa, ehAdministradorPlataforma, lojasDaPlataforma, decidirLiberacao, definirCortesia, registrarErroCliente, registrarEventoStripe, lerReciboPublico, lerOsPublica, decidirOrcamentoPublico, lerOrcamentoPublico, aceitarOrcamentoPublico, lerLogoDoLink };
}

export type Acesso = ReturnType<typeof criarAcesso>;
