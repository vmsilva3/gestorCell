import { iconeMarca } from '@/lib/marca/icone.tsx';

export const dynamic = 'force-static';

// "Maskable": fundo inteiro navy e o símbolo dentro da área segura (80%), para o
// Android recortar em círculo ou outro formato sem cortar o desenho.
export function GET() {
  return iconeMarca(512, { mascara: true });
}
