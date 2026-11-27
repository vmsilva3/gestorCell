'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { buscarSessao, comEmpresa, criarEmpresa, ErroBancoInesperado } from '@/lib/db/index.ts';
import { carregarExemplos } from '@/lib/exemplos/dados.ts';
import { clienteAuth } from '@/lib/auth/supabase.ts';
import { lerLogin } from '@/lib/auth/sessao.ts';
import {
  mensagemErroCadastro, origemDoApp, temErros, validarConta, validarLoja,
  type DadosLoja, type ErrosCadastro,
} from './regras.ts';

export interface EstadoCriarConta {
  erros?: ErrosCadastro;
  erroGeral?: string;
  valores?: { loja: string; nome: string; email: string };
  /** Conta criada; falta confirmar o e-mail pelo link enviado. */
  enviadoPara?: string;
}

export interface EstadoConcluir {
  erros?: ErrosCadastro;
  erroGeral?: string;
  valores?: DadosLoja;
}

/** Cria a empresa para o login atual. A mesma loja dá nome à empresa e à primeira loja. */
async function criarLojaDoLogin(dados: DadosLoja): Promise<string | null> {
  const login = await lerLogin();
  if (!login) redirect('/entrar');
  if (await buscarSessao(login.authId)) return null;
  if (!login.email) return 'Seu login não tem e-mail confirmado. Entre de novo pelo link enviado.';
  try {
    const criada = await criarEmpresa({ empresa: dados.loja, loja: dados.loja, usuario: dados.nome, email: login.email, authId: login.authId });
    // a loja nova já vem com dados de exemplo (apagáveis num clique); falhar aqui não impede o cadastro
    try {
      await comEmpresa({ empresaId: criada.empresaId, usuarioId: criada.usuarioId },
        (tx) => carregarExemplos(tx, { empresaId: criada.empresaId, usuarioId: criada.usuarioId }));
    } catch (e) {
      console.error('dados de exemplo da loja nova:', e);
    }
    return null;
  } catch (e) {
    // Dois envios ao mesmo tempo: o segundo bate na regra de um login por usuário.
    if (e instanceof ErroBancoInesperado && (await buscarSessao(login.authId))) return null;
    throw e;
  }
}

export async function criarConta(_anterior: EstadoCriarConta, form: FormData): Promise<EstadoCriarConta> {
  const { dados, erros } = validarConta({
    loja: form.get('loja'), nome: form.get('nome'), email: form.get('email'), senha: form.get('senha'),
  });
  const valores = { loja: dados.loja, nome: dados.nome, email: dados.email };
  if (temErros(erros)) return { erros, valores };

  const h = await headers();
  let origem: string;
  try {
    origem = origemDoApp(process.env, h.get('x-forwarded-host') ?? h.get('host'), h.get('x-forwarded-proto'));
  } catch (e) {
    console.error(e);
    return { erroGeral: 'O cadastro não está disponível agora por um problema de configuração. Avise o suporte.', valores };
  }
  const supabase = await clienteAuth();
  const { data, error } = await supabase.auth.signUp({
    email: dados.email,
    password: dados.senha,
    options: {
      emailRedirectTo: `${origem}/auth/confirmar`,
      data: { loja: dados.loja, nome: dados.nome },
    },
  });
  if (error) {
    const { campo, mensagem } = mensagemErroCadastro(error.code);
    return campo ? { erros: { [campo]: mensagem }, valores } : { erroGeral: mensagem, valores };
  }
  if (!data.session) {
    // Confirmação de e-mail ligada no Supabase: a loja é criada depois do link.
    return { enviadoPara: dados.email };
  }
  const falha = await criarLojaDoLogin(dados);
  if (falha) return { erroGeral: falha, valores };
  redirect('/');
}

export async function concluirCadastro(_anterior: EstadoConcluir, form: FormData): Promise<EstadoConcluir> {
  const { dados, erros } = validarLoja({ loja: form.get('loja'), nome: form.get('nome') });
  if (temErros(erros)) return { erros, valores: dados };
  const falha = await criarLojaDoLogin(dados);
  if (falha) return { erroGeral: falha, valores: dados };
  redirect('/');
}
