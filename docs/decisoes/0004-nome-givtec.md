# 0004 · Nome comercial: Givtec

Data: 2026-12-16 · Situação: aceita

## Decisão

O sistema, que até aqui se chamava GestorCell (nome provisório, finalistas
Bipa e Margem), passa a se chamar **Givtec**. Decisão do dono do produto em
16/12/2026.

- **Troca já feita (o que a pessoa vê):** títulos das páginas, menu, tela de
  entrar, criar conta e demais telas de acesso, termos de uso e política de
  privacidade, nome do app instalado (PWA), página de venda, modelos de
  e-mail em `supabase/templates/`, mensagens de WhatsApp (suporte e aprovação
  de loja), mensagens de erro e ajuda, e o nome do arquivo exportado
  (`givtec-<loja>-<dia>.zip`). O ícone continua "G" no verde caixa: a inicial
  é a mesma.
- **Fica com o nome antigo por dentro, por ora:** nomes que ninguém vê e que
  quebram algo se mudarem. Ver a lista abaixo. Cada troca precisa de
  autorização do dono para aquela tarefa.

## Nomes internos que continuam "gestorcell"

| Onde | O que a troca exige | Risco | Recomendação |
|---|---|---|---|
| Papéis do banco `gestorcell_app` e `gestorcell_web` | Migração nova renomeando os papéis, trocar `DATABASE_URL` na Vercel, CI, `restaurar-backup.yml`, testes e docs no mesmo passo | App fora do ar se a Vercel e o banco não mudarem juntos | Manter |
| Marcas de sessão (`gestorcell.cancelando_os`, `gestorcell.entregando_os`, `gestorcell.faturando_os`, `gestorcell.nota_status`, `gestorcell.apagando_exemplo`, `gestorcell.estornando_baixa`, `gestorcell.motivo_estorno`) | Migração nova recriando todas as funções e gatilhos que usam a marca, em sincronia com o código | Operação recusada ou histórico sem motivo se algo ficar para trás | Manter |
| Migrações já aplicadas (comentários e a mensagem "Só quem administra o GestorCell aprova lojas" da 0055) | Não se editam (regra 9). A mensagem só mudaria com migração nova recriando as duas funções | Só aparece para quem tenta aprovar loja sem ser administrador | Manter |
| Escopo dos pacotes `@gestorcell/core` e `@gestorcell/web` (e `gestorcell` na raiz) | Renomear em todos os `package.json`, imports, `next.config.ts`, CI e lockfile | Baixo, mas mexe em centenas de arquivos sem ganho para a loja | Manter (pode trocar depois, num PR só disso) |
| Chaves do navegador: `gestorcell:vendas-guardadas:*`, `gestorcell.tema`, `gestorcell.nova-os.rascunho`, eventos `gestorcell:*` e `window.gestorcellTema` | Código que leia a chave antiga e copie para a nova | **Venda guardada sem internet seria perdida** se a chave mudasse sem cópia; tema e rascunho voltariam ao padrão | Manter |
| Sal da cifra da senha do aparelho da OS (`lib/os/cifra.ts`, `'gestorcell'`) | Recifrar todas as senhas guardadas | **Senhas de OS já guardadas deixariam de abrir** | Manter sempre |
| Endereço `gestorcell.vercel.app`, `APP_URL`, projeto `gestorcell` na Vercel | Domínio novo (ex.: `givtec.com.br`) apontado para a Vercel, trocar `APP_URL` e o Site URL e os Redirect URLs do Supabase | Links já enviados (recibo, OS, orçamento, convites) param se o endereço antigo sair do ar; quem está logado entra de novo no domínio novo (o cookie é por endereço) | Comprar o domínio, apontar e manter o endereço antigo funcionando |
| Projeto do Supabase "GestorCell" e `project_id` em `supabase/config.toml` | Renomear no painel (só o rótulo; o identificador não muda). O `project_id` local é só do Docker do CI | Nenhum (rótulo) | Pode renomear o rótulo no painel quando quiser |
| Repositório `vmsilva3/gestorCell` no GitHub | Renomear no GitHub, reconectar a Vercel, conferir segredos dos workflows de backup | O GitHub redireciona o nome antigo, mas a Vercel e os atalhos locais precisam de conferência | Manter até o fim do beta |
| Nomes de banco temporário no `scripts/db-test.sh` | Nenhum | Nenhum | Manter (só teste) |

## Por quê

Trocar o que a loja vê resolve o pedido sem risco. Os nomes internos não
aparecem para ninguém e cada um tem um custo (migração, perda de sessão, de
venda guardada ou de senha cifrada). Ficam como estão até haver motivo.

Atualização em 18/12/2026: o ícone passou a ser o símbolo da marca (ADR 0006).
