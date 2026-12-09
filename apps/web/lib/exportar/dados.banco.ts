// Integração: exportar os dados da loja (B4) como o papel da aplicação.
// Confere que a leitura roda em todas as tabelas, que só a empresa da sessão
// aparece (RLS) e que a exportação fica na auditoria.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { criarCliente } from '../db/conexao.ts';
import { ACEITE_TESTE } from '../db/aceite-teste.ts';
import { carregarExemplos } from '../exemplos/dados.ts';
import { lerDadosExportacao, registrarExportacao } from './dados.ts';
import { arquivosDaExportacao, resumoExportacao } from './regras.ts';
import { gerarZip, lerZip } from './zip.ts';

const sql = criarCliente(undefined, { max: 2 });
const acesso = criarAcesso(sql);
let a: ContextoBanco;
let b: ContextoBanco;

async function loja(nome: string): Promise<ContextoBanco> {
  const c = await acesso.criarEmpresa({ empresa: nome, loja: 'Loja 1', usuario: 'Dono', email: `d-${randomUUID()}@exemplo.com.br`, authId: `auth|${randomUUID()}`, aceite: ACEITE_TESTE });
  return { empresaId: c.empresaId, usuarioId: c.usuarioId };
}

before(async () => {
  a = await loja('Exportar A (teste web)');
  b = await loja('Exportar B (teste web)');
  await acesso.comEmpresa(a, async (tx) => {
    await carregarExemplos(tx, a);
    await tx`insert into pessoa (empresa_id, nome, documento, whatsapp, eh_cliente) values (${a.empresaId}, 'Cliente da A', '52998224725', '11987654321', true)`;
  });
  await acesso.comEmpresa(b, (tx) => tx`insert into pessoa (empresa_id, nome, documento, eh_cliente) values (${b.empresaId}, 'Cliente da B', '11144477735', true)`);
});
after(async () => { await sql.end(); });

test('exporta tudo da loja da sessão e nada da outra loja', async () => {
  const d = await acesso.comEmpresa(a, (tx) => lerDadosExportacao(tx));
  const nomes = d.clientes.map((c) => c.nome);
  assert.ok(nomes.includes('Cliente da A'));
  assert.ok(!nomes.includes('Cliente da B'), 'cliente de outra loja não pode aparecer');
  assert.ok(d.aparelhos.length > 0 && d.aparelhos.every((x) => x.exemplo), 'aparelhos de exemplo da loja A');
  assert.ok(d.produtos.length > 0);
  assert.ok(d.aparelhos.every((x) => x.modelo && x.entradaNumero !== null));

  const zip = lerZip(gerarZip(arquivosDaExportacao('Exportar A', '09/12/2026 10:00', d)));
  const csv = zip.get('clientes-e-fornecedores.csv')!;
  assert.match(csv, /Cliente da A;Cliente;Física;529\.982\.247-25;\(11\) 98765-4321/);
  assert.doesNotMatch(csv, /Cliente da B|111\.444\.777-35/);

  const db = await acesso.comEmpresa(b, (tx) => lerDadosExportacao(tx));
  assert.deepEqual(db.clientes.map((c) => c.nome), ['Cliente da B']);
  assert.equal(db.aparelhos.length, 0);
});

test('a exportação fica na auditoria, só com a contagem de linhas', async () => {
  await acesso.comEmpresa(a, async (tx) => registrarExportacao(tx, a, resumoExportacao(await lerDadosExportacao(tx))));
  const [r] = await acesso.comEmpresa(a, (tx) => tx<{ usuario_id: string; dados: Record<string, number> }[]>`
    select usuario_id, dados from auditoria where acao = 'exportar_dados' order by id desc limit 1`);
  assert.equal(r?.usuario_id, a.usuarioId);
  assert.ok((r?.dados.clientes ?? 0) >= 1);
  assert.ok(!JSON.stringify(r?.dados).includes('Cliente da A'), 'auditoria não guarda os dados');
});
