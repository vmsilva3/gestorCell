'use client';

import { useActionState, useState } from 'react';
import { CampoArquivo } from '@/components/CampoArquivo.tsx';
import { Formulario } from '@/components/Formulario.tsx';
import { reduzirImagem } from '@/lib/fotos/reduzir.ts';
import { nomeDoArquivo, REDUCAO_LOGO } from '@/lib/fotos/regras.ts';
import { enviarLogoAcao, removerLogoAcao, type EstadoEtiquetas } from '@/lib/etiquetas/acoes.ts';

export function PainelLogo({ logo, podeEditar }: { logo: string | null; podeEditar: boolean }) {
  const [estado, acao, enviando] = useActionState<EstadoEtiquetas, FormData>(enviarLogoAcao, {});
  const [preparando, setPreparando] = useState(false);

  /** Lado maior de 800 px, em WebP ou PNG (mantém o fundo transparente). */
  async function preparar(dados: FormData): Promise<FormData> {
    const arquivo = dados.get('logo');
    if (!(arquivo instanceof File) || arquivo.size === 0) return dados;
    setPreparando(true);
    const blob = await reduzirImagem(arquivo, REDUCAO_LOGO);
    setPreparando(false);
    dados.set('logo', blob, nomeDoArquivo('logo', blob.type));
    return dados;
  }
  return (
    <div className="painel-logo" aria-labelledby="t-logo">
      <h3 id="t-logo">Logo da loja</h3>
      <div className="linha-logo">
        {logo ? <img src={logo} alt="Logo da loja" className="logo-atual" /> : <p className="discreto">Nenhuma logo enviada.</p>}
        {podeEditar && logo ? (
          <form action={removerLogoAcao}><button type="submit" className="link-acao">Remover logo</button></form>
        ) : null}
      </div>
      {podeEditar ? (
        <Formulario action={acao} estado={estado} limparAoSalvar preparar={preparar} className="formulario-logo">
          <div className="linha-acao">
            <CampoArquivo id="arquivo-logo" name="logo" accept="image/jpeg,image/png,image/webp" required botao="Escolher imagem"
              rotulo={`${logo ? 'Trocar a logo' : 'Enviar a logo'} (JPG, PNG ou WebP; fundo branco sai melhor)`} />
            <button type="submit" className="botao-neutro botao-pequeno" disabled={enviando || preparando}>{preparando ? 'Preparando…' : enviando ? 'Enviando…' : 'Guardar logo'}</button>
          </div>
          {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
          {estado.ok ? <p className="aviso-ok" role="status">{estado.ok}</p> : null}
        </Formulario>
      ) : null}
    </div>
  );
}
