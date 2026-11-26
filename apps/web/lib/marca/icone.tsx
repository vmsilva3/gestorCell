import { ImageResponse } from 'next/og';

/**
 * Ícone do GestorCell: "G" branco no verde caixa (especificação, seção 11).
 * `margem` deixa espaço para ícones "maskable" (Android recorta em círculo).
 */
export function iconeGestorCell(tamanho: number, opcoes: { margem?: number; arredondado?: boolean } = {}) {
  const margem = opcoes.margem ?? 0;
  const lado = tamanho - margem * 2;
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: margem ? '#0E6E55' : 'transparent' }}>
        <div
          style={{
            width: lado,
            height: lado,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: '#0E6E55',
            color: '#FFFFFF',
            borderRadius: opcoes.arredondado === false ? 0 : Math.round(lado * 0.22),
            fontSize: Math.round(lado * 0.62),
            fontWeight: 700,
            fontFamily: 'sans-serif',
          }}
        >
          G
        </div>
      </div>
    ),
    { width: tamanho, height: tamanho },
  );
}
