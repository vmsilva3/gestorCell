// Transforma as fotos do CI (telas/site/*.png, 2560 x 1600) nos prints da
// página de venda, em 1600, 1200 e 800 px.
// Uso: node scripts/prints-do-site.mjs <pasta telas/site baixada do artefato "telas">
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const web = createRequire(new URL('../apps/web/package.json', import.meta.url));
const sharp = createRequire(web.resolve('next/package.json'))('sharp'); // já vem com o Next
const origem = process.argv[2];
if (!origem) throw new Error('Diga a pasta das fotos: node scripts/prints-do-site.mjs <pasta>');
const destino = fileURLToPath(new URL('../apps/web/public/site/prints/', import.meta.url));

for (const tela of ['venda', 'estoque', 'assistencia', 'etiquetas', 'financeiro', 'crediario']) {
  for (const [largura, sufixo] of [[1600, ''], [1200, '-1200'], [800, '-800']]) {
    const { size } = await sharp(`${origem}/${tela}.png`).resize({ width: largura }).webp({ quality: 82 }).toFile(`${destino}${tela}${sufixo}.webp`);
    console.log(`${tela}${sufixo}.webp: ${Math.round(size / 1024)} KB`);
  }
}
