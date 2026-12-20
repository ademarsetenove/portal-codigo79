/* Teste da caixa "Explique a saída" no Caixa do dia (20/12, pedido do Ademar).
   Como rodar: `python3 -m http.server 8079` na pasta do projeto e `node scripts/teste-caixa-explicar.js`. Prints: SHOTS=/pasta */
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
    await ev(`(EMBREVE.caixa&&delete EMBREVE.caixa,location.hash='caixa')`); await p.waitForTimeout(500); await ev('caixa()');
    await p.click('[data-cxnew]'); await p.waitForTimeout(200);
    await p.click('[data-cxtp="ins"]'); await p.waitForTimeout(200);
    await p.click('[data-cxest="1"]'); await p.waitForTimeout(200);
    const lb = await p.evaluate(() => { const i = document.querySelector('#cxDi'); return i ? document.querySelector('label[for=cxDi]').innerText + '|' + i.placeholder : '' });
    ok(/Qual insumo/.test(lb), `${W}: insumo mostra a caixa "Qual insumo?" (${lb})`);
    await p.fill('#cxVi', '45,50');
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/caixa-insumo-${W}.png` });
    await p.click('[data-cxsv]'); await p.waitForTimeout(200);
    ok(/qual insumo/i.test(await p.innerText('#cxErr')), `${W}: sem escrever, pede "Escreva qual insumo"`);
    await p.fill('#cxDi', '5 kg de cebola'); await p.click('[data-cxsv]'); await p.waitForTimeout(300);
    ok(await ev(`cxdS(user.c).s.some(x=>x.tp==='ins'&&x.ds==='5 kg de cebola'&&x.v===45.5)`), `${W}: salva a explicação junto da saída`);
    ok(/5 kg de cebola/.test(await p.innerText('#v-caixa')), `${W}: a explicação aparece na lista e no "Para aprovar"`);
    for (const tp of ['gas', 'moto', 'out']) { await p.click('[data-cxnew]'); await p.waitForTimeout(150); await p.click(`[data-cxtp="${tp}"]`); await p.waitForTimeout(150); ok(await p.$('#cxDi'), `${W}: ${tp} também tem a caixa`); await p.click('[data-cxx]'); }
    await p.click('[data-cxnew]'); await p.click('[data-cxtp="desc"]'); await p.click('[data-cxest="0"]'); await p.fill('#cxVi', '12'); await p.fill('#cxDi', 'guardanapo'); await p.click('[data-cxsv]'); await p.waitForTimeout(300);
    ok(await ev(`cxdS(user.c).s.some(x=>x.tp==='insf'&&x.ds==='Descartável: guardanapo')`), `${W}: descartável fora do estoque guarda "Descartável: guardanapo"`);
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/caixa-lista-${W}.png`, fullPage: false });
    ok(!erros.length, `${W}: sem erro na página ${erros.join(' / ')}`);
    await ctx.close();
  }
  await b.close();
  R.forEach(([c, m]) => console.log((c ? 'OK  ' : 'FALHOU ') + m));
  process.exit(R.every(r => r[0]) ? 0 : 1);
})();
