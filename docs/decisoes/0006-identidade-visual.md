# 0006 · Identidade visual da Givtec

Decisão do dono do produto em 18/12/2026, sobre uma proposta com imagens.

- **Fonte da verdade:** o manual da marca do dono. Cores: Midnight Navy
  `#0B1220`, Graphite Blue `#162033`, Electric Mint `#12E39D`, Verde Givtec
  `#078358` e Cloud White `#F3F6FA`. O quadro de apresentação mostrava outro
  mint (`#20D6B0`); vale o do manual, o mesmo do logo.
- **Fontes:** Sora nos títulos, Inter em textos, interface e números.
- **Sistema:** tema claro com botão Verde Givtec e letra branca; escuro com
  botão mint e letra navy (nunca branco sobre mint). Fora do protótipo, com
  autorização: logo completo no topo do menu, item aberto em verde-claro e
  brilho verde no fundo das telas de acesso.
- **Site:** sempre escuro. Texto, preço, oferta e título no Google não mudam.
- **E-mails:** faixa navy com o logo em PNG de fundo navy (`givtec-email.png`,
  gerado por `scripts/logo-dos-emails.mjs`; SVG não abre em e-mail), botão
  Verde Givtec com letra branca e, no modo escuro, mint com letra navy.
  `lib/marca/emails.test.ts` confere link, logo e contraste.
- **Não muda:** logo, recibos, termos e etiquetas de cada loja (seguem na
  fonte Hanken Grotesk, em que as medidas foram ajustadas), a etiqueta amarela
  do IMEI e as cores de aviso.
- **Verde pequeno sobre fundo claro:** usar `--verde-escuro` (`#066B48`); o
  Verde Givtec sobre Cloud White dá 4,4:1. `lib/tema/contraste.test.ts` confere.

Arquivos: `apps/web/public/marca` (logos), `components/LogoGivtec.tsx`,
`lib/marca/icone.tsx` (ícones) e as variáveis de `app/globais.css`.
Entrega em três PRs: sistema; site e imagem de compartilhar; e-mails.
