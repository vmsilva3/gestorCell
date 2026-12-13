/**
 * Tema do sistema: "Automático" segue o aparelho; "Claro" e "Escuro" são
 * escolha manual. A escolha fica só no aparelho (localStorage), não na conta.
 */
export const PREFERENCIAS_TEMA = ['automatico', 'claro', 'escuro'] as const;
export type PreferenciaTema = (typeof PREFERENCIAS_TEMA)[number];

export const ROTULO_TEMA: Record<PreferenciaTema, string> = { automatico: 'Automático', claro: 'Claro', escuro: 'Escuro' };

export const CHAVE_TEMA = 'tema';
export const EVENTO_TEMA = 'gestorcell:tema';
/** Cor da barra do navegador e do app instalado: o fundo de cada tema. */
export const COR_BARRA = { claro: '#EEF1F0', escuro: '#111514' } as const;

export function normalizarTema(v: unknown): PreferenciaTema {
  return v === 'claro' || v === 'escuro' ? v : 'automatico';
}

/**
 * Vai no <head> e roda antes da primeira pintura, para a tela não piscar clara.
 * Põe data-tema no <html> e a cor da barra, e acompanha o aparelho (e outras
 * abas). `window.gestorcellTema(escolha)` é como o seletor troca na hora, mesmo
 * quando o navegador não deixa guardar a escolha.
 */
export const SCRIPT_TEMA = `(function(){
var k='${CHAVE_TEMA}',m=window.matchMedia('(prefers-color-scheme: dark)'),escolha=null;
function ler(){try{return localStorage.getItem(k)}catch(e){return escolha}}
function aplicar(){
var p=ler(),e=p==='escuro'||(p!=='claro'&&m.matches);
document.documentElement.setAttribute('data-tema',e?'escuro':'claro');
var c=document.querySelector('meta[name="theme-color"]');
if(!c){c=document.createElement('meta');c.name='theme-color';document.head.appendChild(c)}
c.content=e?'${COR_BARRA.escuro}':'${COR_BARRA.claro}';
}
window.gestorcellTema=function(p){escolha=p;try{localStorage.setItem(k,p)}catch(e){}aplicar();window.dispatchEvent(new Event('${EVENTO_TEMA}'))};
m.addEventListener('change',aplicar);
window.addEventListener('storage',function(){aplicar();window.dispatchEvent(new Event('${EVENTO_TEMA}'))});
aplicar();
})()`;
