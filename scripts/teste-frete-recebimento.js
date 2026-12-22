/* Teste do frete no link de recebimento (21/12, pedido do Ademar): "Teve cobrança de entrega?" e o valor vai para o DRE em Logística.
   Como rodar: `python3 -m http.server 8079` na pasta do projeto e `node scripts/teste-frete-recebimento.js`. Prints: SHOTS=/pasta */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html';
const SHOTS = process.env.SHOTS || '';
const R = []; const ok = (c, m) => R.push([!!c, m]);
(async () => {
  const b = await chromium.launch();
  for (const W of [390, 1280]) {
    const ctx = await b.newContext({ viewport: { width: W, height: W < 600 ? 844 : 800 }, deviceScaleFactor: SHOTS ? 2 : 1 });
    const p = await ctx.newPage(); const erros = []; p.on('pageerror', e => erros.push(e.message));
    await p.route(/index\.html/, async r => { const res = await r.fetch(); let t = await res.text(); t = t.replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: t }); });
    await p.goto(URL + '#entrar'); await p.waitForFunction(() => window.__ev);
    if (await p.evaluate(() => !!document.querySelector('#cnpj') && document.querySelector('#cnpj').offsetParent)) { await p.fill('#cnpj', '59139633000128'); await p.fill('#senha', 'Ademar'); await p.click('#fLogin button[type=submit]'); }
    await p.waitForTimeout(1200);
    const ev = s => p.evaluate(s => window.__ev(s), s);
    ok(await ev(`fzS(user.c).cats.some(x=>x.n==='Frete das compras'&&x.g==='Logística'&&x.t==='v')`), `${W}: categoria Frete das compras (Logística, variável) existe`);
    const l = await ev(`(()=>{const c=user.c,s=st(c),E=estS(c),x=E.it[0];s.recL=s.recL||{};const tok='tf'+Date.now();s.recL[tok]={f:'Fornecedor Teste',L:[{id:x.id,n:x.n,q:2,u:x.u,p:10}],quem:{n:'Davi'},ent:{},obs:''};save(c);window.__q0=x.q;window.__id=x.id;return c.cnpj+'-'+tok})()`);
    const q = await ctx.newPage(); q.on('pageerror', e => erros.push(e.message)); await q.goto(URL + '#rec/' + l); await q.waitForSelector('[data-rvvia="item"]');
    await q.click('[data-rvvia="item"]'); await p.waitForTimeout(200);
    ok(/Teve cobrança de entrega/.test(await q.innerText('#rcV')), `${W}: pergunta aparece no link`);
    await q.click('[data-rvsend]'); await q.waitForTimeout(200);
    ok(/teve cobrança de entrega/i.test(await q.innerText('#rcV .err')), `${W}: sem responder, pede a resposta`);
    await q.click('[data-rvfr="1"]'); await q.waitForTimeout(200);
    ok(await q.$('#rvFrV'), `${W}: "Sim, teve" abre o campo do valor`);
    await q.click('[data-rvsend]'); await q.waitForTimeout(200);
    ok(/valor da entrega/i.test(await q.innerText('#rcV .err')), `${W}: sem valor, pede o valor`);
    await q.fill('#rvFrV', '18,50');
    if (SHOTS) { await q.$eval('[data-rvfrbox]', e => e.scrollIntoView({ block: 'center' })); await q.screenshot({ path: `${SHOTS}/frete-link-${W}.png` }); }
    await q.click('[data-rvsend]'); await q.waitForTimeout(400);
    ok(/Recebimento confirmado/.test(await q.innerText('#rcV')), `${W}: confirma o recebimento`);
    await q.close(); await ev('recSyncAt=0'); await ev('recEnvSync(user.c)'); await p.waitForTimeout(500);
    const g = await ev(`fzS(user.c).gas.filter(x=>x.o==='rec').map(x=>({v:x.v,cat:x.cat,desc:x.desc,ok:x.ok}))`);
    ok(g.length === 1 && g[0].v === 18.5 && g[0].cat === 'Frete das compras' && g[0].ok, `${W}: lançou R$ 18,50 em Frete das compras (${JSON.stringify(g)})`);
    ok(await ev(`estS(user.c).it.find(x=>x.id===__id).q`) > await ev('__q0'), `${W}: itens entraram no estoque`);
    await ev('recSyncAt=0'); await ev('recEnvSync(user.c)');
    ok(await ev(`fzS(user.c).gas.filter(x=>x.o==='rec').length`) === 1, `${W}: não lança duas vezes`);
    const dre = await ev(`(()=>{const d=fzDre(user.c);return JSON.stringify(d).includes('Logística')&&JSON.stringify(d).includes('link de recebimento')})()`);
    ok(dre, `${W}: DRE mostra Logística com origem "link de recebimento"`);
    await ev(`location.hash='financeiro'`); await p.waitForTimeout(600);
    const fb = await p.$('[data-fzv="dre"]'); if (fb) { await ev(`document.querySelectorAll('.dcpo').forEach(e=>e.remove())`); await fb.click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(500); }
    await ev(`document.querySelectorAll('.dcpo').forEach(e=>e.remove())`); const lg = await p.$('#v-financeiro >> text=Logística'); if (lg) { await lg.scrollIntoViewIfNeeded(); await lg.click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(300); }
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/frete-dre-${W}.png` });
    // "Não teve" não lança nada
    const l2 = await ev(`(()=>{const c=user.c,s=st(c),E=estS(c),x=E.it[0];const tok='tn'+Date.now();s.recL[tok]={f:'Outro',L:[{id:x.id,n:x.n,q:1,u:x.u,p:10}],quem:{n:'Davi'},ent:{},obs:''};save(c);return c.cnpj+'-'+tok})()`);
    const q2 = await ctx.newPage(); await q2.goto(URL + '#rec/' + l2); await q2.waitForSelector('[data-rvvia="item"]'); await q2.click('[data-rvvia="item"]'); await q2.click('[data-rvfr="0"]'); await q2.click('[data-rvsend]'); await q2.waitForTimeout(400); await q2.close();
    await ev('recSyncAt=0'); await ev('recEnvSync(user.c)'); await p.waitForTimeout(300);
    ok(await ev(`fzS(user.c).gas.filter(x=>x.o==='rec').length`) === 1, `${W}: "Não teve" não lança frete`);
    ok(!erros.length, `${W}: sem erros na página ${erros.join(' | ')}`);
    await ctx.close();
  }
  await b.close();
  R.forEach(([c, m]) => console.log((c ? 'OK  ' : 'FALHOU ') + m)); console.log(`${R.filter(r => r[0]).length}/${R.length}`); process.exit(R.every(r => r[0]) ? 0 : 1);
})();
