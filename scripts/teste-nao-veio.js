/* Teste do "não veio" no recebimento (28/12, pedido do Ademar): ✕ no item que não veio, com o motivo, e sem validade.
   Como rodar: `python3 -m http.server 8079` na pasta do projeto e `node scripts/teste-nao-veio.js`. Prints: SHOTS=/pasta */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html', SHOTS = process.env.SHOTS || '';
let bad = 0, W = 0; const t = (n, ok, x) => { if (!ok) bad++; console.log((ok ? 'ok    ' : 'FALHA ') + W + ' ' + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))) };
(async () => {
  const b = await chromium.launch();
  for (W of [360, 390, 1280]) {
    const ctx = await b.newContext({ viewport: { width: W, height: 844 }, isMobile: W < 700, hasTouch: W < 700, deviceScaleFactor: SHOTS ? 2 : 1 });
    const erros = [], abre = async h => { const p = await ctx.newPage(); p.setDefaultTimeout(6000); p.on('pageerror', e => erros.push(e.message));
      await p.route(/index\.html/, async r => { const res = await r.fetch(); const x = (await res.text()).replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: x.replace('</head>', '<style>.dcpo{display:none!important}</style></head>') }) });
      await p.goto(URL + h); await p.waitForFunction(() => window.__ev); return p };
    const p = await abre('#entrar'); await p.fill('#cnpj', '59139633000128'); await p.fill('#senha', 'Ademar'); await p.click('#fLogin button[type=submit]'); await p.waitForTimeout(1200);
    const ev = s => p.evaluate(s => window.__ev(s), s), shot = async (q, n) => { if (SHOTS) { await q.waitForTimeout(500); await q.screenshot({ path: `${SHOTS}/${n}-${W}.png` }) } };
    const semLado = q => q.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.cpin *')].every(e => { const r = e.getBoundingClientRect(); return !r.width || r.right <= innerWidth + 1 }));
    await ev(`(()=>{const c=user.c,s=st(c),E=estS(c);E.inv=E.inv||{};E.inv.since=E.inv.last=Date.now();document.documentElement.classList.remove('invlock');
      E.it.push({id:'ta',n:'Queijo teste',cat:'Estoque frio',u:'kg',q:2,min:1,pr:30},{id:'tb',n:'Presunto teste',cat:'Estoque frio',u:'kg',q:1,min:1,pr:20},{id:'tc',n:'Bacon teste',cat:'Estoque frio',u:'kg',q:1,min:1,pr:40});
      const L=()=>[{id:'ta',n:'Queijo teste',q:4,p:30},{id:'tb',n:'Presunto teste',q:4,p:20},{id:'tc',n:'Bacon teste',q:3,p:40}];
      s.pedD=[{id:'d1',f:'Padaria Teste',at:Date.now()-36e5,t:60,L:L()},{id:'d2',f:'Frios Teste',at:Date.now()-36e5,t:60,L:L()},{id:'d3',f:'Link Teste',at:Date.now()-36e5,t:60,L:L()}];
      cotS(c).forEach(Q=>delete Q.ped);cotS(c).unshift({id:'qt',t:'Cotação teste',at:Date.now(),lim:Date.now()-8e6,it:[],resp:[],ped:{'111':{at:Date.now()-72e5,f:'Laticínio Teste',t:200,L:L().map(o=>({...o,k:'e:'+o.id,b:'kg'}))}}});save(c)})()`);
    const abrir = async k => { await ev(`pvRcvOpen('${k}')`); await p.waitForTimeout(600) };
    const chg = f => ev(`(()=>{const pd=${f};return pd&&pd.chg||null})()`), qt = id => ev(`estS(user.c).it.find(x=>x.id==='${id}').q`);

    await abrir('d:d1');
    t('sem validade na tela de receber', !/validade/i.test(await p.innerText('#esB')) && await p.locator('#esB input[type=date]').count() === 0);
    t('um ✕ por item', await p.locator('#esB [data-rnv]').count() === 3);
    t('cabe na tela', await semLado(p));
    await p.click('[data-rnv="1"]'); t('abre a caixinha do motivo, já com o cursor', await p.evaluate(() => document.activeElement.dataset.rnvm === '1'));
    t('some a quantidade e o preço do item', !await p.isVisible('[data-cpq="1"]') && !await p.isVisible('[data-cpp="1"]') && await p.isVisible('[data-cpq="0"]'));
    await p.fill('[data-rnvm="1"]', 'O fornecedor <b>não</b> mandou'); await p.locator('[data-cpq="2"]').fill('0');
    t('cabe na tela com item marcado', await semLado(p)); await p.evaluate(() => document.activeElement.blur()); await shot(p, 'receber');
    await p.click('[data-rnv="1"]'); t('"Veio, sim" volta atrás com a quantidade', await p.isVisible('[data-cpq="1"]') && await p.inputValue('[data-cpq="1"]') === '4');
    await p.click('[data-rnv="1"]'); await p.fill('[data-rnvm="1"]', 'O fornecedor <b>não</b> mandou'); await p.click('[data-pvok]'); await p.waitForTimeout(500);
    let x = await chg(`st(user.c).pedD.find(z=>z.id==='d1')`), r = await ev(`st(user.c).pedD.filter(z=>z.resto==='d1').map(z=>z.L.map(o=>o.id))`);
    t('✕ fica registrado com o motivo e não entra no estoque', x && x.n === 1 && x.nv.length === 1 && x.nv[0].id === 'tb' && /não/.test(x.nv[0].m) && await qt('tb') === 1 && await qt('ta') === 6, x);
    t('✕ não fica esperando; o 0 continua esperando', JSON.stringify(r) === '[["tc"]]', r);
    t('item com ✕ não conta como já pedido', await ev(`rnvFoi(st(user.c).pedD.find(z=>z.id==='d1'),'tb')`));

    await abrir('d:d2'); t('a marca não passa para outro pedido', await p.locator('#esB .rnv').count() === 0);
    for (const i of [0, 1, 2]) await p.click(`[data-rnv="${i}"]`); await p.click('[data-pvok]'); await p.waitForTimeout(500);
    x = await chg(`st(user.c).pedD.find(z=>z.id==='d2')`); t('nada veio: fecha o pedido sem mexer no estoque', x && x.n === 0 && x.nv.length === 3 && await qt('ta') === 6, x);

    await abrir('q:qt:111'); await p.locator('[data-cpq="0"]').fill('0'); await p.click('[data-rnv="1"]'); await p.fill('[data-rnvm="1"]', 'Em falta'); await p.click('[data-pvok]'); await p.waitForTimeout(500);
    x = await chg(`cotS(user.c).find(q=>q.id==='qt').ped['111']`); t('pedido da cotação: ✕ e 0 ficam registrados', x && x.n === 1 && x.nv.map(o => o.id + o.m).join() === 'ta,tbEm falta', x);

    // link de quem recebe
    const l = await ev(`(()=>{const c=user.c,s=st(c);s.recL=s.recL||{};const tok='nv'+Date.now();s.recL[tok]={k:'d',pid:'d3',f:'Link Teste',L:s.pedD.find(z=>z.id==='d3').L.map(o=>({...o,u:'kg'})),quem:{n:'Davi'},ent:{},obs:''};save(c);return c.cnpj+'-'+tok})()`);
    let q = await abre('#rec/' + l); await q.click('[data-rvvia="item"]'); t('link: sem validade, com ✕', !/validade/i.test(await q.innerText('#rcV')) && await q.locator('[data-rvx]').count() === 3);
    await q.click('[data-rvx="1"]'); await q.fill('[data-rvxm="1"]', 'Veio errado, devolvi'); t('link: cabe na tela', await semLado(q)); await q.evaluate(() => document.activeElement.blur()); await shot(q, 'link');
    await q.close(); q = await abre('#rec/' + l); await q.waitForSelector('[data-rvxm="1"]'); t('link: fechou e abriu, a marca e o motivo continuam', await q.inputValue('[data-rvxm="1"]') === 'Veio errado, devolvi');
    await q.click('[data-rvfr="0"]'); await q.click('[data-rvsend]'); await q.waitForTimeout(500); t('link: confirma', /Recebimento confirmado/.test(await q.innerText('#rcV'))); await q.close();
    await ev('recSyncAt=0'); await ev('recEnvSync(user.c)'); await p.waitForTimeout(600);
    x = await chg(`st(user.c).pedD.find(z=>z.id==='d3')`); t('link: chega para o dono com o motivo', x && x.n === 2 && x.nv.length === 1 && x.nv[0].m === 'Veio errado, devolvi', x);

    await ev(`(()=>{pvTab='ok';pvOkO=st(user.c).pedD.find(z=>z.id==='d1').chg.at;esV='comprar';if(location.hash==='#estoque')estoque();else location.hash='estoque'})()`); await p.waitForTimeout(600);
    const H = await ev(`(()=>{const d=document.createElement('div');d.innerHTML=pvOkH(user.c);return {b:!!d.querySelector('.rnvl em b'),t:d.textContent}})()`);
    t('Recebidos mostra o que não veio e o motivo', /1 não veio/.test(H.t) && /Nada chegou/.test(H.t) && H.t.includes('O fornecedor <b>não</b> mandou') && !H.b);
    if (SHOTS) { await p.evaluate(() => { const d = [...document.querySelectorAll('.pvokd')].find(d => /Padaria/.test(d.textContent)); if (d) { d.open = true; d.scrollIntoView({ block: 'center' }) } }); await p.waitForTimeout(3000); await shot(p, 'recebidos') }
    t('sem erro de JavaScript', !erros.length, erros); await ctx.close();
  }
  await b.close(); console.log(bad ? bad + ' falha(s)' : 'TUDO OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
