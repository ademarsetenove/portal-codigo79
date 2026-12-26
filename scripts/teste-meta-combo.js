/* Teste das metas de CMV próprias (22/12, o Ademar pediu "como era antes": combo promocional aceita um CMV maior).
   Como rodar: na pasta do projeto, `python3 -m http.server 8079` e, em outro terminal, `node scripts/teste-meta-combo.js`.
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
  // Burger: custo 10, preço 30 = 33,3%. Pizza iFood: 36%. Combos: 38% e 44%
  await ev(`(()=>{const c=user.c,s=st(c);s.meta=34;delete s.metaC;delete s.metaL;s.lojas={q:'nao',L:[]};
    const f=(n,p,ct,cn)=>({n,p,cn,ing:[['Insumo do teste '+n,'un',1,ct]]});
    s.pratos=[f('Burger',30,10,''),f('Pizza do iFood',50,18,'mkt'),f('Prato do salão',50,16,'salao')];
    s.combos=[{n:'Combo dupla',p:100*20/38,it:[{n:'Burger',q:2}]},{n:'Combo promocional',p:100*20/44,it:[{n:'Burger',q:2}]}];s.promos=[];save(c);location.hash='fichas';fichas()})()`);
  await p.waitForTimeout(600); await p.evaluate(() => [...document.querySelectorAll('button')].filter(b => /^Agora não$/.test(b.textContent.trim()) && b.offsetParent).forEach(b => b.click()));
  const M = () => ev(`(()=>{const c=user.c,s=st(c);return {geral:cmvMeta(c),dre:fzDre(c,iso(addD(0)).slice(0,7)).mC,P:s.pratos.map(p=>[metaOf(c,p),metaFx(c,p),fNaMeta(c,p)]),K:s.combos.map(k=>cbMeta(c,k))}})()`);
  let m = await M();
  t('sem meta própria, tudo segue a geral de 34%', m.dre === 34 && m.P.every(x => x[0] === 34) && m.K.every(x => x === 34), m);
  t('a barra diz que é a geral, sem "vale para todo o portal"', /34% · geral/.test(await txt('#metaV')) && !/todo o portal/.test(await txt('#fichas')), await txt('#metaV'));
  await foto('1-geral');
  await toca('#fTabs [data-t=combos]'); await p.waitForTimeout(200);
  t('combos: os dois acima da meta de 34%', (await p.locator('#fichas .fst.bad').count()) === 2);
  await barra(40); m = await M();
  t('barra na aba Combos muda só os combos', m.K.every(x => x === 40) && m.geral === 34 && m.dre === 34 && m.P.every(x => x[0] === 34), m);
  t('combo de 38% fica na meta e o de 44% não', (await p.locator('#fichas .fst.ok').count()) === 1 && (await p.locator('#fichas .fst.bad').count()) === 1);
  t('a tela diz a meta dos combos e a geral', /40% · combos/.test(await txt('#metaV')) && /geral do restaurante é 34%/.test(await txt('#metaCn')), await txt('#metaCn'));
  await ev(`abrirCb(1)`); await p.waitForTimeout(300);
  if (!await p.locator('[data-cbf=cm]').isVisible()) { await toca('#fEdit .fxed summary'); await p.waitForTimeout(200) }
  await p.fill('[data-cbf=cm]', '45'); await p.locator('[data-cbf=cm]').dispatchEvent('change'); await p.waitForTimeout(300); m = await M();
  t('meta só de um combo: 45%, o outro continua em 40%', m.K[0] === 40 && m.K[1] === 45 && m.geral === 34, m);
  t('ficha do combo diz "Dentro da meta de 45%"', /Dentro da meta de 45%/.test(await txt('#fEdit')));
  if (SHOTS) { await p.locator('[data-cbf=cm]').scrollIntoViewIfNeeded(); await foto('2-combo') }
  await toca('[data-cbact=cmx]'); await p.waitForTimeout(200); t('voltar o combo para a meta dos combos', (await M()).K[1] === 40);
  await toca('.undot button'); await p.waitForTimeout(200); t('desfazer traz os 45% de volta', (await M()).K[1] === 45);
  await ev(`fecharFicha();fichas()`); await p.waitForTimeout(300); await foto('3-combos');
  await toca('[data-metax]'); await p.waitForTimeout(200); m = await M(); t('tirar a meta dos combos volta para a geral', m.K[0] === 34 && m.K[1] === 45, m);
  await toca('.undot button'); await p.waitForTimeout(200); t('desfazer volta para 40%', (await M()).K[0] === 40);
  // canal
  await toca('#fTabs [data-t=pratos]'); await p.selectOption('[data-fcns]', 'mkt'); await p.waitForTimeout(200); await barra(40); m = await M();
  t('meta do iFood: só o produto do iFood muda', m.P[1][1] === 40 && m.P[1][2] === true && m.P[0][1] === 34 && m.P[2][1] === 34 && m.geral === 34, m);
  t('a barra mostra iFood', /40% · iFood/.test(await txt('#metaV'))); await foto('4-canal');
  t('filtro aberto não muda o número do Início', m.P[0][0] === 40 && m.P[0][1] === 34, m.P[0]);
  await p.selectOption('[data-fcns]', ''); await p.waitForTimeout(200); await barra(32); m = await M();
  t('mudar a geral não mexe nas próprias', m.geral === 32 && m.dre === 32 && m.P[1][0] === 40 && m.K[0] === 40 && m.K[1] === 45, m);
  // metas antigas guardadas por loja e canal voltam a valer
  await ev(`(()=>{const c=user.c,s=st(c);s.meta=34;s.lojas={q:'sim',L:[{id:'p',n:'Loja principal',tp:'marca'},{id:'l2',n:'Loja dois',tp:'marca'}]};s.metaL={p:30,l2:32};s.metaC={p:{salao:30,delivery:35,mkt:40}};s.pratos[0].lj=['l2'];s.pratos[1].lj=['p'];save(c);fichas()})()`); m = await M();
  t('metas antigas por loja e canal voltam a valer', m.P[0][1] === 32 && m.P[1][1] === 40 && m.P[2][1] === 34 && m.dre === 34, m);
  await ev(`location.hash='inicio'`); await p.waitForTimeout(700); t('Início abre', await p.locator('#iRing').count() === 1);
  t('sem rolagem lateral', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  t('sem erro de JavaScript', !erros.length, erros);
  await b.close(); console.log(bad ? bad + ' falha(s)' : 'TUDO OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
