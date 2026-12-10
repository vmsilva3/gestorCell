// Com que chave o Entrar fala com o Supabase Auth. Puro.
//
// O pedido sai do nosso servidor, então o Supabase contaria as tentativas pelo
// endereço da hospedagem. Com a chave secreta (sb_secret_…) ele aceita o
// endereço de quem está tentando no cabeçalho Sb-Forwarded-For e limita por
// pessoa (precisa ligar "IP Address Forwarding" no painel). Sem a chave nova
// ou sem o endereço, entra como antes, com a chave pública.

export function chaveDoLogin(publica: string, secreta: string | undefined, ip: string | null): { chave: string; headers: Record<string, string> } {
  if (ip && secreta?.startsWith('sb_secret_')) return { chave: secreta, headers: { 'sb-forwarded-for': ip } };
  return { chave: publica, headers: {} };
}
