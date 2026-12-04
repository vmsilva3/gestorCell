// Validação do cadastro da loja. Funções puras: rodam no servidor antes de
// chamar o Supabase Auth e o banco (que confere de novo os limites).

export const SENHA_MINIMA = 8;

export type CampoCadastro = 'loja' | 'nome' | 'email' | 'senha' | 'aceite';
export type ErrosCadastro = Partial<Record<CampoCadastro, string>>;

export interface DadosLoja {
  loja: string;
  nome: string;
}

export interface DadosConta extends DadosLoja {
  email: string;
  senha: string;
}

/** Espaços nas pontas fora e espaços repetidos viram um só. */
export function limparTexto(valor: unknown): string {
  return typeof valor === 'string' ? valor.replace(/\s+/g, ' ').trim() : '';
}

export function limparEmail(valor: unknown): string {
  return typeof valor === 'string' ? valor.trim().toLowerCase() : '';
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function validarLoja(entrada: { loja: unknown; nome: unknown }): { dados: DadosLoja; erros: ErrosCadastro } {
  const dados = { loja: limparTexto(entrada.loja), nome: limparTexto(entrada.nome) };
  const erros: ErrosCadastro = {};
  if (!dados.loja) erros.loja = 'Informe o nome da loja.';
  else if (dados.loja.length > 120) erros.loja = 'Use no máximo 120 caracteres no nome da loja.';
  if (!dados.nome) erros.nome = 'Informe seu nome.';
  else if (dados.nome.length > 120) erros.nome = 'Use no máximo 120 caracteres no seu nome.';
  return { dados, erros };
}

export function validarConta(entrada: { loja: unknown; nome: unknown; email: unknown; senha: unknown }): {
  dados: DadosConta;
  erros: ErrosCadastro;
} {
  const loja = validarLoja(entrada);
  const email = limparEmail(entrada.email);
  const senha = typeof entrada.senha === 'string' ? entrada.senha : '';
  const erros: ErrosCadastro = { ...loja.erros };
  if (!email) erros.email = 'Informe seu e-mail.';
  else if (!EMAIL.test(email) || email.length > 254) erros.email = 'Confira o e-mail: precisa ser como nome@exemplo.com.br.';
  if (senha.length < SENHA_MINIMA) erros.senha = `A senha precisa ter pelo menos ${SENHA_MINIMA} caracteres.`;
  else if (senha.length > 72) erros.senha = 'Use no máximo 72 caracteres na senha.';
  else if (senha.trim() !== senha) erros.senha = 'A senha não pode começar nem terminar com espaço.';
  return { dados: { ...loja.dados, email, senha }, erros };
}

export function temErros(erros: ErrosCadastro): boolean {
  return Object.keys(erros).length > 0;
}

/** Erros do cadastro no Supabase Auth em português, dizendo o que fazer. */
export function mensagemErroCadastro(codigo: string | undefined): { campo?: CampoCadastro; mensagem: string } {
  switch (codigo) {
    case 'user_already_exists':
    case 'email_exists':
      return { campo: 'email', mensagem: 'Já existe uma conta com este e-mail. Entre com ele ou use outro.' };
    case 'weak_password':
      return { campo: 'senha', mensagem: 'Senha fraca. Use letras e números, com pelo menos 8 caracteres.' };
    case 'email_address_invalid':
      return { campo: 'email', mensagem: 'Este e-mail não pode ser usado. Confira ou use outro.' };
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return { mensagem: 'Muitos cadastros seguidos. Espere alguns minutos e tente de novo.' };
    case 'signup_disabled':
      return { mensagem: 'O cadastro de lojas está fechado no momento. Fale com o suporte.' };
    default:
      return { mensagem: 'Não foi possível criar a conta agora. Tente de novo em instantes.' };
  }
}

/** Nome da loja e do dono guardados no login (user_metadata) no cadastro. */
export function lerDadosGuardados(metadados: unknown): DadosLoja {
  const m = (metadados && typeof metadados === 'object' ? metadados : {}) as Record<string, unknown>;
  return { loja: limparTexto(m.loja).slice(0, 120), nome: limparTexto(m.nome).slice(0, 120) };
}

/**
 * Endereço do app para o link de confirmação do e-mail. Em produção vem da
 * variável APP_URL (nunca do cabeçalho Host, que o navegador controla).
 * Fora de produção, sem APP_URL, usa o endereço da própria requisição.
 */
export function origemDoApp(env: { APP_URL?: string | undefined; NODE_ENV?: string | undefined }, host: string | null, proto: string | null): string {
  const configurada = env.APP_URL?.trim().replace(/\/+$/, '');
  if (configurada) return configurada;
  if (env.NODE_ENV === 'production') {
    throw new Error('Configure APP_URL (endereço público do app) para o link de confirmação de e-mail.');
  }
  const h = host && /^[a-z0-9.-]+(:\d+)?$/i.test(host) ? host : 'localhost:3000';
  const p = proto === 'https' ? 'https' : 'http';
  return `${p}://${h}`;
}
