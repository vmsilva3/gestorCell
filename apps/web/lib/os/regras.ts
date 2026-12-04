// Nova OS: o que vem do formulário vira o registro. Puro (a cifra da senha
// fica com a ação, no servidor).
import { CHECKLIST_ENTRADA_OS, ErroDominio, exigirImei, lerChecklistOs, lerItemOrcamento, lerPadrao, montarRiscoOs, normalizarSerial, type ChecklistOs, type TipoOs, type TipoSenha } from '@gestorcell/core';
import type { ItemNovo } from './orcamento.ts';

export interface NovaOs {
  tipo: TipoOs;
  osOrigemNumero: number | null;
  clienteId: string;
  itemId: string | null;
  modeloId: string | null;
  aparelho: string;
  imei: string | null;
  serial: string | null;
  defeitos: string[];
  relato: string | null;
  checklist: ChecklistOs;
  senha: { tipo: TipoSenha; valor: string | null };
  acessorios: string | null;
  risco: string | null;
  previsao: string | null;
  tecnicoId: string | null;
  /** Passo 3 (opcional): itens do orçamento; com itens, a OS já nasce enviada para aprovação. */
  orcamento: ItemNovo[];
}

/** Até quantos itens o orçamento entra junto com a OS (o resto, na ficha). */
export const MAX_ITENS_NOVA_OS = 20;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const textoLongo = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\r\n/g, '\n').trim().slice(0, max) : '');

/** Lê a OS que veio da tela (JSON). `defeitosValidos`: a lista de defeitos ativa da loja. */
/** `checklist`: itens ativos do checklist da OS da loja (Configurações). */
export function lerNovaOs(bruto: unknown, defeitosValidos: readonly string[], hoje: string, checklist: readonly { chave: string }[] = CHECKLIST_ENTRADA_OS): NovaOs {
  const o = (typeof bruto === 'object' && bruto !== null ? bruto : {}) as Record<string, unknown>;
  const clienteId = typeof o.clienteId === 'string' && UUID.test(o.clienteId) ? o.clienteId : '';
  if (!clienteId) throw new ErroDominio('OS_SEM_CLIENTE', 'Escolha ou cadastre o cliente.');
  const aparelho = texto(o.aparelho, 120);
  if (aparelho.length < 2) throw new ErroDominio('OS_SEM_APARELHO', 'Informe o aparelho (modelo).');

  const imeiTexto = texto(o.imei, 30);
  const serialTexto = texto(o.serial, 30);
  const imei = imeiTexto ? exigirImei(imeiTexto) : null;
  const serial = !imei && serialTexto ? normalizarSerial(serialTexto) : null;

  const tipo: TipoOs = o.tipo === 'garantia' ? 'garantia' : 'nova';
  const origem = typeof o.osOrigemNumero === 'number' && Number.isSafeInteger(o.osOrigemNumero) && o.osOrigemNumero > 0 ? o.osOrigemNumero : null;
  if (tipo === 'garantia' && origem === null) throw new ErroDominio('OS_SEM_ORIGEM', 'Retorno em garantia: informe o número da OS original.');

  const defeitos = (Array.isArray(o.defeitos) ? o.defeitos : []).filter((d): d is string => typeof d === 'string' && defeitosValidos.includes(d)).slice(0, 10);
  const relato = textoLongo(o.relato, 1000) || null;
  if (defeitos.length === 0 && !relato) throw new ErroDominio('OS_SEM_DEFEITO', 'Marque o defeito ou escreva o que o cliente relatou.');

  const tipoSenha: TipoSenha = o.senhaTipo === 'senha' || o.senhaTipo === 'padrao' ? o.senhaTipo : 'nenhuma';
  let valorSenha: string | null = null;
  if (tipoSenha === 'senha') {
    valorSenha = typeof o.senhaValor === 'string' ? o.senhaValor.trim().slice(0, 64) : '';
    if (!valorSenha) throw new ErroDominio('SENHA_VAZIA', 'Digite a senha do aparelho ou marque "Sem senha".');
  } else if (tipoSenha === 'padrao') {
    valorSenha = lerPadrao(typeof o.senhaValor === 'string' ? o.senhaValor : '');
  }

  const previsao = typeof o.previsao === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.previsao) ? o.previsao : null;
  if (previsao && previsao < hoje) throw new ErroDominio('PREVISAO_PASSADA', 'A previsão de entrega não pode ser antes de hoje.');

  return {
    tipo, osOrigemNumero: tipo === 'garantia' ? origem : null, clienteId,
    itemId: typeof o.itemId === 'string' && UUID.test(o.itemId) ? o.itemId : null,
    modeloId: typeof o.modeloId === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(o.modeloId) ? o.modeloId : null,
    aparelho, imei, serial, defeitos, relato,
    checklist: lerChecklistOs(o.checklist, checklist),
    senha: { tipo: tipoSenha, valor: valorSenha },
    acessorios: texto(o.acessorios, 300) || null,
    // pílulas de risco e texto livre viram um texto só (o que o comprovante mostra)
    risco: montarRiscoOs(Array.isArray(o.riscos) ? o.riscos.filter((r): r is string => typeof r === 'string') : [], textoLongo(o.risco, 500)),
    previsao,
    tecnicoId: typeof o.tecnicoId === 'string' && UUID.test(o.tecnicoId) ? o.tecnicoId : null,
    orcamento: lerItensNovaOs(o.orcamento),
  };
}

/** Itens do passo Orçamento: preço e quantidade conferidos no core; nome vem do cadastro na gravação. */
export function lerItensNovaOs(bruto: unknown): ItemNovo[] {
  const lista = Array.isArray(bruto) ? bruto : [];
  if (lista.length > MAX_ITENS_NOVA_OS) {
    throw new ErroDominio('ORCAMENTO_GRANDE', `Até ${MAX_ITENS_NOVA_OS} itens ao abrir a OS. Inclua o resto depois, na ficha.`);
  }
  return lista.map((b) => {
    const i = (typeof b === 'object' && b !== null ? b : {}) as Record<string, unknown>;
    const item = lerItemOrcamento({ tipo: String(i.tipo ?? ''), quantidade: String(i.quantidade ?? ''), preco: String(i.preco ?? '') });
    if (item.tipo === 'peca') {
      if (typeof i.produtoId !== 'string' || !UUID.test(i.produtoId)) throw new ErroDominio('PRODUTO_NAO_ENCONTRADO', 'Escolha a peça na busca.');
      return { tipo: 'peca', produtoId: i.produtoId, item };
    }
    const servicoId = typeof i.servicoId === 'string' && UUID.test(i.servicoId) ? i.servicoId : null;
    return { tipo: 'servico', servicoId, descricao: servicoId ? '' : texto(i.descricao, 120), item };
  });
}
