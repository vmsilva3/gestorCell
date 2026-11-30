import { formatarImei } from '@gestorcell/core';

/**
 * O IMEI aparece sempre como a etiqueta amarela que o lojista cola no aparelho
 * (especificação, seção 11). Sem IMEI, mostra o número de série; sem os dois,
 * o selo de IMEI pendente (informado antes de vender).
 */
export function EtiquetaImei({ imei, serial }: { imei: string | null; serial?: string | null }) {
  if (!imei && !serial) return <span className="selo-pendente">IMEI pendente</span>;
  const texto = imei ? formatarImei(imei) : serial;
  return (
    <span className="etiqueta-imei" aria-label={imei ? `IMEI ${imei}` : `Número de série ${serial}`}>
      <span className="codigo-barras" aria-hidden="true" />
      {texto}
    </span>
  );
}
