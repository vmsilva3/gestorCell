// Modelos de e-mail do Supabase (supabase/templates): link intacto, logo em
// PNG que existe no site e contraste de leitura (WCAG AA: 4,5) nos dois temas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ler = (caminho: string) => readFileSync(fileURLToPath(new URL(caminho, import.meta.url)));
const MODELOS = { confirmacao: 'signup', convite: 'invite', recuperacao: 'recovery' };

function luz(cor: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(cor.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contraste(a: string, b: string) {
  const [x, y] = [luz(a), luz(b)].sort((m, n) => n - m) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

for (const [nome, tipo] of Object.entries(MODELOS)) {
  const html = ler(`../../../../supabase/templates/${nome}.html`).toString('utf8');

  test(`e-mail ${nome}: um link só, com as variáveis do Supabase`, () => {
    assert.deepEqual([...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]), [
      `{{ .SiteURL }}/auth/aceitar?token_hash={{ .TokenHash }}&amp;type=${tipo}`,
    ]);
    assert.equal(html.match(/\{\{/g)?.length, 2);
  });

  test(`e-mail ${nome}: logo em PNG do site, com texto alternativo`, () => {
    const imagens = [...html.matchAll(/<img [^>]*>/g)].map((m) => m[0]);
    assert.equal(imagens.length, 1);
    assert.match(imagens[0]!, /alt="Givtec"/);
    const arquivo = imagens[0]!.match(/src="https:\/\/givtec\.com\.br\/([^"]+\.png)"/)?.[1];
    assert.ok(arquivo, 'o logo precisa ser um PNG em https://givtec.com.br');
    assert.equal(ler(`../../public/${arquivo}`).subarray(1, 4).toString(), 'PNG');
  });

  test(`e-mail ${nome}: contraste nos temas claro e escuro`, () => {
    // Cor de cada classe: no claro, a que está na tag; no escuro, a do <style>.
    const claro = (classe: string, prop: string) =>
      [...html.matchAll(new RegExp(`class="${classe}"[^>]*[";]${prop}:(#[0-9A-F]{6})`, 'g'))].at(-1)?.[1];
    const escuro = (classe: string, prop: string) =>
      html.match(new RegExp(`\\.${classe}\\b[^{}]*\\{[^}]*(?<!-)\\b${prop}: (#[0-9A-F]{6})`))?.[1];
    for (const cor of [claro, escuro]) {
      const cartao = cor('cartao', 'background-color');
      const pares = [
        ['titulo', cor('titulo', 'color'), cartao], ['texto', cor('texto', 'color'), cartao], ['aviso', cor('aviso', 'color'), cartao],
        ['botao', cor('botao', 'color'), cor('botao', 'background-color')],
      ] as const;
      for (const [parte, letra, fundo] of pares) {
        assert.ok(letra && fundo, `${parte}: cor não encontrada`);
        assert.ok(contraste(letra, fundo) >= 4.5, `${parte}: ${letra} em ${fundo} dá ${contraste(letra, fundo).toFixed(2)}`);
        if (process.env.VER_CONTRASTE) console.log(cor.name, parte, letra, fundo, contraste(letra, fundo).toFixed(2));
      }
    }
  });
}
