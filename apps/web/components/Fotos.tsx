'use client';

import { startTransition, useActionState, useEffect, useRef, useState } from 'react';
import { enviarFotoAcao, removerFotoAcao, type EstadoFoto } from '@/lib/fotos/acoes.ts';
import type { Foto } from '@/lib/fotos/dados.ts';
import { LIMITE_FOTOS, medidaReduzida, type AlvoFoto } from '@/lib/fotos/regras.ts';

/** Reduz no navegador (lado maior 1600 px, JPEG): foto de celular de 4 MB vira ~300 KB. Também converte HEIC onde o navegador sabe abrir. */
async function reduzir(arquivo: File): Promise<Blob> {
  try {
    const img = await createImageBitmap(arquivo, { imageOrientation: 'from-image' });
    const { largura, altura } = medidaReduzida(img.width, img.height);
    const tela = document.createElement('canvas');
    tela.width = largura;
    tela.height = altura;
    tela.getContext('2d')?.drawImage(img, 0, 0, largura, altura);
    img.close();
    const blob = await new Promise<Blob | null>((ok) => tela.toBlob(ok, 'image/jpeg', 0.82));
    return blob ?? arquivo;
  } catch {
    // o navegador não abriu a imagem: manda como veio e o servidor diz se aceita
    return arquivo;
  }
}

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
    const blob = await reduzir(arquivo);
    setPreparando(false);
    const form = new FormData();
    form.set('id', itemId);
    form.set('alvo', alvo);
    form.set('foto', blob, 'foto.jpg');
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
                  <button type="submit" className="link-botao" aria-label={`Remover foto ${i + 1}`}>Remover</button>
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
