// Redução de imagem no navegador, antes do envio. Só roda no cliente.

import { enviarOriginal, medidaReduzida, REDUCAO_FOTO, type Reducao } from './regras.ts';

/**
 * Reduz a imagem ao lado maior da regra e grava no primeiro formato que o
 * navegador souber gerar (o `toBlob` devolve PNG quando não sabe o tipo pedido;
 * aí tenta o próximo). Também converte HEIC onde o navegador sabe abrir.
 * Se não der para reduzir, ou o original já for menor, manda o original e o
 * servidor confere.
 */
export async function reduzirImagem(arquivo: File, regra: Reducao = REDUCAO_FOTO): Promise<Blob> {
  try {
    const img = await createImageBitmap(arquivo, { imageOrientation: 'from-image' });
    const { largura, altura } = medidaReduzida(img.width, img.height, regra.lado);
    const diminuiu = largura !== img.width || altura !== img.height;
    const tela = document.createElement('canvas');
    tela.width = largura;
    tela.height = altura;
    const ctx = tela.getContext('2d');
    if (!ctx) { img.close(); return arquivo; }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, largura, altura);
    img.close();
    let reduzido: Blob | null = null;
    for (const [tipo, qualidade] of regra.tipos) {
      const blob = await new Promise<Blob | null>((ok) => tela.toBlob(ok, tipo, qualidade));
      if (blob?.type === tipo) { reduzido = blob; break; }
    }
    return enviarOriginal({ tipo: arquivo.type, bytes: arquivo.size }, reduzido && { bytes: reduzido.size }, diminuiu) || !reduzido ? arquivo : reduzido;
  } catch {
    // o navegador não abriu a imagem: manda como veio e o servidor diz se aceita
    return arquivo;
  }
}
