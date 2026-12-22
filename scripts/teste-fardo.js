/* Teste do FARDO nas unidades do estoque (22/12, pedido do Ademar): contagem, compra, edição em lote, item novo, planilha e nota.
   Como rodar: na pasta do projeto, `python3 -m http.server 8079` e, em outro terminal, `node scripts/teste-fardo.js`.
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
  const id = await ev(`(()=>{const c=user.c,x=estS(c).it.find(y=>y.cat==='Bebidas');x.u='un';delete x.uc;delete x.cf;x.q=0;x.min=30;delete x.ideal;save(c);esV='itens';esCat='Bebidas';esOpen=null;location.hash='estoque';estoque();return x.id})()`);
  await p.waitForTimeout(500); await p.evaluate(() => [...document.querySelectorAll('button')].filter(b => /^Agora não$/.test(b.textContent.trim()) && b.offsetParent).forEach(b => b.click()));
  const it = () => ev(`(()=>{const x=estS(user.c).it.find(y=>y.id==='${id}');return [x.u,x.uc,x.cf]})()`), chip = k => `[data-esunt="${k}"][data-esid="${id}"]`;
  await toca(chip('uc')); await p.selectOption('.esunp select', 'fardo'); await p.waitForTimeout(150);
  t('lista: pergunta "Quantas unidades vêm em 1 fardo?"', /Quantas unidades vêm em 1 fardo\?/.test(await p.locator('.esunp').innerText()));
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/1-fardo-${W}.png` });
  await p.keyboard.type('12'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  t('lista: salva fardo com 12', JSON.stringify(await it()) === '["un","fardo",12]' && /fardo\s+com\s*12/.test(await p.locator(chip('uc')).innerText()), await it());
  await ev(`esV='item';esOpen='${id}';esMoreO=true;estoque()`); await p.waitForTimeout(300);
  t('item: compra em fardo com 12', await p.inputValue('.esun [data-esf2=uc]') === 'fardo' && await p.inputValue('.esun [data-esf2=cf]') === '12');
  t('item: precisa comprar 3 fardos', /3 fardos/.test(await p.locator('#esNeed').innerText()), await p.locator('#esNeed').innerText());
  await p.selectOption('.esun [data-esf2=u]', 'fardo'); await p.waitForTimeout(300);
  t('item: conta no estoque em fardo', (await it())[0] === 'fardo');
  t('contagem arredonda fardo para inteiro e usa o plural', await ev(`eRd(1.2,'fardo')===2&&uP(2,'fardo')==='fardos'`));
  t('planilha: "FD" e "fardo" viram fardo', await ev(`impUnit('FD')==='fardo'&&impUnit('fardo')==='fardo'&&impUnit('cx')==='caixa'`));
  t('nota em fardo: item em fardo, em caixa e contado em caixa', await ev(`nfF('FD',{u:'un',uc:'fardo',cf:12})===12&&nfF('FD',{u:'un',uc:'caixa',cf:24})===24&&nfF('FD',{u:'caixa'})===1&&nfF('CX',{u:'un',uc:'caixa',cf:6})===6&&nfF('FD',{u:'fardo'})===1`));
  await ev(`esV='itens';esOpen=null;esSel=new Set(['${id}']);esBulk='ed';estoque()`); await p.waitForTimeout(300);
  t('edição em lote tem fardo na contagem e na compra', await p.evaluate(() => ['#esBeU', '#esBeUc'].every(s => document.querySelector(s + ' option[value=fardo]'))));
  await ev(`esSel=null;esBulk='';esAdd=true;estoque()`).catch(() => { }); await p.waitForTimeout(300);
  t('item novo tem fardo', await p.evaluate(() => !!document.querySelector('#esNu option[value=fardo]')));
  t('sem rolagem lateral', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  t('sem erro de JavaScript', !erros.length, erros);
  await b.close(); console.log(bad ? bad + ' falha(s)' : 'TUDO OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
