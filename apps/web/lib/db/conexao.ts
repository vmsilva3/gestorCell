import postgres from 'postgres';

/**
 * Cliente do Postgres para o servidor. Só este diretório (lib/db) cria ou usa
 * conexões; o resto da aplicação chama `comEmpresa` (ver acesso.ts).
 *
 * - `prepare: false`: o pooler do Supabase em modo transação não guarda
 *   prepared statements entre transações.
 * - `bigint` (int8) vira `number` inteiro: dinheiro é centavos e precisa ser
 *   inteiro seguro. Valor acima de 2^53 é erro, nunca arredondamento.
 */
export function lerInteiroSeguro(texto: string): number {
  const n = Number(texto);
  if (!Number.isSafeInteger(n)) {
    throw new RangeError(`INTEIRO_GRANDE_DEMAIS: o valor ${texto} não cabe com segurança num número do JavaScript.`);
  }
  return n;
}

const INT8 = 20;

export interface OpcoesConexao {
  /** Conexões abertas ao mesmo tempo. Em função serverless, poucas bastam. */
  max?: number;
}

export function criarCliente(url: string | undefined, opcoes: OpcoesConexao = {}) {
  const config = {
    prepare: false,
    max: opcoes.max ?? 5,
    idle_timeout: 20,
    connect_timeout: 10,
    // Avisos do Postgres (RAISE NOTICE) não vão para o log da aplicação.
    onnotice: () => {},
    types: {
      inteiro: {
        to: INT8,
        from: [INT8],
        serialize: (v: number) => String(v),
        parse: lerInteiroSeguro,
      },
    },
  };
  // Sem URL, a biblioteca usa PGHOST, PGPORT, PGUSER, PGPASSWORD e PGDATABASE.
  return url ? postgres(url, config) : postgres(config);
}

export type Cliente = ReturnType<typeof criarCliente>;
