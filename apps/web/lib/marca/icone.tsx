import { ImageResponse } from 'next/og';

const NAVY = '#0B1220';
/** Símbolo oficial, versão para fundo escuro (o mesmo desenho de public/marca). */
const SIMBOLO = '<defs><linearGradient id="a18" gradientUnits="userSpaceOnUse" x1="300" y1="58" x2="170" y2="468"><stop offset="0" stop-color="#45F3BB"/><stop offset="0.45" stop-color="#27D79C"/><stop offset="1" stop-color="#07835A"/></linearGradient><linearGradient id="b18" gradientUnits="userSpaceOnUse" x1="460" y1="190" x2="330" y2="430"><stop offset="0" stop-color="#08CF88"/><stop offset="0.55" stop-color="#03E391"/><stop offset="1" stop-color="#0DB57A"/></linearGradient><linearGradient id="d18" gradientUnits="userSpaceOnUse" x1="460" y1="190" x2="240" y2="275"><stop offset="0" stop-color="#08CF88"/><stop offset="1" stop-color="#24EBAF"/></linearGradient><clipPath id="c18"><path d="M207.8 60.8C210.1 59.3 214.2 58 217 58L446 58C448.8 58 449.2 59.3 446.9 60.9L349.1 129.1C346.8 130.7 342.8 132.3 340 132.6L218 146.4C215.2 146.7 211.2 148.3 208.9 149.9L171.1 177.1C168.8 178.7 166.5 182.2 165.9 184.9L137.1 307.1C136.5 309.8 138 313.1 140.4 314.4L236.6 368.6C239 369.9 243 369.9 245.4 368.6L356.6 309.4C359 308.1 361.5 304.8 362 302.1L367 277.9C367.5 275.2 365.8 273 363 273L233 273C230.2 273 229.8 271.7 232.1 270.1L341.9 191.9C344.2 190.3 348.2 189 351 189L467 189C469.8 189 471.5 191.2 471 193.9L439 348.1C438.5 350.8 436 354.1 433.6 355.4L236.4 465.6C234 466.9 230.1 466.9 227.7 465.5L46.3 360.5C43.9 359.1 42.5 355.8 43 353.1L86 146.9C86.5 144.2 88.9 140.7 91.2 139.2Z"/></clipPath></defs><path fill="url(#a18)" d="M207.8 60.8C210.1 59.3 214.2 58 217 58L446 58C448.8 58 449.2 59.3 446.9 60.9L349.1 129.1C346.8 130.7 342.8 132.3 340 132.6L218 146.4C215.2 146.7 211.2 148.3 208.9 149.9L171.1 177.1C168.8 178.7 166.5 182.2 165.9 184.9L137.1 307.1C136.5 309.8 138 313.1 140.4 314.4L236.6 368.6C239 369.9 243 369.9 245.4 368.6L356.6 309.4C359 308.1 361.5 304.8 362 302.1L367 277.9C367.5 275.2 365.8 273 363 273L233 273C230.2 273 229.8 271.7 232.1 270.1L341.9 191.9C344.2 190.3 348.2 189 351 189L467 189C469.8 189 471.5 191.2 471 193.9L439 348.1C438.5 350.8 436 354.1 433.6 355.4L236.4 465.6C234 466.9 230.1 466.9 227.7 465.5L46.3 360.5C43.9 359.1 42.5 355.8 43 353.1L86 146.9C86.5 144.2 88.9 140.7 91.2 139.2Z"/><g clip-path="url(#c18)"><path fill="url(#b18)" d="M480 180L368 273L361 307L330 324L350 410L470 400Z"/><path fill="url(#d18)" d="M480 182L368 273L200 273L340 180Z"/></g>';
/** Desenho simplificado do manual, para menos de 48 px (aba do navegador). */
const SIMPLES = '<path fill="#12E39D" d="M212 50L462 50L352 122L214 122L158 164L126 310L241 378L368 308L374 278L240 278L352 202L480 202L442 360L232 478L32 362L80 138Z"/>';

/**
 * Ícone do Givtec: símbolo da marca sobre o Midnight Navy (manual da marca).
 * `mascara` encolhe o símbolo para a área segura dos ícones "maskable"
 * (o Android recorta em círculo).
 */
export function iconeMarca(tamanho: number, opcoes: { mascara?: boolean; arredondado?: boolean } = {}) {
  const raio = opcoes.mascara || opcoes.arredondado === false ? 0 : 144;
  const desenho = tamanho < 48
    ? `<g transform="translate(-16 -16) scale(1.275)">${SIMPLES}</g>`
    : opcoes.mascara
      ? `<g transform="translate(114.4 109.6) scale(.8)">${SIMBOLO}</g>`
      : `<g transform="translate(59 57)">${SIMBOLO}</g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width="${tamanho}" height="${tamanho}"><rect width="640" height="640" rx="${raio}" fill="${NAVY}"/>${desenho}</svg>`;
  return new ImageResponse(
    <img alt="" width={tamanho} height={tamanho} src={`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`} />,
    { width: tamanho, height: tamanho },
  );
}
