/* Teste de "Compra em: pacote com 12" na lista de itens do estoque (22/12, pedido do Ademar): mudar quantas unidades vêm no pacote sem abrir o item.
   Como rodar: na pasta do projeto, `python3 -m http.server 8079` e, em outro terminal, `node scripts/teste-pacote-lista.js`.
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
  const ids = await ev(`(()=>{const c=user.c,E=estS(c),L=E.it.filter(y=>y.cat==='Bebidas').slice(0,4);const S=[['un','pacote',1],['un'],['pacote','un',1/50],['kg','g',.001]];L.forEach((x,i)=>{x.u=S[i][0];delete x.uc;delete x.cf;if(S[i][1]){x.uc=S[i][1];x.cf=S[i][2]}});save(c);esV='itens';esCat='Bebidas';esOpen=null;location.hash='estoque';estoque();return L.map(x=>x.id)})()`);
  await p.waitForTimeout(500); await p.evaluate(() => [...document.querySelectorAll('button')].filter(b => /^Agora não$/.test(b.textContent.trim()) && b.offsetParent).forEach(b => b.click()));
  const chip = i => `[data-esunt="uc"][data-esid="${ids[i]}"]`, cf = '.esunp [data-k=cf]', it = i => ev(`(()=>{const x=estS(user.c).it.find(y=>y.id==='${ids[i]}');return [x.u,x.uc,x.cf]})()`), txt = i => p.locator(chip(i)).innerText();
  await toca(chip(0)); await p.waitForTimeout(200); const y0 = await p.evaluate(() => scrollY);
  t('tocar na etiqueta abre com o cursor no número', await p.evaluate(s => document.activeElement === document.querySelector(s), cf));
  t('não entra no item', await ev('esOpen') === null);
  t('a janela cabe na tela', await p.evaluate(() => { const r = document.querySelector('.esunp').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth }));
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/1-editando-${W}.png` });
  await p.keyboard.type('12'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  t('digitar 12 e Enter salva', (await it(0))[2] === 12, await it(0));
  t('a etiqueta mostra "pacote com 12"', /pacote\s+com\s*12/.test(await txt(0)), await txt(0));
  t('continua na lista, no mesmo lugar', await ev('esV') === 'itens' && Math.abs(await p.evaluate(() => scrollY) - y0) < 5);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/2-salvo-${W}.png` });
  await toca(chip(0)); await p.fill(cf, '0'); await toca('.esunp [data-ok]'); await p.waitForTimeout(150);
  t('zero não é aceito', (await it(0))[2] === 12 && await p.locator(cf).isVisible());
  await toca('.esunp [data-x]');
  await toca(chip(1)); await p.selectOption('.esunp select', 'caixa'); await p.waitForTimeout(100);
  t('trocar para caixa pede o número', await p.evaluate(s => document.activeElement === document.querySelector(s), cf));
  await p.keyboard.type('24'); await toca('.esunp [data-ok]'); await p.waitForTimeout(300);
  t('caixa com 24 salva pelo botão', JSON.stringify(await it(1)) === '["un","caixa",24]', await it(1));
  await toca(chip(2)); t('conta em pacote e compra em unidade: mostra 50', await p.inputValue(cf) === '50', await p.inputValue(cf));
  await toca('.esunp [data-ok]'); await p.waitForTimeout(300);
  t('salvar sem mudar não estraga a conversão', Math.abs((await it(2))[2] - 1 / 50) < 1e-9, await it(2));
  await toca(chip(3)); await toca('.esunp [data-ok]'); await p.waitForTimeout(300);
  t('kg e g também fica igual', Math.abs((await it(3))[2] - .001) < 1e-9, await it(3));
  await toca(`[data-esunt="u"][data-esid="${ids[1]}"]`); await p.waitForTimeout(150); t('"Conta em" continua abrindo', await p.locator('.esunp select').isVisible() && !await p.locator(cf).count()); await toca('.esunp [data-x]');
  t('sem rolagem lateral', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  t('sem erro de JavaScript', !erros.length, erros);
  await b.close(); console.log(bad ? bad + ' falha(s)' : 'TUDO OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
