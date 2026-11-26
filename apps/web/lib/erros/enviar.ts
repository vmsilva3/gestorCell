'use client';

/** Manda o erro da tela para o servidor, uma vez por erro, sem travar a tela. */
const enviados = new WeakSet<Error>();

export function enviarErro(error: Error & { digest?: string }) {
  if (enviados.has(error)) return;
  enviados.add(error);
  try {
    const corpo = JSON.stringify({
      mensagem: `${error.name}: ${error.message}`,
      pilha: error.stack ?? null,
      digest: error.digest ?? null,
      rota: window.location.pathname,
      // idioma da página agora: se o navegador traduziu, deixa de ser pt-BR
      idioma: document.documentElement.lang || null,
    });
    const blob = new Blob([corpo], { type: 'application/json' });
    if (!navigator.sendBeacon?.('/api/erro-cliente', blob)) {
      void fetch('/api/erro-cliente', { method: 'POST', body: corpo, headers: { 'content-type': 'application/json' }, keepalive: true });
    }
  } catch {
    // registrar o erro nunca pode causar outro erro
  }
}
