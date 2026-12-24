// Botão de texto (link-botao) é verde; vermelho (link-perigo) só no que apaga,
// desativa ou cancela de vez. Confere o CSS e cada botão das telas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const css = readFileSync(join(raiz, 'app/globais.css'), 'utf8');

function arquivos(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) return arquivos(caminho);
    return caminho.endsWith('.tsx') ? [caminho] : [];
  });
}

/** O que apaga ou não volta. "Cancelar" só conta quando grava: o que fecha formulário é ação comum. */
function apaga(botao: string): boolean {
  if (/\b(Remover|Descartar|Limpar|Desativar|Desligar)\b|Tirar pagamento|Desfazer compra|Gerar link novo/.test(botao)) return true;
  return /\bCancelar\b/.test(botao) && /^<Confirmar|type="submit"/.test(botao);
}

test('globais.css: link-botao nasce verde e só link-perigo é vermelho', () => {
  assert.match(css, /^\.link-botao \{[^}]*color: var\(--verde-escuro\)/m);
  assert.match(css, /^\.link-botao\.link-perigo \{ color: var\(--alerta\); \}/m);
});

test('nas telas, vermelho só no botão que apaga, e todo botão que apaga é vermelho', () => {
  const erros: string[] = [];
  let vistos = 0;
  for (const arq of [...arquivos(join(raiz, 'app')), ...arquivos(join(raiz, 'components'))]) {
    const fonte = readFileSync(arq, 'utf8');
    for (const m of fonte.matchAll(/<(button|Link|Confirmar)\b(?:(?!<\/\1>)[\s\S])*<\/\1>/g)) {
      const botao = m[0];
      if (!botao.includes('link-botao')) continue;
      vistos += 1;
      if (apaga(botao) !== botao.includes('link-perigo')) erros.push(`${relative(raiz, arq)}: ${botao.slice(0, 160)}`);
    }
  }
  const usos = [...arquivos(join(raiz, 'app')), ...arquivos(join(raiz, 'components'))]
    .filter((a) => readFileSync(a, 'utf8').includes('link-botao')).length;
  assert.ok(vistos >= usos, 'a leitura dos botões deixou telas de fora');
  assert.deepEqual(erros, []);
});
