// Só para os testes de integração (*.banco.ts): o aceite dos termos que o
// cadastro grava junto com a empresa.
import { VERSAO_TERMOS } from '../termos/regras.ts';
import type { AceiteCadastro } from './acesso.ts';

export const ACEITE_TESTE: AceiteCadastro = { versao: VERSAO_TERMOS, aceitoEm: new Date().toISOString(), ip: null, navegador: null };
