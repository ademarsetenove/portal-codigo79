/* Página leve do fornecedor (21/12, pedido do Ademar: a cotação demorava para abrir no celular do fornecedor).
   O portal inteiro (index.html) tem 2,8 MB; o fornecedor só precisa da tela da cotação. Este script copia do index.html,
   sem reescrever, as funções e os estilos da tela do fornecedor e monta fornecedor.html (cerca de 47 KB).
   Rode sempre que mexer na tela do fornecedor (fornRender, fvSave e os cliques #fornV):
     npm i --no-save acorn@8 acorn-walk@8 && node scripts/build-fornecedor.js
   O index.html manda o link antigo (#forn/...) para fornecedor.html logo no começo, antes de carregar o resto. */
const fs = require('fs'), path = require('path'), acorn = require('acorn'), walk = require('acorn-walk');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

/* ---------- JavaScript: o bloco principal do portal ---------- */
const sm = /<script>\n\{\nconst \$=/.exec(html);
if (!sm) throw new Error('não achei o bloco principal do portal');
const s0 = sm.index + '<script>'.length, s1 = html.indexOf('</script>', s0);
const src = html.slice(s0, s1);
let body = acorn.parse(src, { ecmaVersion: 'latest' }).body;
if (body.length === 1 && body[0].type === 'BlockStatement') body = body[0].body;
const D = {};
for (const n of body) {
  if (n.type === 'FunctionDeclaration') D[n.id.name] = n;
  else if (n.type === 'VariableDeclaration') for (const d of n.declarations) if (d.id.type === 'Identifier') D[d.id.name] = n;
}
/* o que a tela do fornecedor usa (direto ou por uma função auxiliar) */
const NAMES = ['$', 'esc', 'digits', 'mkCnpj', 'fmtCnpj', 'validCnpj', 'validCpf', 'fmtDoc', 'docTp', 'fmtTel', 'fromIso', 'iso', 'dBR',
  'brl2', 'nf', 'uP', 'pkTx', 'szParse', 'itSz', 'itLiq', 'pzL', 'CO_L4', 'coSus', 'cdParts', 'p2', 'cdH',
  'fvMoney', 'fvMoneyF', 'fvId', 'fvCheckL', 'fvWarnDom', 'fornView', 'fvKey', 'fvPrev', 'THUP', 'fvPreOf', 'fvPreR', 'fvUn', 'fvPreH',
  'fvFind', 'fvLk', 'fornRender', 'fvSave', ...(process.env.EXTRA ? process.env.EXTRA.split(',') : [])];
const SKIP = new Set(['fvCheck', 'coEstIt']); /* trocados abaixo: o fornecedor não tem o estoque do restaurante; a embalagem de compra vem do servidor em x.pk */
const STUB = new Set(['user', 'REAL', 'LS', 'st', 'cotS', 'save', 'rtStatus', 'miniOk', 'fogos', 'undoToast', 'cotacao', 'cotFindL', 'pubSched', 'pubTimer', 'SB_URL', 'SB_KEY']);
/* nomes que um trecho usa de verdade (identificadores do código, não palavras de texto) */
function usa(node) {
  const out = new Set();
  walk.fullAncestor(node, (n, st, anc) => {
    if (n.type !== 'Identifier') return;
    const p = anc[anc.length - 2];
    if (p && p.type === 'MemberExpression' && p.property === n && !p.computed) return;
    if (p && p.type === 'Property' && p.key === n && !p.computed && !p.shorthand) return;
    if (p && p.type === 'MethodDefinition' && p.key === n) return;
    out.add(n.name);
  });
  return out;
}
const nodes = new Set();
const fila = [...NAMES];
function add(n) { if (SKIP.has(n) || STUB.has(n) || !Object.hasOwn(D, n) || nodes.has(D[n])) return; nodes.add(D[n]); for (const r of usa(D[n])) fila.push(r); }
for (const n of NAMES) if (!SKIP.has(n) && !Object.hasOwn(D, n)) throw new Error('não achei ' + n + ' no index.html');
/* os ouvintes da tela do fornecedor (cronômetro, vírgula do preço, cadastro, cliques e mudanças) */
for (const n of body) {
  if (n.type !== 'ExpressionStatement') continue;
  const t = src.slice(n.start, n.end);
  if (/#fornV|'fvReg'/.test(t) && !/#fcV/.test(t)) { nodes.add(n); for (const r of usa(n)) fila.push(r); }
}
while (fila.length) add(fila.pop());
const code = [...nodes].sort((a, b) => a.start - b.start).map(n => src.slice(n.start, n.end)).join('\n');

/* ---------- CSS: só as regras que a tela do fornecedor usa ---------- */
const css = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n');
const KEEP_CLS = /^(fv[\w-]*|fornV|cdn|cdb|big|hot|end|panel|btn|ghost|sm|note|wlb|row2|lb|err|gmore|bar|av|nm|on|ok|warn|bad|sr-only|toast|rtst[\w-]*)$/;
const BASE = /^(html|body|\*|:root|h1|h2|h3|h4|p|a|b|i|em|small|strong|label|input|select|textarea|button|img|svg|details|summary|fieldset|legend|span|div|form|::selection|\[hidden\])$/;
function keepSel(sel) {
  const s = sel.trim();
  if (!s || /\[data-theme|\.dark\b|#(?!fornV|fv)[\w-]/.test(s)) return false;
  if (/#fornV|#fv|\.fornV|body\.fvon/.test(s)) return true;
  const cls = [...s.matchAll(/\.([\w-]+)/g)].map(m => m[1]);
  if (cls.length) return cls.every(c => KEEP_CLS.test(c));
  return s.split(/[\s>+~]+/).every(p => BASE.test(p.replace(/(::?[\w-]+(\([^)]*\))?)+$/, '').replace(/\[[^\]]*\]/g, '') || '*'));
}
function blocks(t) { /* divide em [prelúdio, corpo] respeitando chaves */
  const out = []; let i = 0;
  while (i < t.length) {
    const o = t.indexOf('{', i); if (o < 0) break;
    let d = 1, j = o + 1;
    while (j < t.length && d) { if (t[j] === '{') d++; else if (t[j] === '}') d--; j++; }
    out.push([t.slice(i, o).trim(), t.slice(o + 1, j - 1)]); i = j;
  }
  return out;
}
const anims = new Set();
function filt(t) {
  let o = '';
  for (const [pre, bd] of blocks(t.replace(/\/\*[\s\S]*?\*\//g, ''))) {
    if (pre.startsWith('@media') || pre.startsWith('@supports')) { const r = filt(bd); if (r) o += `${pre}{${r}}`; continue; }
    if (pre.startsWith('@keyframes')) { o += `\u0000${pre}{${bd}}\u0000`; continue; }
    if (pre.startsWith('@font-face') || pre.startsWith('@')) continue;
    const sels = pre.split(/,(?![^(]*\))/).filter(keepSel);
    if (!sels.length) continue;
    for (const m of bd.matchAll(/animation(?:-name)?\s*:\s*([\w-]+)/g)) anims.add(m[1]);
    o += `${sels.join(',')}{${bd}}`;
  }
  return o;
}
let outCss = filt(css);
outCss = outCss.replace(/\u0000@keyframes\s+([\w-]+)([\s\S]*?)\u0000/g, (m, n, r) => anims.has(n) ? `@keyframes ${n}${r}` : '');

/* ---------- logo: arquivo próprio, não base64 dentro da página ---------- */
const lg = /<div class="brand"><img class="lg-l" src="data:image\/svg\+xml;base64,([A-Za-z0-9+/=]+)"/.exec(html);
if (lg) fs.writeFileSync(path.join(ROOT, 'img', 'c79-logo.svg'), Buffer.from(lg[1], 'base64'));
const SB_URL = /const SB_URL='([^']+)'/.exec(html), SB_KEY = /SB_KEY='([^']+)'/.exec(html);
if (!SB_URL || !SB_KEY) throw new Error('não achei SB_URL/SB_KEY');

const page = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Cotação · Código 79</title>
<meta name="theme-color" content="#1F2D3D">
<meta name="robots" content="noindex">
<link rel="icon" type="image/png" sizes="192x192" href="/icons/icon-192.png">
<link rel="preconnect" href="${SB_URL[1]}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Sora:wght@600;700;800&family=Manrope:wght@400;500;600;700&display=swap" rel="stylesheet">
<!-- GERADO por scripts/build-fornecedor.js a partir do index.html. Não edite aqui: mude o index.html e rode o script de novo. -->
<style>${outCss}
#fvBoot{padding:60px 20px;text-align:center;font:500 15px Manrope,system-ui,sans-serif;color:#567}
.rtst{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);background:#1F2D3D;color:#fff;padding:8px 14px;border-radius:999px;font:600 13px Manrope,system-ui,sans-serif;z-index:200;opacity:0;transition:opacity .25s;pointer-events:none}.rtst.on{opacity:.92}</style>
</head>
<body class="fvon">
<div class="brand" hidden><img src="/img/c79-logo.svg" alt="Código 79"></div>
<div id="fornV" class="fornV"><p id="fvBoot">Carregando a cotação...</p></div>
<div class="rtst" id="rtSt" role="status" aria-live="polite"></div>
<script>
{
const SB_URL='${SB_URL[1]}',SB_KEY='${SB_KEY[1]}';
/* o que a página do fornecedor precisa do resto do portal, em versão mínima */
const user=null,REAL=true;
const LS={get(k,d){try{const v=JSON.parse(localStorage.getItem(k));return v??d}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const st=c=>c._s,cotS=c=>c._s.cot;
let rtT=null;const rtStatus=t=>{const e=document.getElementById('rtSt');if(!e)return;e.textContent=t;e.classList.add('on');clearTimeout(rtT);rtT=setTimeout(()=>e.classList.remove('on'),1800)};
const miniOk=t=>rtStatus(t),fogos=t=>{if(t)rtStatus(t)},undoToast=t=>rtStatus(t),cotacao=()=>{};
const coEstIt=()=>null; /* sem estoque do restaurante no link do fornecedor: fvPk usa x.pk mandado pelo servidor */
let pubTimer=null,pubSched=()=>{};
${code}
/* link público: busca a cotação e manda as respostas pela função cotacao-publica (o mesmo que o portal faz) */
const PUB={};
function cotFindL(id){const P=PUB[id];if(P&&P.c)return P;if(!P)pubLoad(id);return null}
async function pubLoad(id){PUB[id]={};
  try{const r=await fetch(SB_URL+'/functions/v1/cotacao-publica?l='+encodeURIComponent(id)+(fvTok?'&r='+encodeURIComponent(fvTok):''),{headers:{apikey:SB_KEY}});const j=await r.json();
    if(!r.ok||!j.q){PUB[id]={c:null};fvId===id&&fornRender();return}
    const Q={...j.q,vis:0,resp:[]},c={cnpj:'pub',nome:j.cli.nome,cid:j.cli.cid,pub:true,_s:{cot:[Q]}};PUB[id]={c,Q,pre:j.pre||null};
    const rid=sessionStorage.getItem('c79-fv-'+id),old=rid&&LS.get('c79-fvr-'+id,null);if(old&&old.id===rid)Q.resp.push(old);
    if(fvId===id)fornRender()}catch(e){PUB[id]={c:null};if(fvId===id)fornRender()}}
function save(c){if(c&&c.pub)pubSched()}
pubSched=()=>{clearTimeout(pubTimer);pubTimer=setTimeout(pubSend,900)};
async function pubSend(chk){const id=fvId,P=id&&PUB[id];if(!P||!P.Q)return null;const rid=sessionStorage.getItem('c79-fv-'+id),R=P.Q.resp.find(r=>r.id===rid);if(!R||!R.f)return null;
  LS.set('c79-fvr-'+id,R);try{const r=await fetch(SB_URL+'/functions/v1/cotacao-publica',{method:'POST',headers:{apikey:SB_KEY,'Content-Type':'application/json'},body:JSON.stringify({l:id,r:R,v:2})});
    const j=await r.json().catch(()=>({}));if(!r.ok){rtStatus(j.erro||'Não foi possível enviar agora. Tente de novo.');return null}rtStatus(R.sent?'Cotação enviada':'Salvo');
    const cf=Array.isArray(j.cf)?j.cf:[];if(!chk){fvWarn=new Set([...fvWarn].filter(k=>cf.includes(k)));fvWarnDom()}return {cf}}catch(e){rtStatus('Não foi possível enviar agora. Confira a internet.');return null}}
const fvCheck=async F=>{clearTimeout(pubTimer);const j=await pubSend(1);return j?j.cf:[]};
/* abre pelo endereço: fornecedor.html#forn/<cnpj>-<id> ou #forn/<cnpj>-<id>/p/<token> (link de reenvio), igual ao portal */
function boot(){const h=decodeURIComponent(location.hash.replace(/^#(forn\\/)?/,'')),pm=/\\/p\\/([A-Za-z0-9]{4,24})$/.exec(h);fvTok=pm?pm[1]:'';
  const id=h.replace(/\\/teste$/,'').replace(/\\/p\\/[A-Za-z0-9]+$/,'');
  if(!id){document.getElementById('fornV').innerHTML='<p id="fvBoot">Link incompleto. Peça o link de novo ao restaurante.</p>';return}
  fvWarn=new Set();fornView(id)}
addEventListener('hashchange',boot);boot();
}
</script>
</body>
</html>
`;
fs.writeFileSync(path.join(ROOT, 'fornecedor.html'), page);
console.log('fornecedor.html', page.length, 'bytes (css', outCss.length, ', js', code.length, ')');
