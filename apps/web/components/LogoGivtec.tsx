/**
 * Logo da Givtec (manual da marca): completo com no mínimo 120 px de largura,
 * ou só o símbolo, quando falta espaço, com no mínimo 24 px. Vão as duas
 * versões e o CSS mostra a do tema. Não é a logo da loja (essa é da loja).
 */
export function LogoGivtec({ simbolo = false }: { simbolo?: boolean }) {
  const nome = simbolo ? 'simbolo' : 'horizontal';
  const [largura, altura] = simbolo ? [430, 410] : [1712, 410];
  return (
    <>
      {(['claro', 'escuro'] as const).map((fundo) => (
        <img key={fundo} src={`/marca/givtec-${nome}-fundo-${fundo}.svg`} alt={simbolo ? '' : 'Givtec'} width={largura} height={altura} className={`logo-givtec logo-fundo-${fundo}`} />
      ))}
    </>
  );
}
