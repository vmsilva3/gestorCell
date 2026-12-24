// "Adicionar igual" e a leitura do IMEI pela câmera na Entrada de aparelhos.
// Puro, sem React: a tela só chama.
import { normalizarImei, validarImei } from '@gestorcell/core';
import type { CampoLinha, LinhaFormulario } from './formulario.ts';

/** Campos que o "Adicionar igual" copia: mudou um deles, a linha deixa de ser "repetida". */
const REPETIDOS: readonly CampoLinha[] = ['modeloId', 'condicao', 'custo', 'preco'];

/**
 * Aparelho novo igual ao anterior: modelo, condição, custo e preço digitado.
 * IMEI, série, bateria e checklist mudam em cada aparelho e ficam vazios.
 * `modelo` é o texto digitado (pode ainda não estar no catálogo).
 */
export function repetirLinha(l: LinhaFormulario, modelo: string): LinhaFormulario {
  const algo = [l.modeloId, modelo, l.custo, l.preco].some((x) => x.trim());
  return {
    modeloId: l.modeloId, imei: '', serial: '', condicao: l.condicao, bateria: '', custo: l.custo, preco: l.preco,
    ...(algo ? { repetido: true } : {}),
  };
}

export function mudarCampo(l: LinhaFormulario, campo: CampoLinha, valor: string): LinhaFormulario {
  const { repetido, ...resto } = l;
  return { ...resto, [campo]: valor, ...(repetido && !REPETIDOS.includes(campo) ? { repetido } : {}) };
}

/** Código lido pela câmera para o aparelho `i`: o IMEI limpo, ou por que ele não entra. */
export function avisoDoImeiLido(codigo: string, linhas: readonly LinhaFormulario[], i: number): { imei: string } | { aviso: string } {
  const r = validarImei(codigo);
  if (!r.ok) return { aviso: 'O código lido não é um IMEI. Aponte para o código de barras do IMEI ou digite o número.' };
  const outra = linhas.findIndex((l, n) => n !== i && normalizarImei(l.imei) === r.imei);
  if (outra >= 0) return { aviso: `O IMEI lido (final ${r.imei.slice(-4)}) já está no aparelho ${outra + 1}. Leia o do outro aparelho.` };
  return { imei: r.imei };
}
