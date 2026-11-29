// QR Code em SVG (bwip-js, a mesma biblioteca das etiquetas). Só no servidor.
import 'server-only';
import { toSVG } from 'bwip-js/node';

export function qrCodeSvg(texto: string): string {
  return toSVG({ bcid: 'qrcode', text: texto, scale: 3, paddingwidth: 2, paddingheight: 2});
}
