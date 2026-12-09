import type { Metadata } from 'next';
import { exigirPlataforma } from '@/lib/auth/sessao.ts';
import { lojasParaLiberar } from '@/lib/db/index.ts';
import { decidirLoja } from '@/lib/plataforma/acoes.ts';
import { linkWhatsapp } from '@/lib/recibo/regras.ts';

export const metadata: Metadata = { title: 'Aprovar lojas · GestorCell', robots: { index: false } };

const QUANDO = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

const AVISOS: Record<string, { ok: boolean; texto: string }> = {
  aprovada: { ok: true, texto: 'Loja aprovada. No próximo acesso, o sistema abre para ela.' },
  recusada: { ok: true, texto: 'Loja recusada. Ela continua na lista e pode ser aprovada depois.' },
  LOJA_JA_LIBERADA: { ok: false, texto: 'Esta loja já tinha sido aprovada.' },
  LOJA_NAO_ENCONTRADA: { ok: false, texto: 'Esta loja não existe mais.' },
};

// Tela nova (não existe no protótipo), só de quem administra o GestorCell
// (B7). Para os outros, não existe (404). Mostra as lojas esperando e as
// recusadas, da mais antiga para a mais nova.
export default async function AprovarLojas({ searchParams }: { searchParams: Promise<{ aviso?: string }> }) {
  const login = await exigirPlataforma();
  const [lojas, { aviso }] = await Promise.all([lojasParaLiberar(login.email), searchParams]);
  const msg = aviso ? AVISOS[aviso] : undefined;
  const esperando = lojas.filter((l) => l.situacao === 'aguardando');
  const recusadas = lojas.filter((l) => l.situacao === 'recusada');
  return (
    <main className="pagina-aprovar">
      <h1>Aprovar lojas</h1>
      <p className="discreto">
        Lojas que criaram conta e esperam a liberação. Só depois de aprovada a loja usa o sistema.
      </p>
      {msg && <p className={msg.ok ? 'aviso-ok' : 'aviso-erro'} role="status">{msg.texto}</p>}
      <section aria-labelledby="t-esperando">
        <h2 id="t-esperando">Esperando ({esperando.length})</h2>
        {esperando.length === 0
          ? <p className="discreto">Nenhuma loja esperando agora.</p>
          : <ul className="lista-aprovar">{esperando.map((l) => <Loja key={l.empresa_id} loja={l} />)}</ul>}
      </section>
      {recusadas.length > 0 && (
        <section aria-labelledby="t-recusadas">
          <h2 id="t-recusadas">Recusadas ({recusadas.length})</h2>
          <ul className="lista-aprovar">{recusadas.map((l) => <Loja key={l.empresa_id} loja={l} />)}</ul>
        </section>
      )}
    </main>
  );
}

function Loja({ loja }: { loja: Awaited<ReturnType<typeof lojasParaLiberar>>[number] }) {
  const recusada = loja.situacao === 'recusada';
  return (
    <li className="loja-aprovar" aria-label={loja.empresa}>
      <div>
        <h3>{loja.empresa}</h3>
        <p className="discreto">
          {loja.dono ?? 'Sem nome'}
          {loja.email && <> · <a href={`mailto:${loja.email}`}>{loja.email}</a></>}
          {loja.whatsapp && <> · <a href={linkWhatsapp(loja.whatsapp, `Olá! Aqui é do GestorCell, sobre o cadastro da ${loja.empresa}.`)} target="_blank" rel="noreferrer">WhatsApp</a></>}
        </p>
        <p className="discreto">
          Cadastro em {QUANDO.format(new Date(loja.criado_em))}
          {recusada && loja.situacao_em && <> · recusada em {QUANDO.format(new Date(loja.situacao_em))}</>}
        </p>
      </div>
      <div className="acoes-aprovar">
        <form action={decidirLoja}>
          <input type="hidden" name="empresa" value={loja.empresa_id} />
          <input type="hidden" name="decisao" value="liberada" />
          <button type="submit" className="botao-principal">Aprovar</button>
        </form>
        {!recusada && (
          <form action={decidirLoja}>
            <input type="hidden" name="empresa" value={loja.empresa_id} />
            <input type="hidden" name="decisao" value="recusada" />
            <button type="submit" className="botao-neutro">Recusar</button>
          </form>
        )}
      </div>
    </li>
  );
}
