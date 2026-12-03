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

// QR Code da etiqueta: só endereço http(s) sem espaço nem aspas (a ficha do
// aparelho ou do produto no próprio sistema). Ocupa o quadrado da etiqueta.
const ENDERECO = /^https?:\/\/[A-Za-z0-9.:-]+\/[A-Za-z0-9/_.-]{0,120}$/;

export function svgQrCode(endereco: string): string {
  if (!ENDERECO.test(endereco)) throw new Error(`endereço inválido para QR Code: ${JSON.stringify(endereco)}`);
  return toSVG({ bcid: 'qrcode', text: endereco, paddingwidth: 0, paddingheight: 0 });
}
