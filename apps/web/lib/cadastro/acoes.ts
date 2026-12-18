'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { buscarSessao, comEmpresa, criarEmpresa, ErroBancoInesperado } from '@/lib/db/index.ts';
import { carregarExemplos } from '@/lib/exemplos/dados.ts';
import { MENSAGEM_SENHA_VAZADA } from '@gestorcell/core';
import { clienteAuth } from '@/lib/auth/supabase.ts';
import { senhaJaVazou } from '@/lib/auth/senha-vazada.ts';
import { lerLogin } from '@/lib/auth/sessao.ts';
import {
  aceitouNoFormulario, ipDaRequisicao, lerAceiteGuardado, MENSAGEM_ACEITE_OBRIGATORIO, navegadorDaRequisicao, novoAceite,
  type AceiteGuardado,
} from '@/lib/termos/regras.ts';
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

/**
 * Cria a empresa para o login atual. A mesma loja dá nome à empresa e à
 * primeira loja. O aceite dos termos é gravado junto, com IP e navegador
 * desta requisição.
 */
async function criarLojaDoLogin(dados: DadosLoja, aceite: AceiteGuardado): Promise<string | null> {
  const login = await lerLogin();
  if (!login) redirect('/entrar');
  if (await buscarSessao(login.authId)) return null;
  if (!login.email) return 'Seu login não tem e-mail confirmado. Entre de novo pelo link enviado.';
  const h = await headers();
  try {
    const criada = await criarEmpresa({
      empresa: dados.loja, loja: dados.loja, usuario: dados.nome, email: login.email, authId: login.authId,
      aceite: {
        versao: aceite.versao, aceitoEm: aceite.aceito_em,
        ip: ipDaRequisicao(h.get('x-forwarded-for'), h.get('x-real-ip')),
        navegador: navegadorDaRequisicao(h.get('user-agent')),
      },
    });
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
  if (!aceitouNoFormulario(form.get('aceite'))) erros.aceite = MENSAGEM_ACEITE_OBRIGATORIO;
  if (temErros(erros)) return { erros, valores };
  if (await senhaJaVazou(dados.senha)) return { erros: { senha: MENSAGEM_SENHA_VAZADA }, valores };
  const aceite = novoAceite(new Date());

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
      // o aceite fica no login até a loja ser criada (depois do link do e-mail)
      data: { loja: dados.loja, nome: dados.nome, termos: aceite },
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
  const falha = await criarLojaDoLogin(dados, aceite);
  if (falha) return { erroGeral: falha, valores };
  redirect('/');
}

export async function concluirCadastro(_anterior: EstadoConcluir, form: FormData): Promise<EstadoConcluir> {
  const { dados, erros } = validarLoja({ loja: form.get('loja'), nome: form.get('nome') });
  // aceite do "Criar conta", guardado no login; sem ele (conta antiga ou versão
  // nova dos termos), a caixa aparece aqui e precisa ser marcada
  const login = await lerLogin();
  const guardado = lerAceiteGuardado(login?.metadados, new Date());
  const aceite = guardado ?? (aceitouNoFormulario(form.get('aceite')) ? novoAceite(new Date()) : null);
  if (!aceite) erros.aceite = MENSAGEM_ACEITE_OBRIGATORIO;
  if (temErros(erros) || !aceite) return { erros, valores: dados };
  const falha = await criarLojaDoLogin(dados, aceite);
  if (falha) return { erroGeral: falha, valores: dados };
  redirect('/');
}
