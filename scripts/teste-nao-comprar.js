/* Teste do "Não vou comprar esta semana" no Preciso comprar (21/12, pedido do Ademar).
   Como rodar: na pasta do projeto, `python3 -m http.server 8079` e, em outro terminal, `node scripts/teste-nao-comprar.js`.
   Usa o protótipo (dados só no navegador, não toca no banco). Prints opcionais: SHOTS=/pasta W=390 */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html', SHOTS = process.env.SHOTS || '', W = +(process.env.W || 390);
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: W, height: W > 700 ? 900 : 844 }, isMobile: W <= 700, hasTouch: W <= 700, deviceScaleFactor: SHOTS ? 2 : 1 });
  const p = await ctx.newPage(), erros = []; p.setDefaultTimeout(6000); let bad = 0;
  const t = (n, ok, x) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FALHA ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))) };
  p.on('pageerror', e => erros.push(e.message));
  await p.route(/index\.html/, async r => { const res = await r.fetch(); const x = (await res.text()).replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: x.replace('</head>', '<style>.dcpo{display:none!important}</style></head>') }) }); // os avisos que abrem sozinhos (lembrete do inventário) não fazem parte deste teste
  const login = async () => { await p.goto(URL + '#entrar'); await p.waitForFunction(() => window.__ev); await p.fill('#cnpj', '59139633000128'); await p.fill('#senha', 'Ademar'); await p.click('#fLogin button[type=submit]'); await p.waitForTimeout(1200) };
  await login();
  const ev = s => p.evaluate(s => window.__ev(s), s);
  const fecha = () => p.evaluate(() => [...document.querySelectorAll('button')].filter(b => /^Agora não$/.test(b.textContent.trim()) && b.offsetParent).forEach(b => b.click()));
  const shot = async (n, sel) => { if (!SHOTS) return; if (sel) await p.evaluate(s => { const e = document.querySelector(s); if (e) scrollTo(0, e.getBoundingClientRect().top + scrollY - 90) }, sel); await p.waitForTimeout(400); await p.screenshot({ path: `${SHOTS}/${n}-${W}.png` }) };
  // três itens do mesmo fornecedor abaixo do mínimo
  const ids = await ev(`(()=>{const c=user.c,E=estS(c);eInv(E).dia=1;const L=E.it.filter(x=>x.cat==='Estoque frio').slice(0,3);L.forEach((x,i)=>{x.min=10;x.ideal=20;x.q=i;x.pr=x.pr||5;x.f='Fornecedor Teste'});save(c);esV='comprar';pvTab='precisa';esBy='cat';esGo='Estoque frio';location.hash='estoque';estoque();return L.map(x=>x.id)})()`);
  await p.waitForTimeout(500); await fecha();
  const n0 = await ev('eBuy(estS(user.c).it).length'), id = ids[0], row = `[data-esrowpd="${id}"]`;
  await shot('1-lista', '.esgp.open');
  await p.click(`[data-pvnv="${id}"]`); await p.waitForTimeout(300);
  t('sai da lista', await p.locator(row).count() === 0);
  t('os outros continuam', await p.locator(`[data-esrowpd="${ids[1]}"]`).count() === 1);
  t('o toque no botão não marca o item', await ev('pvSelI.size') === 0);
  t('sai da conta (Início, cotação automática, "Cotar tudo")', await ev('eBuy(estS(user.c).it).length') === n0 - 1);
  await shot('2-saiu');
  await p.click('.undot button'); await p.waitForTimeout(300);
  t('Desfazer traz de volta', await p.locator(row).count() === 1);
  await p.click(`[data-pvnv="${id}"]`); await p.waitForTimeout(300);
  await p.click('.pvnvl>summary'); await p.waitForTimeout(200);
  t('aparece em "Não vou comprar esta semana"', await p.locator(`.pvnvl [data-pvnvx="${id}"]`).isVisible());
  await shot('3-fora-da-lista', '.pvnvl');
  t('sem rolagem lateral', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  t('pedido manual do fornecedor entra com 0 só nele', await ev(`(()=>{pvMan={f:'Fornecedor Teste',L:[]};pvPullM(user.c);const L=pvMan.L;pvMan=null;return L.find(o=>o.id==='${id}').pk===0&&L.find(o=>o.id==='${ids[1]}').pk>0})()`));
  t('compra recorrente entra com 0 só nele', await ev(`(()=>{const E=estS(user.c),q=i=>pvRqt({id:'zz'},{id:i,q:4},E.it.find(x=>x.id===i));return q('${id}')===0&&q('${ids[1]}')===4})()`));
  await p.click(`[data-pvnvx="${id}"]`); await p.waitForTimeout(300);
  t('"Voltar para a lista" funciona', await p.locator(row).count() === 1);
  // o dia em que volta: próximo dia de inventário, de 1 a 7 dias, em qualquer combinação
  t('volta no próximo dia de inventário', await ev(`(()=>{const T=fromIso(iso(new Date())),E={inv:{}};for(let d=0;d<7;d++){E.inv.dia=d;const D=fromIso(eNvAte(E)),n=Math.round((D-T)/864e5);if(D.getDay()!==d||n<1||n>7)return false}return true})()`));
  t('volta sozinho quando o dia chega', await ev(`(()=>{const x=estS(user.c).it.find(y=>y.id==='${id}');x.nv=iso(new Date());const a=eBuy([x]).length;x.nv=iso(new Date(Date.now()+864e5));const b=eBuy([x]).length;delete x.nv;return a===1&&b===0})()`));
  await p.click(`[data-pvnv="${id}"]`); await p.waitForTimeout(1500); await p.reload(); await p.waitForFunction(() => window.__ev); await p.waitForTimeout(1000);
  if (!await ev('!!(user&&user.c)')) await login();
  t('continua fora depois de sair e voltar', await ev(`eNv(estS(user.c).it.find(x=>x.id==='${id}'))`));
  t('sem erro de JavaScript', !erros.length, erros);
  await b.close(); console.log(bad ? bad + ' falha(s)' : 'TUDO OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
