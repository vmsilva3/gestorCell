// Checklist de entrada da loja (Configurações → Checklist de entrada).
// Dois checklists: o da troca e compra de usado ("troca") e o da OS ("os").
// Os itens padrão vêm do sistema (CHECKLIST_TROCA e CHECKLIST_ENTRADA_OS);
// a loja desliga os que não usa, cria itens próprios e, na troca, escolhe
// quais são obrigatórios. O banco guarda só o que a loja mudou
// (`checklist_item`): item padrão sem ajuste vale como veio.
// "iCloud ou conta Google desvinculada" é sempre obrigatório na troca: não
// tem ajuste (o banco recusa) e o banco confere na venda e na compra.
import { ErroDominio } from './erros.ts';
import { CHECKLIST_TROCA } from './troca.ts';
import { CHECKLIST_ENTRADA_OS } from './os.ts';

export const USOS_CHECKLIST = ['troca', 'os'] as const;
export type UsoChecklist = (typeof USOS_CHECKLIST)[number];

export const ROTULO_USO_CHECKLIST: Record<UsoChecklist, { titulo: string; ajuda: string }> = {
  troca: { titulo: 'Troca e compra de usado', ajuda: 'Conferido no aparelho que a loja recebe na troca ou compra do cliente. Sem um item obrigatório, a loja não aceita o aparelho.' },
  os: { titulo: 'Ordem de serviço', ajuda: 'Conferido com o cliente na entrada do aparelho na assistência: ok, problema ou não testado.' },
};

/** Item que não se desliga nem deixa de ser obrigatório (o banco também confere). */
export const CHAVE_CONTA_DESVINCULADA = 'conta';
/** Itens próprios por checklist (cabem no limite do registro de cada troca e OS). */
export const MAXIMO_ITENS_PROPRIOS = 15;
export const MAXIMO_ROTULO_CHECKLIST = 60;

export interface ItemChecklist {
  chave: string;
  rotulo: string;
  obrigatorio: boolean;
  ativo: boolean;
  /** Veio do sistema (true) ou foi criado pela loja (false). */
  padrao: boolean;
}

/** Ajuste guardado no banco: item padrão (rótulo nulo) ou item próprio (chave p1, p2...). */
export interface AjusteChecklist {
  uso: UsoChecklist;
  chave: string;
  rotulo: string | null;
  obrigatorio: boolean;
  ativo: boolean;
}

export function ehUsoChecklist(x: unknown): x is UsoChecklist {
  return typeof x === 'string' && (USOS_CHECKLIST as readonly string[]).includes(x);
}

/** Itens padrão do sistema, na ordem em que aparecem. */
export function checklistPadrao(uso: UsoChecklist): ItemChecklist[] {
  if (uso === 'troca') return CHECKLIST_TROCA.map((i) => ({ chave: i.chave, rotulo: i.rotulo, obrigatorio: i.obrigatorio, ativo: true, padrao: true }));
  return CHECKLIST_ENTRADA_OS.map((i) => ({ chave: i.chave, rotulo: i.rotulo, obrigatorio: false, ativo: true, padrao: true }));
}

const CHAVE_PROPRIA = /^p([1-9][0-9]{0,2})$/;

/** Checklist da loja: os padrão (com o ajuste, se houver) e depois os próprios, na ordem em que foram criados. */
export function montarChecklist(uso: UsoChecklist, ajustes: readonly AjusteChecklist[]): ItemChecklist[] {
  const meus = ajustes.filter((a) => a.uso === uso);
  const porChave = new Map(meus.map((a) => [a.chave, a]));
  const padrao = checklistPadrao(uso).map((i) => {
    const a = porChave.get(i.chave);
    if (!a || i.chave === CHAVE_CONTA_DESVINCULADA) return i;
    return { ...i, ativo: a.ativo, obrigatorio: uso === 'troca' && a.obrigatorio };
  });
  const proprios = meus
    .filter((a) => CHAVE_PROPRIA.test(a.chave) && a.rotulo)
    .sort((x, y) => Number(x.chave.slice(1)) - Number(y.chave.slice(1)))
    .map((a) => ({ chave: a.chave, rotulo: a.rotulo as string, obrigatorio: uso === 'troca' && a.obrigatorio, ativo: a.ativo, padrao: false }));
  return [...padrao, ...proprios];
}

