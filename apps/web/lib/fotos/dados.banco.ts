// Integração: fotos do aparelho como o papel da aplicação, com armazém falso.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { ErroDominio } from '@gestorcell/core';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { criarCliente } from '../db/conexao.ts';
import { assinarFotos, enviarFoto, listarFotos, removerFoto, type Armazem } from './dados.ts';
import { LIMITE_FOTOS } from './regras.ts';
import { ACEITE_TESTE } from '../db/aceite-teste.ts';

const sql = criarCliente(undefined, { max: 2 });
const acesso = criarAcesso(sql);
let ctx: ContextoBanco;
let outra: ContextoBanco;
let item: string;

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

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
  ctx = await empresa('Fotos (teste web)');
  outra = await empresa('Fotos outra (teste web)');
  item = await acesso.comEmpresa(ctx, async (tx) => {
    const [loja] = await tx<{ id: string }[]>`select id from loja limit 1`;
    const [r] = await tx<{ r: { entrada_id: string } }[]>`select registrar_entrada(${tx.json({
      loja_id: loja!.id, tipo: 'ajuste', data: '2026-11-01', custos_extras: 0, total: 100000, status_inicial: 'disponivel',
      itens: [{ modelo_id: 'iphone-13-128-estelar', imei1: '356938035643809', condicao: 'seminovo', custo: 100000, custo_extra: 0 }],
    } as never)}) as r`;
    const [i] = await tx<{ id: string }[]>`select id from item_serializado where entrada_id = ${r!.r.entrada_id}`;
    return i!.id;
  });
});
after(async () => { await sql.end(); });

const q = () => ({ empresaId: ctx.empresaId, usuarioId: ctx.usuarioId });

test('envia, lista com link e remove; caminho começa pela empresa', async () => {
  const { a, guardados } = armazemFalso();
  const caminho = await acesso.comEmpresa(ctx, (tx) => enviarFoto(tx, a, item, JPEG, q()));
  assert.ok(caminho.startsWith(`${ctx.empresaId}/aparelho/${item}/`));
  assert.ok(caminho.endsWith('.jpg'));
  assert.ok(guardados.has(caminho));
  const fotos = await assinarFotos(a, await acesso.comEmpresa(ctx, (tx) => listarFotos(tx, item)));
  assert.equal(fotos.length, 1);
  assert.equal(fotos[0]!.url, `https://link/${caminho}`);
  assert.equal(fotos[0]!.quem, 'Dono');
  // outra loja não vê nem remove
  assert.deepEqual(await acesso.comEmpresa(outra, (tx) => listarFotos(tx, item)), []);
  await assert.rejects(acesso.comEmpresa(outra, (tx) => removerFoto(tx, item, fotos[0]!.id, { empresaId: outra.empresaId, usuarioId: outra.usuarioId })),
    (e: unknown) => e instanceof ErroDominio && e.codigo === 'FOTO_NAO_ENCONTRADA');
  const removido = await acesso.comEmpresa(ctx, (tx) => removerFoto(tx, item, fotos[0]!.id, q()));
  assert.equal(removido, caminho);
  assert.deepEqual(await acesso.comEmpresa(ctx, (tx) => listarFotos(tx, item)), []);
});

test('envio que falha desfaz o registro; formato errado e aparelho de outra loja são recusados', async () => {
  const { a } = armazemFalso(true);
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => enviarFoto(tx, a, item, JPEG, q())), (e: unknown) => e instanceof ErroDominio && e.codigo === 'FOTO_NAO_ENVIADA');
  const linhas = await acesso.comEmpresa(ctx, (tx) => tx<{ n: number }[]>`select count(*)::int as n from aparelho_foto`);
  assert.equal(linhas[0]!.n, 0);
  const ok = armazemFalso().a;
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => enviarFoto(tx, ok, item, new TextEncoder().encode('GIF89a'), q())),
    (e: unknown) => e instanceof ErroDominio && e.codigo === 'FOTO_FORMATO');
  await assert.rejects(acesso.comEmpresa(outra, (tx) => enviarFoto(tx, ok, item, JPEG, { empresaId: outra.empresaId, usuarioId: outra.usuarioId })),
    (e: unknown) => e instanceof ErroDominio && e.codigo === 'APARELHO_NAO_ENCONTRADO');
});

test('armazém fora do ar não derruba a ficha: a foto aparece sem link', async () => {
  const quebrado: Armazem = { ...armazemFalso().a, async links() { throw new Error('fora do ar'); } };
  const fotos = await assinarFotos(quebrado, [{ id: 'x', caminho: 'c', quando: 'q', quem: null }]);
  assert.deepEqual(fotos, [{ id: 'x', url: null, quando: 'q', quem: null }]);
});

test(`no máximo ${LIMITE_FOTOS} fotos por aparelho`, async () => {
  const { a } = armazemFalso();
  for (let i = 0; i < LIMITE_FOTOS; i++) await acesso.comEmpresa(ctx, (tx) => enviarFoto(tx, a, item, JPEG, q()));
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => enviarFoto(tx, a, item, JPEG, q())), (e: unknown) => e instanceof ErroDominio && e.codigo === 'FOTO_LIMITE');
});
