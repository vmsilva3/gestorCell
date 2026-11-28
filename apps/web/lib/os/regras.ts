// Nova OS: o que vem do formulário vira o registro. Puro (a cifra da senha
// fica com a ação, no servidor).
import { ErroDominio, exigirImei, lerChecklistOs, lerPadrao, normalizarSerial, type ChecklistOs, type TipoOs, type TipoSenha } from '@gestorcell/core';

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
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const textoLongo = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\r\n/g, '\n').trim().slice(0, max) : '');

/** Lê a OS que veio da tela (JSON). `defeitosValidos`: a lista de defeitos ativa da loja. */
export function lerNovaOs(bruto: unknown, defeitosValidos: readonly string[], hoje: string): NovaOs {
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
    checklist: lerChecklistOs(o.checklist),
    senha: { tipo: tipoSenha, valor: valorSenha },
    acessorios: texto(o.acessorios, 300) || null,
    risco: textoLongo(o.risco, 500) || null,
    previsao,
    tecnicoId: typeof o.tecnicoId === 'string' && UUID.test(o.tecnicoId) ? o.tecnicoId : null,
  };
}
