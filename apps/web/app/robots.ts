import type { MetadataRoute } from 'next';
import { enderecoCompleto } from '@/lib/site/endereco.ts';

// Recibo, orçamento e acompanhamento NÃO entram aqui: eles têm "noindex", e
// página bloqueada no robots.txt não é lida, então o "noindex" não valeria.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: '/api/' },
    sitemap: enderecoCompleto('/sitemap.xml'),
  };
}
