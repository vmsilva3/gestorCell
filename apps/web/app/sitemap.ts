import type { MetadataRoute } from 'next';
import { PAGINAS_NO_GOOGLE, enderecoCompleto } from '@/lib/site/endereco.ts';

export default function sitemap(): MetadataRoute.Sitemap {
  return PAGINAS_NO_GOOGLE.map((caminho) => ({ url: enderecoCompleto(caminho) }));
}