/** Checklist a partir dos nomes dos itens próprios (link público da OS, que não lê os ajustes). */
export function checklistComProprios(uso: UsoChecklist, proprios: Readonly<Record<string, string>> | null | undefined): ItemChecklist[] {
  return montarChecklist(uso, Object.entries(proprios ?? {}).map(([chave, rotulo]) => ({ uso, chave, rotulo, obrigatorio: false, ativo: true })));
}

/** Só os ativos: o que aparece para conferir numa troca, compra ou OS nova. */
export function itensAtivos(itens: readonly ItemChecklist[]): ItemChecklist[] {
  return itens.filter((i) => i.ativo);
}

/**
 * Itens para mostrar num registro já salvo: os que foram conferidos nele
 * (mesmo que a loja tenha desligado depois). Registro sem nenhuma chave
 * conhecida mostra os ativos.
 */
export function itensDoRegistro(itens: readonly ItemChecklist[], bruto: unknown): ItemChecklist[] {
  const o = typeof bruto === 'object' && bruto !== null ? (bruto as Record<string, unknown>) : {};
  const conferidos = itens.filter((i) => Object.hasOwn(o, i.chave));
  return conferidos.length ? conferidos : itensAtivos(itens);
}

/** Nome de um item novo: espaços juntados, de 1 a 60 caracteres. */
export function limparRotuloChecklist(x: unknown): string | null {
  if (typeof x !== 'string') return null;
  const t = x.replace(/\s+/g, ' ').trim();
  return t.length >= 1 && t.length <= MAXIMO_ROTULO_CHECKLIST ? t : null;
}

/** Chave do próximo item próprio (p1, p2...). Recusa nome repetido e passar do limite. */
export function chaveDoItemNovo(uso: UsoChecklist, ajustes: readonly AjusteChecklist[], rotulo: string): string {
  const itens = montarChecklist(uso, ajustes);
  if (itens.some((i) => i.rotulo.toLocaleLowerCase('pt-BR') === rotulo.toLocaleLowerCase('pt-BR'))) {
    throw new ErroDominio('ITEM_REPETIDO', `"${rotulo}" já está no checklist. Se estiver desligado, ligue de novo.`);
  }
  const numeros = ajustes.filter((a) => a.uso === uso).map((a) => CHAVE_PROPRIA.exec(a.chave)?.[1]).filter(Boolean).map(Number);
  if (numeros.length >= MAXIMO_ITENS_PROPRIOS) {
    throw new ErroDominio('CHECKLIST_CHEIO', `O checklist aceita até ${MAXIMO_ITENS_PROPRIOS} itens próprios. Desligue um que não usa em vez de criar outro.`);
  }
  return `p${Math.max(0, ...numeros) + 1}`;
}

/** Confere uma mudança num item: a conta desvinculada não muda e só a troca tem obrigatório. */
export function conferirAjusteChecklist(uso: UsoChecklist, chave: string, mudanca: { ativo: boolean; obrigatorio: boolean }): void {
  if (uso === 'troca' && chave === CHAVE_CONTA_DESVINCULADA) {
    throw new ErroDominio('ITEM_FIXO', 'A conta (iCloud ou Google) desvinculada é sempre conferida: aparelho com conta vinculada fica bloqueado e não revende.');
  }
  if (uso === 'os' && mudanca.obrigatorio) {
    throw new ErroDominio('OS_SEM_OBRIGATORIO', 'No checklist da OS nada é obrigatório: o técnico marca "não testado" quando o aparelho não liga.');
  }
}
