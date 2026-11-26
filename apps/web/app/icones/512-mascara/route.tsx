import { iconeGestorCell } from '@/lib/marca/icone.tsx';

export const dynamic = 'force-static';

// "Maskable": fundo inteiro verde e o "G" dentro da área segura (80%), para o
// Android recortar em círculo ou outro formato sem cortar a letra.
export function GET() {
  return iconeGestorCell(512, { margem: 51, arredondado: false });
}
