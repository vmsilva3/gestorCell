import type { Metadata } from 'next';
import { exigirPlataforma } from '@/lib/auth/sessao.ts';
import { lojasDaPlataforma, type LojaDaPlataforma } from '@/lib/db/index.ts';
import { decidirLoja, mudarCortesia } from '@/lib/plataforma/acoes.ts';
import { botaoCortesia, GRUPOS, grupoDaLoja, textoAssinatura } from '@/lib/plataforma/regras.ts';
import { linkWhatsapp } from '@/lib/recibo/regras.ts';

export const metadata: Metadata = { title: 'Lojas novas · Givtec', robots: { index: false } };

const QUANDO = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

const AVISOS: Record<string, { ok: boolean; texto: string }> = {
  aprovada: { ok: true, texto: 'Loja aprovada. No próximo acesso, o sistema abre para ela.' },
  recusada: { ok: true, texto: 'Loja recusada: ela não entra mais no sistema. Continua na lista e pode ser aprovada depois.' },
  LOJA_JA_LIBERADA: { ok: false, texto: 'Esta loja já está liberada.' },
  LOJA_JA_RECUSADA: { ok: false, texto: 'Esta loja já está recusada.' },
  LOJA_NAO_ENCONTRADA: { ok: false, texto: 'Esta loja não existe mais.' },
  cortesia_dada: { ok: true, texto: 'Cortesia dada: a loja usa o sistema sem pagar e não vê mais a cobrança.' },
  cortesia_tirada: { ok: true, texto: 'Cortesia tirada: a loja ganhou 7 dias grátis a partir de hoje. Depois, precisa assinar para continuar registrando.' },
  JA_EM_CORTESIA: { ok: false, texto: 'Esta loja já está em cortesia.' },
  SEM_CORTESIA: { ok: false, texto: 'Esta loja não está em cortesia.' },
  PAGA_PELA_STRIPE: { ok: false, texto: 'Esta loja tem assinatura na Stripe. Cancele a assinatura dela no painel da Stripe e depois dê a cortesia.' },
};

// Tela nova (não existe no protótipo), só de quem administra o Givtec
// (B7). Para os outros, não existe (404). Desde a C6 a loja nova já entra
// liberada, no teste de 7 dias. Mostra todas as lojas, em grupos, para
// recusar (bloquear) se preciso e dar ou tirar a cortesia (17/12/2026).
export default async function AprovarLojas({ searchParams }: { searchParams: Promise<{ aviso?: string }> }) {
  const login = await exigirPlataforma();
  const [lojas, { aviso }] = await Promise.all([lojasDaPlataforma(login.email), searchParams]);
  const msg = aviso ? AVISOS[aviso] : undefined;
  const agora = new Date();
  const porGrupo = new Map<string, LojaDaPlataforma[]>();
  for (const l of lojas) {
    const g = grupoDaLoja(l, agora);
    porGrupo.set(g, [...(porGrupo.get(g) ?? []), l]);
  }
  return (
    <main className="pagina-aprovar">
      <h1>Lojas novas</h1>
      <p className="discreto">
        Toda loja nova já entra liberada, com 7 dias grátis sem cartão. Recuse só se o cadastro for falso ou abusivo: a loja deixa de entrar no sistema.
        Loja em cortesia usa o sistema sem pagar; ao tirar a cortesia, ela ganha 7 dias grátis a partir do dia.
      </p>
      {msg && <p className={msg.ok ? 'aviso-ok' : 'aviso-erro'} role="status">{msg.texto}</p>}
      {GRUPOS.map(({ grupo, titulo }) => {
        const doGrupo = porGrupo.get(grupo) ?? [];
        // os grupos de exceção só aparecem quando têm loja
        if (doGrupo.length === 0 && (grupo === 'esperando' || grupo === 'recusadas')) return null;
        return (
          <section key={grupo} aria-labelledby={`t-${grupo}`}>
            <h2 id={`t-${grupo}`}>{titulo} ({doGrupo.length})</h2>
            {doGrupo.length === 0
              ? <p className="discreto">Nenhuma loja aqui.</p>
              : <ul className="lista-aprovar">{doGrupo.map((l) => <Loja key={l.empresa_id} loja={l} />)}</ul>}
          </section>
        );
      })}
    </main>
  );
}

function Loja({ loja }: { loja: LojaDaPlataforma }) {
  const recusada = loja.situacao === 'recusada';
  const cortesia = botaoCortesia(loja);
  return (
    <li className="loja-aprovar" aria-label={loja.empresa}>
      <div>
        <h3>{loja.empresa}</h3>
        <p className="discreto">
          {loja.dono ?? 'Sem nome'}
          {loja.email && <> · <a href={`mailto:${loja.email}`}>{loja.email}</a></>}
          {loja.whatsapp && <> · <a href={linkWhatsapp(loja.whatsapp, `Olá! Aqui é do Givtec, sobre o cadastro da ${loja.empresa}.`)} target="_blank" rel="noreferrer">WhatsApp</a></>}
        </p>
        <p className="discreto">
          Cadastro em {QUANDO.format(new Date(loja.criado_em))}
          {recusada && loja.situacao_em && <> · recusada em {QUANDO.format(new Date(loja.situacao_em))}</>}
        </p>
        <p className="discreto">{textoAssinatura(loja)}</p>
      </div>
      <div className="acoes-aprovar">
        {cortesia && (
          <form action={mudarCortesia}>
            <input type="hidden" name="empresa" value={loja.empresa_id} />
            <input type="hidden" name="cortesia" value={cortesia} />
            <button type="submit" className="botao-neutro">{cortesia === 'dar' ? 'Dar cortesia' : 'Tirar cortesia'}</button>
          </form>
        )}
        {loja.situacao !== 'liberada' && (
          <form action={decidirLoja}>
            <input type="hidden" name="empresa" value={loja.empresa_id} />
            <input type="hidden" name="decisao" value="liberada" />
            <button type="submit" className="botao-principal">Aprovar</button>
          </form>
        )}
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
