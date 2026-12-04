'use client';

import { useSyncExternalStore } from 'react';

function assinar(o: () => void) {
  window.addEventListener('online', o);
  window.addEventListener('offline', o);
  return () => { window.removeEventListener('online', o); window.removeEventListener('offline', o); };
}

/**
 * Sem internet no Vender (tela 23): o carrinho fica na tela enquanto ela
 * estiver aberta. Venda sem internet (guardar e enviar depois) fica para uma
 * etapa futura, por decisão do dono do produto: aqui só avisamos.
 */
export function SemInternet() {
  const online = useSyncExternalStore(assinar, () => navigator.onLine, () => true);
  if (online) return null;
  return (
    <p className="aviso-sem-internet" role="alert">
      <b>Sem internet.</b> O carrinho continua nesta tela: não feche nem recarregue a página. Finalize a venda quando a conexão voltar.
    </p>
  );
}
