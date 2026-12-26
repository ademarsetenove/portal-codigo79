/* Teste da barrinha da meta de CMV (26/12): arrastar a barra tem que mexer nos produtos que estão na lista.
   Como rodar: na pasta do projeto, `python3 -m http.server 8079` e, em outro terminal, `node scripts/teste-barra-meta.js`.
   Usa o protótipo (dados só no navegador, não toca no banco). Prints opcionais: SHOTS=/pasta W=390 */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html', SHOTS = process.env.SHOTS || '', W = +(process.env.W || 390);
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: W, height: W > 700 ? 900 : 844 }, isMobile: W <= 700, hasTouch: W <= 700, deviceScaleFactor: SHOTS ? 2 : 1 });
  const p = await ctx.newPage(), erros = []; p.setDefaultTimeout(8000); let bad = 0;
  const t = (n, ok, x) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FALHA ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))) };
  p.on('pageerror', e => erros.push(e.message));
  await p.route(/index\.html/, async r => { const res = await r.fetch(); const x = (await res.text()).replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: x.replace('</head>', '<style>.dcpo{display:none!important}</style></head>') }) });
  await p.goto(URL + '#entrar'); await p.waitForFunction(() => window.__ev); await p.fill('#cnpj', '59139633000128'); await p.fill('#senha', 'Ademar'); await p.click('#fLogin button[type=submit]'); await p.waitForTimeout(1200);
  const ev = s => p.evaluate(s => window.__ev(s), s), toca = s => W <= 700 ? p.tap(s) : p.click(s), txt = s => p.locator(s).first().innerText();
  const foto = async n => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${n}-${W}.png` }) };
  const barra = v => p.locator('#meta').evaluate((e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })) }, v);
  const cont = async () => [await p.locator('#fichas .fst.bad').count(), await p.locator('#fichas .fst.ok').count()];
  const metas = () => ev(`(()=>{const s=st(user.c);return JSON.parse(JSON.stringify({g:s.meta,L:s.metaL||{},C:s.metaC||{}}))})()`);
  // o mesmo caso da captura: loja com meta própria e uma meta do Salão guardada, categoria só com produtos do Salão
  await ev(`(()=>{const c=user.c,s=st(c);s.meta=30;s.lojas={q:'sim',L:[{id:'p',n:'Loja principal',tp:'marca'},{id:'l2',n:'Loja dois',tp:'marca'}]};
    s.metaL={p:33,l2:32};s.metaC={p:{salao:30,delivery:35,mkt:40},'*':{combo:42}};
    const f=(n,cmv,cn,cat,lj)=>({n,p:100,cn,cat,lj:[lj],ing:[['Insumo do teste '+n,'un',1,cmv]]});
    s.pratos=[f('Salão A',31,'salao','Burgers salão','p'),f('Salão B',34,'salao','Burgers salão','p'),f('Salão C',29,'salao','Burgers salão','p'),f('iFood A',38,'mkt','Burgers iFood','p'),f('Delivery A',34,'delivery','Burgers delivery','p'),f('Outra loja',31,'','Pizzas','l2')];
    s.combos=[];s.promos=[];save(c);location.hash='fichas';fichas()})()`);
  await p.waitForTimeout(600); await p.evaluate(() => [...document.querySelectorAll('button')].filter(b => /^Agora não$/.test(b.textContent.trim()) && b.offsetParent).forEach(b => b.click()));
  await p.selectOption('[data-fljs]', 'p'); await p.selectOption('[data-fpcatsel]', 'Burgers salão'); await p.waitForTimeout(200);
  t('antes de arrastar: barra e cartões com o mesmo número (30%)', /^30%/.test(await txt('#metaV')) && (await cont()).join() === '2,1', [await txt('#metaV'), await cont()]);
  await foto('1-antes'); await barra(32); let n = await cont();
  t('barra em 32%: 1 acima, 2 na meta', n.join() === '1,2', n);
  await barra(35); n = await cont();
  t('barra em 35%: todos na meta', n.join() === '0,3', n);
  t('contador do filtro acompanha', /Na meta\s*3/.test(await txt('#fChips')), await txt('#fChips'));
  t('a barra diz de quem é a meta', /35% · Salão · Loja principal/.test(await txt('#metaV')), await txt('#metaV')); await foto('2-depois');
  let m = await metas();
  t('só a meta do Salão mudou', m.C.p.salao === 35 && m.C.p.mkt === 40 && m.C.p.delivery === 35 && m.L.p === 33 && m.g === 30 && m.C['*'].combo === 42, m);
  await barra(28); n = await cont(); t('barra em 28%: todos acima', n.join() === '3,0', n);
  // só a categoria, sem escolher a loja
  await p.selectOption('[data-fljs]', ''); await p.selectOption('[data-fpcatsel]', 'Burgers salão'); await p.waitForTimeout(200); await barra(32); n = await cont();
  t('sem escolher a loja também encaixa', n.join() === '1,2', n);
  // lista misturada: metas próprias diferentes ficam, a tela avisa e um toque faz todos seguirem
  await p.selectOption('[data-fljs]', 'p'); await p.selectOption('[data-fpcatsel]', ''); await p.waitForTimeout(200); await barra(36); m = await metas();
  t('lista misturada: a meta do iFood não some sozinha', m.C.p.mkt === 40 && m.L.p === 36, m);
  t('a tela avisa quem não acompanha', /Salão 32%/.test(await txt('#metaCn')) && /iFood 40%/.test(await txt('#metaCn')), await txt('#metaCn')); await foto('3-misturada');
  await p.locator('[data-metatd]').click(); await p.waitForTimeout(200); n = await cont(); m = await metas();
  t('"em todos": a lista inteira segue 36%', n.join() === '1,4' && m.C['*'].combo === 42 && m.L.l2 === 32, [n, m]);
  await barra(39); n = await cont(); t('daí em diante a barra move todos', n.join() === '0,5' && !await p.locator('[data-metatd]').count(), n); await barra(36);
  await ev(`(()=>{const s=st(user.c);s.metaC.p={salao:32,mkt:40};fichas()})()`); await p.locator('[data-metatd]').click(); await toca('.undot button'); await p.waitForTimeout(200); m = await metas();
  t('desfazer traz as metas próprias de volta', m.C.p.salao === 32 && m.C.p.mkt === 40, m);
  // meta do canal para todas as lojas: usar em todos numa loja não mexe na outra
  await ev(`(()=>{const s=st(user.c);s.metaC={'*':{salao:30}};fichas()})()`); await barra(35); await p.locator('[data-metatd]').click(); await p.waitForTimeout(200); m = await metas();
  t('meta do canal de todas as lojas continua para as outras', m.C['*'].salao === 30 && m.C.p.salao === 35 && !await p.locator('[data-metatd]').count(), m);
  // geral
  await ev(`(()=>{const s=st(user.c);s.metaC={};s.metaL={};fichas()})()`); await p.selectOption('[data-fljs]', ''); await p.selectOption('[data-fpcatsel]', 'Burgers salão'); await p.waitForTimeout(200); await barra(32); m = await metas(); n = await cont();
  t('sem meta própria, a barra mexe na geral', m.g === 32 && n.join() === '1,2' && /32% · geral/.test(await txt('#metaV')), [m, n]);
  t('sem rolagem lateral', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  t('sem erro de JavaScript', !erros.length, erros);
  await b.close(); console.log(bad ? bad + ' falha(s)' : 'TUDO OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
