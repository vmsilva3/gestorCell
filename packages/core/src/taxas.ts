import { type Centavos, type PontosBase, BPS_100, garantirCentavos, garantirPontosBase, percentualDe } from './dinheiro.ts';
import { ErroDominio } from './erros.ts';

/** Quanto a maquininha desconta de um valor bruto. */
export function taxaSobre(bruto: Centavos, bps: PontosBase): Centavos {
  garantirPontosBase(bps);
  return percentualDe(garantirCentavos(bruto, 'valor bruto'), bps);
}

/** Quanto a loja recebe de um valor bruto. */
export function liquidoDe(bruto: Centavos, bps: PontosBase): Centavos {
  return bruto - taxaSobre(bruto, bps);
}

export interface Cobranca {
  /** Total cobrado do cliente. */
  bruto: Centavos;
  parcelas: number;
  /** Valor de cada parcela; todas iguais, e parcelas × valorParcela = bruto. */
  valorParcela: Centavos;
  taxa: Centavos;
  /** O que a loja recebe; nunca menor que o líquido desejado. */
  liquido: Centavos;
}

/**
 * Calculadora de cobrança: o lojista quer receber `liquidoDesejado` e o cliente
 * vai pagar em `parcelas` vezes numa taxa `bps`. Devolve o menor total com
 * parcelas iguais em que a loja recebe pelo menos o desejado.
 */
export function cobrarParaReceber(liquidoDesejado: Centavos, bps: PontosBase, parcelas = 1): Cobranca {
  garantirCentavos(liquidoDesejado, 'valor desejado');
  garantirPontosBase(bps);
  if (liquidoDesejado < 0) throw new ErroDominio('VALOR_NEGATIVO', 'O valor desejado não pode ser negativo.');
  if (!Number.isInteger(parcelas) || parcelas < 1 || parcelas > 24) {
    throw new ErroDominio('PARCELAS_INVALIDAS', 'O número de parcelas vai de 1 a 24.');
  }
  // Estimativa por cima e ajuste fino: o arredondamento da taxa pode deixar a
  // estimativa 1 centavo acima ou abaixo do mínimo.
  let bruto = Math.ceil((liquidoDesejado * BPS_100) / (BPS_100 - bps));
  while (bruto > 0 && liquidoDe(bruto - 1, bps) >= liquidoDesejado) bruto -= 1;
  while (liquidoDe(bruto, bps) < liquidoDesejado) bruto += 1;
  // Sobe até um múltiplo de parcelas, para todas ficarem iguais.
  const resto = bruto % parcelas;
  if (resto !== 0) bruto += parcelas - resto;
  return { bruto, parcelas, valorParcela: bruto / parcelas, taxa: taxaSobre(bruto, bps), liquido: liquidoDe(bruto, bps) };
}

/**
 * Divide um total já definido em parcelas. Diferente da calculadora, aqui o
 * total não muda: o resto da divisão vai para a primeira parcela.
 */
export function dividirEmParcelas(total: Centavos, parcelas: number): Centavos[] {
  garantirCentavos(total, 'total');
  if (total < 0) throw new ErroDominio('VALOR_NEGATIVO', 'O total não pode ser negativo.');
  if (!Number.isInteger(parcelas) || parcelas < 1 || parcelas > 48) {
    throw new ErroDominio('PARCELAS_INVALIDAS', 'O número de parcelas vai de 1 a 48.');
  }
  const base = Math.floor(total / parcelas);
  const lista = Array.from({ length: parcelas }, () => base);
  lista[0] = base + (total - base * parcelas);
  return lista;
}

/** Tabela de taxas de uma maquininha: débito e crédito de 1x a Nx. */
export interface TabelaTaxas {
  debitoBps: PontosBase;
  /** Índice 0 = crédito à vista (1x), índice 1 = 2x, etc. */
  creditoBps: readonly PontosBase[];
}

export function taxaDaForma(tabela: TabelaTaxas, forma: 'debito' | 'credito', parcelas = 1): PontosBase {
  if (forma === 'debito') return garantirPontosBase(tabela.debitoBps);
  const bps = tabela.creditoBps[parcelas - 1];
  if (bps === undefined) {
    throw new ErroDominio('PARCELAS_SEM_TAXA', `A maquininha não tem taxa cadastrada para ${parcelas}x.`);
  }
  return garantirPontosBase(bps);
}

export interface LinhaSimulacao {
  forma: 'debito' | 'credito';
  parcelas: number;
  bps: PontosBase;
  cobranca: Cobranca;
}

/**
 * Calculadora de cobrança completa: para receber `liquidoDesejado`, quanto
 * cobrar no débito e em cada parcela do crédito que a maquininha tem.
 */
export function simularCobranca(liquidoDesejado: Centavos, tabela: TabelaTaxas): LinhaSimulacao[] {
  const linhas: LinhaSimulacao[] = [
    { forma: 'debito', parcelas: 1, bps: tabela.debitoBps, cobranca: cobrarParaReceber(liquidoDesejado, tabela.debitoBps, 1) },
  ];
  tabela.creditoBps.forEach((bps, i) => {
    linhas.push({ forma: 'credito', parcelas: i + 1, bps, cobranca: cobrarParaReceber(liquidoDesejado, bps, i + 1) });
  });
  return linhas;
}

