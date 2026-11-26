// Roda uma vez quando o servidor inicia. Confere a configuração e avisa no
// log, em português, o que falta. Não derruba o servidor: telas que não
// dependem da variável continuam funcionando, e as que dependem mostram erro.
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { conferirConfig, mensagemConfig } = await import('./lib/config.ts');
  const problemas = conferirConfig(process.env);
  if (problemas.length > 0) console.error(mensagemConfig(problemas));
}
