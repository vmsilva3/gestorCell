// Ícones do menu, desenhados aqui (traço simples, 24 × 24), sem biblioteca.
export type NomeIcone = 'inicio' | 'vender' | 'assistencia' | 'estoque' | 'caixa' | 'clientes' | 'financeiro' | 'relatorios' | 'configuracoes' | 'mais' | 'sair' | 'suporte';

const TRACOS: Record<NomeIcone, string[]> = {
  inicio: ['M3 10.5 12 3l9 7.5', 'M5 9v12h5v-6h4v6h5V9'],
  vender: ['M5 8h14l-1.2 12H6.2L5 8Z', 'M9 8V7a3 3 0 0 1 6 0v1'],
  assistencia: ['M14.7 6.3a4 4 0 0 0-5.3 5.3L3.5 17.5l3 3 5.9-5.9a4 4 0 0 0 5.3-5.3l-2.5 2.5-2.3-.7-.7-2.3 2.5-2.5Z'],
  estoque: ['M3 7.5 12 3l9 4.5v9L12 21l-9-4.5v-9Z', 'M3 7.5 12 12l9-4.5', 'M12 12v9'],
  caixa: ['M3 6h18v12H3z', 'M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z', 'M6 9v.01M18 15v.01'],
  clientes: ['M15 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-4A3.5 3.5 0 0 0 4 18.5V20', 'M9.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z', 'M20 20v-1.5a3.5 3.5 0 0 0-2.5-3.4', 'M15 4.2a3.5 3.5 0 0 1 0 6.6'],
  financeiro: ['M3 17l6-6 4 4 8-8', 'M15 7h6v6'],
  relatorios: ['M5 20v-6', 'M12 20V5', 'M19 20v-10', 'M3 20h18'],
  configuracoes: ['M4 6h9m4 0h3', 'M4 12h3m4 0h9', 'M4 18h11m4 0h1', 'M15 4v4', 'M9 10v4', 'M17 16v4'],
  mais: ['M4 4h6v6H4z', 'M14 4h6v6h-6z', 'M4 14h6v6H4z', 'M14 14h6v6h-6z'],
  sair: ['M14 4h5v16h-5', 'M10 8l-4 4 4 4', 'M6 12h10'],
  suporte: ['M4 5h16v11H10l-5 4v-4H4z', 'M8 9.5h8', 'M8 12.5h5'],
};

export function Icone({ nome }: { nome: NomeIcone }) {
  return (
    <svg className="icone" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {TRACOS[nome].map((d) => <path key={d} d={d} />)}
    </svg>
  );
}
