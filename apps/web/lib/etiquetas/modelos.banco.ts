// Integração: modelos de etiqueta e logo da loja como o papel da aplicação.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { ErroDominio } from '@gestorcell/core';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { criarCliente } from '../db/conexao.ts';
import type { Armazem } from '../fotos/dados.ts';
import { caminhoDaLogo, escolherModelo, listarModelos, removerLogo, salvarModelo, tornarPadrao, trocarLogo } from './modelos.ts';
import { ACEITE_TESTE } from '../db/aceite-teste.ts';

const sql = criarCliente(undefined, { max: 2 });
const acesso = criarAcesso(sql);
let ctx: ContextoBanco;
let outra: ContextoBanco;

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2]);

function armazemFalso(falharEnvio = false) {
  const guardados = new Map<string, Uint8Array>();
  const a: Armazem = {
    async enviar(caminho, bytes) {
      if (falharEnvio) throw new ErroDominio('FOTO_NAO_ENVIADA', 'falhou');
      guardados.set(caminho, bytes);
    },
    async apagar(caminhos) { for (const c of caminhos) guardados.delete(c); },
    async links(caminhos) { return new Map(caminhos.map((c) => [c, `https://link/${c}`])); },
  };
  return { a, guardados };
}

async function empresa(nome: string) {
  const c = await acesso.criarEmpresa({ empresa: nome, loja: 'Loja 1', usuario: 'Dono', email: 'd@exemplo.com.br', authId: `auth|${randomUUID()}`, aceite: ACEITE_TESTE });
  return { empresaId: c.empresaId, usuarioId: c.usuarioId };
}

before(async () => {
  ctx = await empresa('Etiquetas (teste web)');
  outra = await empresa('Etiquetas outra (teste web)');
});
after(async () => { await sql.end(); });

const q = () => ({ empresaId: ctx.empresaId, usuarioId: ctx.usuarioId });
const base = { uso: 'aparelho', tamanho: '100x50', campos: ['modelo', 'preco', 'parcelado', 'qr'], parcelas: '12', copias: '2' };

test('loja nasce com Vitrine, Acessórios e Interna; o padrão de cada uso é escolhido', async () => {
  const modelos = await acesso.comEmpresa(ctx, (tx) => listarModelos(tx));
  assert.deepEqual(modelos.map((m) => m.nome), ['Vitrine', 'Interna', 'Acessórios']);
  assert.equal(escolherModelo(modelos, 'aparelho', null)?.nome, 'Vitrine');
  assert.equal(escolherModelo(modelos, 'produto', null)?.nome, 'Acessórios');
  // id de outro uso não vale: volta o padrão
  const interna = modelos.find((m) => m.nome === 'Interna')!;
  assert.equal(escolherModelo(modelos, 'produto', interna.id)?.nome, 'Acessórios');
  assert.equal(escolherModelo(modelos, 'aparelho', interna.id)?.nome, 'Interna');
});

test('cria, altera, recusa nome repetido e troca o padrão; só na própria empresa', async () => {
  const id = await acesso.comEmpresa(ctx, (tx) => salvarModelo(tx, null, { ...base, nome: 'Vitrine grande' }, q()));
  let modelos = await acesso.comEmpresa(ctx, (tx) => listarModelos(tx));
  const novo = modelos.find((m) => m.id === id)!;
  assert.deepEqual({ ...novo, id: '' }, { id: '', nome: 'Vitrine grande', uso: 'aparelho', tamanho: '100x50', campos: ['modelo', 'preco', 'parcelado', 'qr'], parcelas: 12, copias: 2, padrao: false });

  await acesso.comEmpresa(ctx, (tx) => salvarModelo(tx, id, { ...base, nome: 'Vitrine G', tamanho: '60x40', copias: '1' }, q()));
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => salvarModelo(tx, null, { ...base, nome: 'vitrine' }, q())), { codigo: 'MODELO_REPETIDO' });
  // o uso não muda depois de criado
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => salvarModelo(tx, id, { ...base, uso: 'produto', campos: ['modelo'], nome: 'X' }, q())), { codigo: 'MODELO_NAO_ENCONTRADO' });

  await acesso.comEmpresa(ctx, (tx) => tornarPadrao(tx, id, q()));
  modelos = await acesso.comEmpresa(ctx, (tx) => listarModelos(tx));
  assert.deepEqual(modelos.filter((m) => m.padrao).map((m) => m.nome).sort(), ['Acessórios', 'Vitrine G']);

  // outra empresa não vê nem altera
  const daOutra = await acesso.comEmpresa(outra, (tx) => listarModelos(tx));
  assert.ok(!daOutra.some((m) => m.id === id));
  await assert.rejects(acesso.comEmpresa(outra, (tx) => tornarPadrao(tx, id, { empresaId: outra.empresaId, usuarioId: outra.usuarioId })), { codigo: 'MODELO_NAO_ENCONTRADO' });
  const [{ n } = { n: 0 }] = await acesso.comEmpresa(ctx, (tx) => tx<{ n: number }[]>`select count(*)::int as n from auditoria where entidade = 'modelo_etiqueta'`);
  assert.equal(n, 3);
});

test('logo: guarda na pasta da empresa, troca devolvendo a antiga e remove', async () => {
  const { a, guardados } = armazemFalso();
  assert.equal(await acesso.comEmpresa(ctx, (tx) => trocarLogo(tx, a, PNG, q())), null);
  const primeira = await acesso.comEmpresa(ctx, (tx) => caminhoDaLogo(tx));
  assert.match(primeira ?? '', new RegExp(`^${ctx.empresaId}/logo/[0-9a-f-]{36}\\.png$`));
  assert.ok(guardados.has(primeira!));
  const antiga = await acesso.comEmpresa(ctx, (tx) => trocarLogo(tx, a, PNG, q()));
  assert.equal(antiga, primeira);
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => trocarLogo(tx, a, new Uint8Array([1, 2, 3]), q())), { codigo: 'LOGO_FORMATO' });
  // envio que falha desfaz a troca
  const atual = await acesso.comEmpresa(ctx, (tx) => caminhoDaLogo(tx));
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => trocarLogo(tx, armazemFalso(true).a, PNG, q())), { codigo: 'FOTO_NAO_ENVIADA' });
  assert.equal(await acesso.comEmpresa(ctx, (tx) => caminhoDaLogo(tx)), atual);
  assert.equal(await acesso.comEmpresa(ctx, (tx) => removerLogo(tx, q())), atual);
  assert.equal(await acesso.comEmpresa(ctx, (tx) => caminhoDaLogo(tx)), null);
  assert.equal(await acesso.comEmpresa(outra, (tx) => caminhoDaLogo(tx)), null);
});
