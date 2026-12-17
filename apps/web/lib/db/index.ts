import 'server-only';
import { criarAcesso, type Acesso } from './acesso.ts';
import { criarCliente } from './conexao.ts';

export type { AceiteCadastro, ContextoBanco, EmpresaCriada, EntregaPublica, LojaDaPlataforma, NovaEmpresa, OrcamentoPublico, OrcamentoVendaPublico, OsPublica, ReciboPublico, SessaoBanco, SituacaoLoja, Transacao } from './acesso.ts';
export { ErroBancoInesperado } from './erros.ts';

// Uma conexão compartilhada por processo, criada no primeiro uso. A URL é a do
// pooler do Supabase em modo transação, com o usuário gestorcell_web.
let acesso: Acesso | undefined;

function obterAcesso(): Acesso {
  if (!acesso) {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error('DATABASE_URL não configurada: defina a conexão do pooler (usuário gestorcell_web).');
    }
    acesso = criarAcesso(criarCliente(url));
  }
  return acesso;
}

export const comEmpresa: Acesso['comEmpresa'] = (contexto, fn) => obterAcesso().comEmpresa(contexto, fn);

export const buscarSessao: Acesso['buscarSessao'] = (authId) => obterAcesso().buscarSessao(authId);
export const criarEmpresa: Acesso['criarEmpresa'] = (dados) => obterAcesso().criarEmpresa(dados);
export const ehAdministradorPlataforma: Acesso['ehAdministradorPlataforma'] = (email) => obterAcesso().ehAdministradorPlataforma(email);
export const lojasDaPlataforma: Acesso['lojasDaPlataforma'] = (email) => obterAcesso().lojasDaPlataforma(email);
export const decidirLiberacao: Acesso['decidirLiberacao'] = (email, empresaId, decisao) => obterAcesso().decidirLiberacao(email, empresaId, decisao);
export const definirCortesia: Acesso['definirCortesia'] = (email, empresaId, cortesia) => obterAcesso().definirCortesia(email, empresaId, cortesia);
export const registrarErroCliente: Acesso['registrarErroCliente'] = (r) => obterAcesso().registrarErroCliente(r);
export const registrarEventoStripe: Acesso['registrarEventoStripe'] = (e) => obterAcesso().registrarEventoStripe(e);

export const lerReciboPublico: Acesso['lerReciboPublico'] = (token) => obterAcesso().lerReciboPublico(token);
export const lerOsPublica: Acesso['lerOsPublica'] = (token) => obterAcesso().lerOsPublica(token);
export const decidirOrcamentoPublico: Acesso['decidirOrcamentoPublico'] = (token, decisao, total) => obterAcesso().decidirOrcamentoPublico(token, decisao, total);
export const lerOrcamentoPublico: Acesso['lerOrcamentoPublico'] = (token) => obterAcesso().lerOrcamentoPublico(token);
export const aceitarOrcamentoPublico: Acesso['aceitarOrcamentoPublico'] = (token) => obterAcesso().aceitarOrcamentoPublico(token);
export const lerLogoDoLink: Acesso['lerLogoDoLink'] = (tipo, token) => obterAcesso().lerLogoDoLink(tipo, token);
