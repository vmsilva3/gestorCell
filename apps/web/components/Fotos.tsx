'use client';

import { startTransition, useActionState, useEffect, useRef, useState } from 'react';
import { enviarFotoAcao, removerFotoAcao, type EstadoFoto } from '@/lib/fotos/acoes.ts';
import type { Foto } from '@/lib/fotos/dados.ts';
import { reduzirImagem } from '@/lib/fotos/reduzir.ts';
import { LIMITE_FOTOS, nomeDoArquivo, type AlvoFoto } from '@/lib/fotos/regras.ts';

const TEXTOS = {
  aparelho: { vazio: 'Nenhuma foto. Fotografe o estado do aparelho: tela, laterais e marcas de uso.', alt: 'do aparelho', campo: 'nova-foto' },
  os: { vazio: 'Nenhuma foto. Fotografe como o aparelho chegou: tela, laterais, marcas e o defeito.', alt: 'da OS', campo: 'nova-foto-os' },
} as const;

/** Fotos de um aparelho do estoque ou de uma OS (no celular, abre a câmera traseira). */
export function Fotos({ itemId, fotos, podeEditar, alvo = 'aparelho', camera = false, titulo = true }: {
  itemId: string; fotos: Foto[]; podeEditar: boolean; alvo?: AlvoFoto; camera?: boolean; titulo?: boolean;
}) {
  const t = TEXTOS[alvo];
  const [estado, acao, enviando] = useActionState<EstadoFoto, FormData>(enviarFotoAcao, {});
  const [preparando, setPreparando] = useState(false);
  const campo = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!enviando && campo.current) campo.current.value = '';
  }, [estado.vez, enviando]);

  async function escolher(lista: FileList | null) {
    const arquivo = lista?.[0];
    if (!arquivo) return;
    setPreparando(true);
    // lado maior 1.280 px em WebP (JPEG onde não houver): foto de celular de 4 MB vira ~100 a 150 KB (antes ~300 KB)
    const blob = await reduzirImagem(arquivo);
    setPreparando(false);
    const form = new FormData();
    form.set('id', itemId);
    form.set('alvo', alvo);
    form.set('foto', blob, nomeDoArquivo('foto', blob.type));
    startTransition(() => acao(form));
  }

  const cheio = fotos.length >= LIMITE_FOTOS;
  const ocupado = enviando || preparando;

  return (
    <section className="painel" aria-labelledby={`t-fotos-${alvo}`}>
      <h2 id={`t-fotos-${alvo}`} className={titulo ? undefined : 'visualmente-oculto'}>Fotos <span className="discreto numero">{fotos.length} de {LIMITE_FOTOS}</span></h2>
      {fotos.length === 0 ? <p className="estado-vazio">{t.vazio}</p> : (
        <ul className="grade-fotos">
          {fotos.map((f, i) => (
            <li key={f.id} className="foto">
              {f.url ? (
                <a href={f.url} target="_blank" rel="noopener noreferrer" aria-label={`Abrir foto ${i + 1} em tamanho grande`}>
                  {/* link assinado e temporário: next/image não ajuda aqui */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={f.url} alt={`Foto ${i + 1} ${t.alt}`} loading="lazy" decoding="async" />
                </a>
              ) : <div className="foto-indisponivel">Foto indisponível agora</div>}
              <span className="discreto">{f.quando}{f.quem ? ` · ${f.quem}` : ''}</span>
              {podeEditar ? (
                <form action={removerFotoAcao}>
                  <input type="hidden" name="id" value={itemId} />
                  <input type="hidden" name="alvo" value={alvo} />
                  <input type="hidden" name="foto" value={f.id} />
                  <button type="submit" className="link-botao link-perigo" aria-label={`Remover foto ${i + 1}`}>Remover</button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {podeEditar ? (
        <div className="campo">
          <input id={t.campo} ref={campo} type="file" accept="image/*" {...(camera ? { capture: 'environment' as const } : {})} className="visualmente-oculto" disabled={cheio || ocupado}
            onChange={(e) => { void escolher(e.target.files); }} />
          <label htmlFor={t.campo} className={cheio || ocupado ? 'botao-neutro botao-pequeno desabilitado' : 'botao-neutro botao-pequeno'}>
            {preparando ? 'Preparando a foto…' : enviando ? 'Enviando…' : camera ? 'Tirar foto' : 'Adicionar foto'}
          </label>
          {cheio ? <p className="ajuda">Limite de {LIMITE_FOTOS} fotos. Remova uma para adicionar outra.</p> : null}
          <p className={estado.erro ? 'erro' : 'ajuda'} role="status" aria-live="polite">{estado.erro ?? estado.ok ?? ''}</p>
        </div>
      ) : null}
    </section>
  );
}
