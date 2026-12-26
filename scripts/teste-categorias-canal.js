/* Teste do filtro de categorias seguindo a loja e o canal de venda (26/12, pedido do Ademar).
   Como rodar: na pasta do projeto, `python3 -m http.server 8079` e, em outro terminal, `node scripts/teste-categorias-canal.js`.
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
  const ev = s => p.evaluate(s => window.__ev(s), s), toca = async s => { await (W <= 700 ? p.tap(s) : p.click(s)); await p.waitForTimeout(250) }, txt = s => p.locator(s).first().innerText();
  const foto = async n => { if (SHOTS) { await p.waitForTimeout(500); await p.screenshot({ path: `${SHOTS}/${n}-${W}.png` }) } };
  await ev(`(()=>{const c=user.c,s=st(c);s.meta=30;delete s.metaC;delete s.metaL;s.lojas={q:'sim',L:[{id:'p',n:'Loja Um',tp:'marca',cnpj:''},{id:'b',n:'Loja Dois',tp:'marca',cnpj:''}]};
    s.pcats=['Entradas Salão','Burgers Salão','Burgers Delivery','Nova vazia'];
    const f=(n,cat,x)=>({n,p:20,cat,ing:[['Insumo do teste '+n,'un',1,5]],...x});
    s.pratos=[f('Dadinho','Entradas Salão',{cn:'salao',lj:['p']}),f('Burger mesa','Burgers Salão',{cn:'salao',lj:['p']}),f('Burger casa','Burgers Delivery',{cn:'delivery',lj:['p']}),f('Pizza','Pizzas',{cn:'delivery',lj:['b']}),f('Suco','Bebidas',{})];
    s.combos=[];s.promos=[];save(c);location.hash='fichas';fichas()})()`);
  await p.waitForTimeout(600); await p.evaluate(() => [...document.querySelectorAll('button')].filter(b => /^Agora não$/.test(b.textContent.trim()) && b.offsetParent).forEach(b => b.click()));
  const ops = async () => (await p.locator('[data-fpcatsel] option').allInnerTexts()).map(x => x.trim()).join(' | ');
  const esc = async (s, v) => { await p.selectOption(s, v); await p.waitForTimeout(200) };
  const igual = async (n, q) => { const o = await ops(); t(n, o === q, o) };
  await igual('sem filtro, todas aparecem, até a vazia', 'Todas as categorias (5) | Entradas Salão (1) | Burgers Salão (1) | Burgers Delivery (1) | Nova vazia (0) | Bebidas (1) | Pizzas (1)');
  await esc('[data-fcns]', 'delivery'); await igual('Delivery próprio: só o que tem produto', 'Todas as categorias (3) | Burgers Delivery (1) | Bebidas (1) | Pizzas (1)');
  await esc('[data-fljs]', 'p'); await igual('Delivery próprio na Loja Um', 'Todas as categorias (2) | Burgers Delivery (1) | Bebidas (1)'); await foto('delivery');
  await esc('[data-fpcatsel]', 'Burgers Delivery'); await esc('[data-fcns]', 'salao');
  await igual('Salão na Loja Um', 'Todas as categorias (3) | Entradas Salão (1) | Burgers Salão (1) | Bebidas (1)');
  t('a categoria que não existe no canal novo é solta', (await p.inputValue('[data-fpcatsel]')) === '' && (await p.locator('#fichas .insr').count()) === 3);
  const mv = await txt('#metaV'); await ev('fichas()'); t('a meta já sai certa na troca', mv === await txt('#metaV') && /Salão/.test(mv), mv);
  await esc('[data-fpcatsel]', 'Bebidas'); await esc('[data-fcns]', 'delivery'); t('a categoria que existe nos dois canais fica escolhida', (await p.inputValue('[data-fpcatsel]')) === 'Bebidas');
  await esc('[data-fcns]', ''); await esc('[data-fljs]', 'b'); await igual('só a loja escolhida', 'Todas as categorias (2) | Bebidas (1) | Pizzas (1)');
  await toca('[data-ctpopen]'); t('o botão Categorias mostra todas, até a vazia', /Nova vazia/.test(await txt('#ctpMod')) && /Entradas Salão/.test(await txt('#ctpMod'))); await toca('#ctpMod .cvx');
  await esc('[data-fljs]', ''); t('tirar o filtro traz a vazia de volta', /Nova vazia \(0\)/.test(await ops()));
  t('sem rolagem lateral', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); t('sem erro de JavaScript', !erros.length, erros);
  await b.close(); console.log(bad ? bad + ' falha(s)' : 'TUDO OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
