import { iconeGestorCell } from '@/lib/marca/icone.tsx';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

// O iPhone arredonda sozinho: o ícone vai quadrado.
export default function AppleIcon() {
  return iconeGestorCell(180, { arredondado: false });
}
