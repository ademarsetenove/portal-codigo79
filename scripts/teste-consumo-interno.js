/* Teste do Consumo interno fora da contagem do sistema (22/12, pedido do Ademar): na lista de itens, "Pelo sistema" vira um tracinho e as vendas não baixam o item.
   Como rodar: na pasta do projeto, `python3 -m http.server 8079` e, em outro terminal, `node scripts/teste-consumo-interno.js`.
   Usa o protótipo (dados só no navegador, não toca no banco). Prints opcionais: SHOTS=/pasta W=390 */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html', SHOTS = process.env.SHOTS || '', W = +(process.env.W || 390);
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: W, height: W > 700 ? 900 : 844 }, isMobile: W <= 700, hasTouch: W <= 700, deviceScaleFactor: SHOTS ? 2 : 1 });
  const p = await ctx.newPage(), erros = []; p.setDefaultTimeout(6000); let bad = 0;
  const t = (n, ok, x) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FALHA ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))) };
  p.on('pageerror', e => erros.push(e.message));
  await p.route(/index\.html/, async r => { const res = await r.fetch(); const x = (await res.text()).replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: x.replace('</head>', '<style>.dcpo{display:none!important}</style></head>') }) });
  await p.goto(URL + '#entrar'); await p.waitForFunction(() => window.__ev); await p.fill('#cnpj', '59139633000128'); await p.fill('#senha', 'Ademar'); await p.click('#fLogin button[type=submit]'); await p.waitForTimeout(1200);
  const ev = s => p.evaluate(s => window.__ev(s), s), toca = s => W <= 700 ? p.tap(s) : p.click(s);
  // dois itens com 10 na contagem e 4 de saída por venda: um de consumo interno, outro de estoque seco
  await ev(`(()=>{const c=user.c,E=estS(c),h=iso(new Date());E.it=[{id:'ci',n:'Copo da equipe',cat:'Consumo interno',u:'un',q:10,pr:2,pm:2,min:8},{id:'es',n:'Copo de venda',cat:'Estoque seco',u:'un',q:10,pr:2,pm:2,min:8}];E.mov=[];E.tb=Date.now()-3*864e5;E.pmap={a:'i:ci',b:'i:es'};c.vp=[{dia:h,n:'A',q:4,v:40},{dia:h,n:'B',q:4,v:40}];c._sys=null;save(c);esV='itens';esCat='';esOpen=null;location.hash='estoque';estoque()})()`);
  await p.waitForTimeout(500); await p.evaluate(() => [...document.querySelectorAll('button')].filter(b => /^Agora não$/.test(b.textContent.trim()) && b.offsetParent).forEach(b => b.click()));
  const cx = (id, k) => p.locator(`.esr2[data-esop="${id}"] .bx .${k} b`).innerText(), sit = id => p.locator(`.esr2[data-esop="${id}"] .ft .sl`).innerText();
  const troca = async (id, v) => { await toca(`[data-escatt="${id}"]`); await p.waitForTimeout(150); await p.evaluate(v => { const s = [...document.querySelectorAll('select')].find(s => s === document.activeElement); s.value = v; s.parentElement.querySelector('[data-ok]').click() }, v); await p.waitForTimeout(250) };
  t('a venda baixa mesmo os dois itens no cálculo', await ev(`eSysAll(user.c,estS(user.c)).M.ci.out===4&&eSysAll(user.c,estS(user.c)).M.es.out===4`));
  t('consumo interno: tracinho em "Pelo sistema"', (await cx('ci', 'sys')).trim() === '—', await cx('ci', 'sys'));
  t('consumo interno: "Pela contagem" continua', /^10/.test(await cx('ci', 'cnt')), await cx('ci', 'cnt'));
  t('consumo interno: situação e valor pela contagem', await sit('ci') === 'Em dia' && await ev(`eV(estS(user.c).it[0])`) === 20, await sit('ci'));
  t('outra categoria segue igual', /^6/.test(await cx('es', 'sys')) && await sit('es') === 'Abaixo do mínimo', [await cx('es', 'sys'), await sit('es')]);
  if (SHOTS) { await p.locator('.esr2').first().scrollIntoViewIfNeeded(); await p.evaluate(() => scrollBy(0, 330)); await p.waitForTimeout(900); await p.screenshot({ path: `${SHOTS}/lista-${W}.png` }) }
  await troca('es', 'Consumo interno'); t('mudar para Consumo interno vira tracinho na hora', (await cx('es', 'sys')).trim() === '—' && await sit('es') === 'Em dia', [await cx('es', 'sys'), await sit('es')]);
  await troca('es', 'Estoque seco'); t('voltar a categoria traz o número de volta', /^6/.test(await cx('es', 'sys')), await cx('es', 'sys'));
  const m = await ev(`(()=>{const c=user.c,E=estS(c);esCntApply(c,E,{ci:9,es:6},'');return E.mov.filter(m=>m.t==='cnt').map(m=>[m.id,m.esp])})()`);
  t('na contagem, o esperado do consumo interno é o último contado', JSON.stringify(m) === '[["ci",10],["es",6]]', m);
  t('sem rolagem lateral', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  t('sem erro de JavaScript', !erros.length, erros);
  await b.close(); console.log(bad ? bad + ' falha(s)' : 'TUDO OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
