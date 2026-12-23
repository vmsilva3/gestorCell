// Gera o logo dos e-mails (apps/web/public/marca/givtec-email.png) a partir do
// SVG oficial. O fundo é navy, não transparente: se o aplicativo de e-mail
// clarear a faixa no modo escuro, o nome branco continua legível.
// Uso: node scripts/logo-dos-emails.mjs
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const web = createRequire(new URL('../apps/web/package.json', import.meta.url));
const sharp = createRequire(web.resolve('next/package.json'))('sharp'); // já vem com o Next
const marca = fileURLToPath(new URL('../apps/web/public/marca/', import.meta.url));

// 3x o tamanho em que aparece no e-mail (168 x 40)
const { size } = await sharp(`${marca}givtec-horizontal-fundo-escuro.svg`, { density: 144 })
  .resize({ width: 504, height: 120, fit: 'contain', background: '#0B1220' })
  .flatten({ background: '#0B1220' })
  .png({ palette: true, quality: 95 })
  .toFile(`${marca}givtec-email.png`);
console.log(`givtec-email.png: ${Math.round(size / 1024)} KB`);