/** Texto para mandar ao cliente pelo WhatsApp (sem taxas nem o líquido da loja). */
export function textoSimulacao(linhas: readonly LinhaSimulacao[], formatar: (c: Centavos) => string): string {
  const partes = linhas.map((l) => {
    if (l.forma === 'debito') return `Débito: ${formatar(l.cobranca.bruto)}`;
    if (l.parcelas === 1) return `Crédito à vista: ${formatar(l.cobranca.bruto)}`;
    return `${l.parcelas}x de ${formatar(l.cobranca.valorParcela)} (total ${formatar(l.cobranca.bruto)})`;
  });
  return partes.join('\n');
}

/**
 * A loja absorve a taxa: o cliente paga `valor` e a loja recebe o valor menos a
 * taxa. As parcelas podem não ser iguais: o resto vai para a primeira
 * (`primeiraParcela`), como em `dividirEmParcelas`.
 */
export function cobrarAbsorvendo(valor: Centavos, bps: PontosBase, parcelas = 1): Cobranca & { primeiraParcela: Centavos } {
  garantirCentavos(valor, 'valor');
  garantirPontosBase(bps);
  if (valor < 0) throw new ErroDominio('VALOR_NEGATIVO', 'O valor não pode ser negativo.');
  if (!Number.isInteger(parcelas) || parcelas < 1 || parcelas > 24) {
    throw new ErroDominio('PARCELAS_INVALIDAS', 'O número de parcelas vai de 1 a 24.');
  }
  const lista = dividirEmParcelas(valor, parcelas);
  return { bruto: valor, parcelas, valorParcela: lista[lista.length - 1]!, primeiraParcela: lista[0]!, taxa: taxaSobre(valor, bps), liquido: liquidoDe(valor, bps) };
}

/**
 * Calculadora com a escolha "Repassar a taxa?": repassando (padrão), o valor é
 * o que a loja quer receber e a tabela mostra quanto cobrar; sem repassar, o
 * valor é o que o cliente paga e a tabela mostra quanto a loja recebe.
 */
export function simularCobrancaCom(valor: Centavos, tabela: TabelaTaxas, repassar: boolean): LinhaSimulacao[] {
  if (repassar) return simularCobranca(valor, tabela);
  const linhas: LinhaSimulacao[] = [
    { forma: 'debito', parcelas: 1, bps: tabela.debitoBps, cobranca: cobrarAbsorvendo(valor, tabela.debitoBps, 1) },
  ];
  tabela.creditoBps.forEach((bps, i) => {
    linhas.push({ forma: 'credito', parcelas: i + 1, bps, cobranca: cobrarAbsorvendo(valor, bps, i + 1) });
  });
  return linhas;
}

/** "Débito", "Crédito à vista", "Crédito 10x". */
export function rotuloLinhaSimulacao(l: Pick<LinhaSimulacao, 'forma' | 'parcelas'>): string {
  if (l.forma === 'debito') return 'Débito';
  return l.parcelas === 1 ? 'Crédito à vista' : `Crédito ${l.parcelas}x`;
}

/** "10x de R$ 333,30" ou, com resto, "1x de R$ 300,05 + 9x de R$ 300,00"; à vista, null. */
export function textoParcelas(c: Cobranca & { primeiraParcela?: Centavos }, formatar: (c: Centavos) => string): string | null {
  if (c.parcelas <= 1) return null;
  const primeira = c.primeiraParcela ?? c.valorParcela;
  if (primeira === c.valorParcela) return `${c.parcelas}x de ${formatar(c.valorParcela)}`;
  return `1x de ${formatar(primeira)} + ${c.parcelas - 1}x de ${formatar(c.valorParcela)}`;
}

/**
 * Mensagem para o cliente com a forma escolhida (sem taxa nem o que a loja
 * recebe). Repassando a taxa, lembra o preço à vista no Pix.
 */
export function mensagemSimulacao(entrada: {
  descricao?: string | null;
  linha: LinhaSimulacao;
  /** Preço à vista (o valor digitado), mostrado só quando a taxa é repassada. */
  aVista: Centavos | null;
  formatar: (c: Centavos) => string;
}): string {
  const { linha, formatar } = entrada;
  const parcelas = textoParcelas(linha.cobranca, formatar);
  const forma = `${rotuloLinhaSimulacao(linha)}: ${parcelas ? `${parcelas} (total ${formatar(linha.cobranca.bruto)})` : formatar(linha.cobranca.bruto)}.`;
  const partes = [entrada.descricao?.trim() ? `${entrada.descricao.trim()} · ${forma}` : forma];
  if (entrada.aVista !== null && entrada.aVista < linha.cobranca.bruto) partes.push(`À vista no Pix: ${formatar(entrada.aVista)}.`);
  return partes.join(' ');
}
