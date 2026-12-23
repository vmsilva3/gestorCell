import type { Metadata } from 'next';
import Link from 'next/link';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { caixaAbertoId } from '@/lib/caixa/dados.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { configDaEntrada, opcoesDaEntrada } from '@/lib/entrada/salvar.ts';
import { lerMapa } from '@/lib/importacao/dados.ts';
import { FormularioEntrada, type TipoInicial } from './FormularioEntrada.tsx';

export const metadata: Metadata = { title: 'Entrada de aparelhos · Givtec' };

export default async function Entrada({ searchParams }: { searchParams: Promise<{ importar?: string; tipo?: string }> }) {
  const s = await exigirPermissaoTela('estoque.entrada');
  const [opcoes, mapaPlanilha, caixa, config] = await comEmpresa(contexto(s), async (tx) => [await opcoesDaEntrada(tx), await lerMapa(tx, 'entrada_aparelhos'), await caixaAbertoId(tx), await configDaEntrada(tx)] as const);
  const { importar, tipo } = await searchParams;
  // o primeiro acesso abre direto em "Estoque que já tenho" (?tipo=ajuste)
  const tipoInicial: TipoInicial = tipo === 'cliente' || tipo === 'ajuste' ? tipo : 'compra';
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  return (
    <div className="pagina pagina-larga">
      <header className="cabecalho-pagina">
        <Link href="/estoque" className="voltar">‹ Estoque</Link>
        <h1>Entrada de aparelhos</h1>
        <p className="discreto">Uma tela só: ao salvar, o sistema cria os aparelhos no estoque e o pagamento (conta do fornecedor ou saída do caixa).</p>
      </header>
      <FormularioEntrada empresaId={s.empresaId} usuarioId={s.usuarioId} opcoes={{ fornecedores: opcoes.fornecedores, modelos: opcoes.modelos, marcas: opcoes.marcas, contas: opcoes.contas, contaPadrao: opcoes.contaPadrao }} hoje={hoje} mapaPlanilha={mapaPlanilha} abrirImportar={importar === '1'} tipoInicial={tipoInicial} caixaAberto={caixa !== null} config={config} />
    </div>
  );
}
