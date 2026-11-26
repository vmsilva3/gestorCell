// Código de barras Code 128 em SVG (biblioteca bwip-js, MIT). Gerado no
// servidor a partir de texto já validado: só números, letras maiúsculas,
// ponto e hífen (IMEI, número de série, código de barras do produto).
import { toSVG } from 'bwip-js/node';

const PERMITIDO = /^[0-9A-Z.-]{1,32}$/;

export function svgCodigoDeBarras(texto: string, alturaMm = 9): string {
  if (!PERMITIDO.test(texto)) throw new Error(`texto inválido para código de barras: ${JSON.stringify(texto)}`);
  const svg = toSVG({ bcid: 'code128', text: texto, height: alturaMm, includetext: false, paddingwidth: 0, paddingheight: 0 });
  // Ocupa a largura da etiqueta: esticar na horizontal mantém a proporção
  // entre as barras, que é o que o leitor usa.
  return svg.replace('<svg ', '<svg preserveAspectRatio="none" ');
}
