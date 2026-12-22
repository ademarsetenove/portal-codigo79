/* Teste do resultado da contagem por categoria (21/12, pedido do Ademar: "ver o inventário de ontem separado por categoria").
   Como rodar: na pasta do projeto, `python3 -m http.server 8079` e, em outro terminal, `node scripts/teste-contagem-categoria.js`.
   Usa o protótipo (dados só no navegador, não toca no banco). Prints opcionais: SHOTS=/pasta W=390 node scripts/teste-contagem-categoria.js */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html';
const SHOTS = process.env.SHOTS || '', W = +(process.env.W || 390);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: W, height: W > 700 ? 900 : 844 }, isMobile: W <= 700, hasTouch: W <= 700, deviceScaleFactor: SHOTS ? 2 : 1, acceptDownloads: true });
  const p = await ctx.newPage(); const erros = [];
  p.on('pageerror', e => erros.push(e.message));
  await p.route(/index\.html/, async r => { const res = await r.fetch(); let t = await res.text(); t = t.replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: t }); });
  await p.goto(URL + '#entrar'); await p.waitForFunction(() => window.__ev);
  await p.fill('#cnpj', '59139633000128'); await p.fill('#senha', 'Ademar'); await p.click('#fLogin button[type=submit]'); await p.waitForTimeout(1200);
  const ev = s => p.evaluate(s => window.__ev(s), s);
  const click = async sel => { await p.evaluate(s => { const e = document.querySelector(s); if (!e) throw new Error('não achei ' + s); e.click() }, sel); await p.waitForTimeout(300); };
  const shot = async (n, sel) => { if (!SHOTS) return; await p.evaluate(() => [...document.querySelectorAll('button')].filter(b => /^Agora não$/.test(b.textContent.trim()) && b.offsetParent).forEach(b => b.click())); await p.waitForTimeout(300); if (sel) await p.evaluate(s => { const e = document.querySelector(s); if (e) scrollTo(0, e.getBoundingClientRect().top + scrollY - 70) }, sel); await p.waitForTimeout(200); await p.screenshot({ path: `${SHOTS}/${n}.png` }); };
  // inventário de ontem: conta tudo, com algumas diferenças em categorias diferentes
  const info = await ev(`(()=>{const c=user.c,E=estS(c),at=Date.now()-864e5,cnt={},cats={};E.it.forEach((x,i)=>{cats[x.cat]=(cats[x.cat]||0)+1;let q=Math.max(0,+x.q||0);if(i%5===0)q=Math.max(0,q-2);if(i%11===0)q=q+1;cnt[x.id]=q});esCntApply(c,E,cnt,'inv',{at,quem:'Davi'});save(c);location.hash='estoque';return {n:E.it.length,cats:Object.keys(cats).length,at}})()`);
  await p.waitForTimeout(400);
  await click('#nav [data-esnav="cnt"]');
  await click(`[data-escho="${info.at}"]`);
  const R = { itens: info.n, categorias: info.cats };
  R.linhasCat = await p.evaluate(() => document.querySelectorAll('.escdcl button').length);
  R.ordemCerta = await ev(`(()=>{const O=eCats(estS(user.c)),L=[...document.querySelectorAll('.escdcl button')].map(b=>b.dataset.escdcat);const I=L.map(k=>O.indexOf(k)).filter(i=>i>=0);return I.every((v,i)=>!i||v>I[i-1])})()`);
  R.somaBate = await ev(`(()=>{const E=estS(user.c),k=E.cont.find(z=>z.at===esCntOp),R=eCntItens(E,k);const t=R.reduce((a,r)=>a+r.dv,0),s=escCats(E,R).reduce((a,z)=>a+z.dv,0);return Math.abs(t-s)<0.01})()`);
  R.cabecalhos = await p.evaluate(() => document.querySelectorAll('.escdt>.cat').length);
  await shot('1-resumo'); await shot('2-por-categoria', '.escdc');
  const k1 = await p.evaluate(() => [...document.querySelectorAll('.escdcl button')].find(b => !b.classList.contains('ok'))?.dataset.escdcat);
  await click(`.escdcl [data-escdcat="${k1}"]`);
  R.filtro = k1;
  R.soDaCategoria = await ev(`(()=>{const E=estS(user.c),N=[...document.querySelectorAll('.escdt>div:not(.h):not(.cat) .nm b')].map(b=>b.textContent);return N.length>0&&N.every(n=>E.it.some(x=>x.n===n&&(x.cat||'Sem categoria')===${JSON.stringify(k1)}))})()`);
  await shot('3-uma-categoria', '.escdc+.panel');
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 5000 }).catch(() => null), click('[data-escdexp]')]);
  if (dl) { const f = await dl.path(); const t = require('fs').readFileSync(f, 'utf8'); R.exporta = t.split('\n')[0].includes('Categoria') && t.includes(k1) } else R.exporta = 'sem download (pode ser o seletor de arquivo)';
  R.erros = erros;
  console.log(JSON.stringify(R, null, 1));
  const ok = R.linhasCat > 1 && R.ordemCerta && R.somaBate && R.cabecalhos > 0 && R.soDaCategoria && !erros.length;
  console.log(ok ? 'OK' : 'FALHOU'); await b.close(); process.exit(ok ? 0 : 1);
})();
