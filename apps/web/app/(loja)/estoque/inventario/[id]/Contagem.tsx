import Link from 'next/link';
import { validarImei } from '@gestorcell/core';
import { EtiquetaImei } from '@/components/EtiquetaImei.tsx';
import type { LinhaContagem, SituacaoContagem } from '@/lib/inventario/regras.ts';

const CLASSE_SELO: Record<SituacaoContagem, string> = {
  encontrado: 'selo-contagem selo-encontrado',
  faltando: 'selo-contagem selo-faltando',
  fora_da_loja: 'selo-contagem selo-fora-loja',
  divergente: 'selo-contagem selo-divergente',
  fora_do_sistema: 'selo-contagem selo-divergente',
};

export function SeloContagem({ l, curto = false }: { l: LinhaContagem; curto?: boolean }) {
  const texto = curto && l.situacao === 'divergente' && l.noSistema ? `Consta ${l.noSistema.toLowerCase()}` : l.rotulo;
  return <span className={CLASSE_SELO[l.situacao]}>{texto}</span>;
}

/** O código da leitura como etiqueta amarela (IMEI) ou número de série. */
export function CodigoContagem({ codigo }: { codigo: string | null }) {
  if (!codigo) return <span className="discreto">—</span>;
  return validarImei(codigo).ok ? <EtiquetaImei imei={codigo} /> : <EtiquetaImei imei={null} serial={codigo} />;
}

/** Tabela do computador: Modelo, IMEI, No sistema, Na contagem. */
export function TabelaContagem({ linhas }: { linhas: LinhaContagem[] }) {
  if (linhas.length === 0) return <p className="estado-vazio">Nenhum aparelho no estoque desta loja.</p>;
  return (
    <div className="tabela-rolavel">
      <table className="tabela tabela-contagem">
        <thead><tr><th scope="col">Modelo</th><th scope="col">IMEI</th><th scope="col">No sistema</th><th scope="col">Na contagem</th></tr></thead>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.chave}>
              <td data-rotulo="Modelo">{l.id ? <Link href={`/estoque/${l.id}`}>{l.nome}</Link> : l.nome}</td>
              <td data-rotulo="IMEI"><CodigoContagem codigo={l.codigo} /></td>
              <td data-rotulo="No sistema">{l.noSistema ?? '—'}</td>
              <td data-rotulo="Na contagem"><SeloContagem l={l} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Lista do celular "Precisa de atenção": faltando, bipado fora do estoque e código desconhecido. */
export function ListaAtencao({ linhas, podeBaixa, limite = 30 }: { linhas: LinhaContagem[]; podeBaixa: boolean; limite?: number }) {
  if (linhas.length === 0) return <p className="estado-vazio">Nada precisa de atenção.</p>;
  const mostrar = linhas.slice(0, limite);
  return (
    <>
      <ul className="lista-atencao">
        {mostrar.map((l) => (
          <li key={l.chave} className="cartao-atencao">
            <span className="forte">{l.nome}</span>
            <CodigoContagem codigo={l.codigo} />
            <div className="cartao-atencao-rodape">
              <SeloContagem l={l} curto />
              {l.id && l.situacao === 'faltando' && podeBaixa
                ? <Link href={`/estoque/${l.id}#t-baixa`} className="botao-neutro botao-baixa-item">Registrar baixa</Link>
                : l.id ? <Link href={`/estoque/${l.id}`} className="link-ficha">Abrir ficha</Link> : null}
            </div>
          </li>
        ))}
      </ul>
      {linhas.length > limite ? <p className="discreto">E mais {linhas.length - limite}. A lista toda está no resultado.</p> : null}
    </>
  );
}
