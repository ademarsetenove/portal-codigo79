/* Teste do "Ajustar foto" da ficha técnica com a foto no Storage (26/12: a foto sumia depois de ajustar).
   Como rodar: na pasta do projeto, `python3 -m http.server 8079` e, em outro terminal, `node scripts/teste-foto-ajuste.js`.
   O Storage é de mentira (só responde a caminhos que existem, como o de verdade); não toca no banco. Prints opcionais: SHOTS=/pasta W=1280 */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html', SHOTS = process.env.SHOTS || '', W = +(process.env.W || 390);
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: W, height: W > 700 ? 900 : 844 }, isMobile: W <= 700, hasTouch: W <= 700, deviceScaleFactor: SHOTS ? 2 : 1 });
  const p = await ctx.newPage(), erros = []; p.setDefaultTimeout(8000); let bad = 0;
  const t = (n, ok, x) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FALHA ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))) };
  p.on('pageerror', e => erros.push(e.message));
  await p.route(/index\.html/, async r => { const res = await r.fetch(); const x = (await res.text()).replace('const SB=REAL?', 'let SB=REAL?').replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: x.replace('</head>', '<style>.dcpo{display:none!important}</style></head>') }) });
  await p.goto(URL + '#entrar'); await p.waitForFunction(() => window.__ev); await p.fill('#cnpj', '59139633000128'); await p.fill('#senha', 'Ademar'); await p.click('#fLogin button[type=submit]'); await p.waitForTimeout(1200);
  const ev = s => p.evaluate(s => window.__ev(s), s), toca = s => W <= 700 ? p.tap(s) : p.click(s);
  await ev(`(()=>{const cv=document.createElement('canvas');cv.width=800;cv.height=500;const x=cv.getContext('2d');x.fillStyle='#2F4156';x.fillRect(0,0,800,500);x.fillStyle='#E9A23B';x.beginPath();x.arc(400,250,120,0,7);x.fill();
    window.__foto=URL.createObjectURL(dataBlob(cv.toDataURL('image/jpeg')));window.__pedidos=[];
    SB={storage:{from:()=>({createSignedUrls:async L=>{window.__pedidos.push(...L);return {data:L.map(k=>k==='x/fotos/burger.jpg'?{path:k,signedUrl:window.__foto}:{path:k,signedUrl:null,error:'Object not found'})}}})}};
    const c=user.c;st(c).pratos.unshift({n:'Burger teste da foto',p:38.9,cn:'',ing:[],foto:'sb:x/fotos/burger.jpg'});save(c);location.hash='fichas';fichas()})()`);
  await p.waitForTimeout(500); await p.evaluate(() => [...document.querySelectorAll('button')].filter(b => /^Agora não$/.test(b.textContent.trim()) && b.offsetParent).forEach(b => b.click()));
  await ev(`abrirFicha(0)`); await p.waitForTimeout(500);
  const ve = sel => p.evaluate(s => { const i = document.querySelector(s); return i ? { w: i.naturalWidth, tr: i.style.transform } : null }, sel);
  let f = await ve('.fxv-ph img'); t('foto aparece antes de ajustar', f && f.w === 800, f);
  await toca('[data-fzaj]'); await p.waitForTimeout(300);
  await p.evaluate(() => { const z = document.getElementById('fzZ'); z.value = 1.8; z.dispatchEvent(new Event('input', { bubbles: true })) });
  await toca('[data-fzok]'); await p.waitForTimeout(600);
  f = await ve('.fxv-ph img'); t('ficha: foto continua depois de aumentar, com o zoom', f && f.w === 800 && f.tr === 'scale(1.8)', f);
  t('não mostra "Arquivo indisponível"', !/Arquivo indisponível/.test(await p.evaluate(() => document.body.innerText)));
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/ficha-${W}.png` });
  await toca('[data-fzaj]'); await p.waitForTimeout(400);
  f = await ve('#fzC img'); t('abrir o ajuste de novo mostra a foto no mesmo zoom', f && f.w === 800 && f.tr === 'scale(1.8)', f);
  await toca('[data-phzx]');
  t('imagens geradas também acham a foto', await ev(`ldImg(st(user.c).pratos[0].foto).then(i=>!!i&&i.naturalWidth===800)`));
  await ev(`fecharFicha();fichas()`); await p.waitForTimeout(600);
  const L = await p.evaluate(() => [...document.querySelectorAll('#fichas img')].filter(i => /#fz=/.test(i.src)).map(i => ({ w: i.naturalWidth, tr: i.style.transform })));
  t('lista: foto aparece com o zoom', L.length > 0 && L.every(i => i.w === 800 && i.tr === 'scale(1.8)'), L);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/lista-${W}.png` });
  t('o Storage só recebe o caminho real do arquivo', await p.evaluate(() => window.__pedidos.every(k => !k.includes('#'))), await p.evaluate(() => window.__pedidos));
  t('sem erro de JavaScript', !erros.length, erros);
  await b.close(); console.log(bad ? bad + ' falha(s)' : 'TUDO OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
