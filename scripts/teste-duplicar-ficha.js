/* Teste do "Duplicar para" outra loja ou outra categoria na ficha (26/12, pedido do Ademar).
   Como rodar: na pasta do projeto, `python3 -m http.server 8079` e, em outro terminal, `node scripts/teste-duplicar-ficha.js`.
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
  const ev = s => p.evaluate(s => window.__ev(s), s), toca = async s => { const l = p.locator(s).first(); await (W <= 700 ? l.tap() : l.click()); await p.waitForTimeout(300) };
  const foto = async n => { if (SHOTS) { await p.waitForTimeout(600); await p.screenshot({ path: `${SHOTS}/${n}-${W}.png` }) } };
  const monta = lojas => ev(`(()=>{const c=user.c,s=st(c);s.meta=30;delete s.metaC;delete s.metaL;s.lojas=${lojas};s.pcats=['Burgers','Lanches da rua'];
    s.pratos=[{n:'Rua Burger',p:29.9,cat:'Burgers',cwc:'Do cardápio',lj:['b'],cn:'delivery',tw:'t1',mp:'Selar o blend',embOn:true,ei:[['Sacola','un',1,.5]],ing:[['Blend 160 g','un',1,6]]},{n:'Suco',p:9,cat:'Bebidas',ing:[['Laranja','un',2,1]]}];
    s.combos=[];s.promos=[];save(c);location.hash='fichas';fichas()})()`);
  const P = () => ev('JSON.stringify(st(user.c).pratos)').then(JSON.parse), abre = async n => { if (await p.locator('#fDrw').isVisible()) await toca('#fDrw .drw-x'); await toca(`#fichas .insr:has-text("${n}")`) }; // sempre pelo toque: o Voltar guarda um passo por toque
  await monta(`{q:'sim',L:[{id:'p',n:'Burgueria Sete Nove',tp:'marca',cnpj:''},{id:'b',n:'Burger de Rua',tp:'marca',cnpj:''}]}`);
  await p.waitForTimeout(600); await p.evaluate(() => [...document.querySelectorAll('button')].filter(b => /^Agora não$/.test(b.textContent.trim()) && b.offsetParent).forEach(b => b.click()));
  await abre('Rua Burger'); await foto('1-botao'); await toca('.fxvimg [data-dupo]');
  t('só oferece as lojas onde ainda não está', (await p.locator('[data-duplj]').allInnerTexts()).join() === 'Burgueria Sete Nove');
  t('a única outra loja já vem escolhida e o nome sugerido traz a loja', (await p.inputValue('#dupN')) === 'Rua Burger (Burgueria Sete Nove)', await p.inputValue('#dupN'));
  t('categoria e preço vêm do original', (await p.inputValue('#dupC')) === 'Burgers' && (await p.inputValue('#dupP')) === '29,90');
  await foto('2-loja'); await p.fill('#dupN', 'suco'); await toca('#dupF [type=submit]');
  t('nome repetido é recusado', /Já existe/.test(await p.innerText('#dupErr')) && (await P()).length === 2);
  await p.fill('#dupN', 'Seven Burger'); await p.fill('#dupP', '34,90'); await toca('#dupF [type=submit]');
  let L = await P(), q = L.find(x => x.n === 'Seven Burger'), o = L.find(x => x.n === 'Rua Burger');
  t('a cópia nasce na outra loja, com tudo da ficha', q && q.p === 34.9 && q.lj.join() === 'p' && q.cat === 'Burgers' && q.cn === 'delivery' && q.mp === 'Selar o blend' && q.ing[0][0] === 'Blend 160 g' && q.ei.length === 1, q);
  t('a cópia não fica ligada ao original', q && !q.tw && !q.cwc && o.tw === 't1'); t('o original continua igual', o.p === 29.9 && o.lj.join() === 'b');
  t('abre a cópia', (await ev('curRec(user.c).n')) === 'Seven Burger' && await p.locator('#fDrw').isVisible()); await foto('3-copia');
  await ev(`(()=>{const c=user.c;curRec(c).ing[0][2]=2;save(c)})()`); t('mudar a cópia não muda o original', (await P()).find(x => x.n === 'Rua Burger').ing[0][2] === 1);
  await toca('.undot button'); L = await P(); t('Desfazer tira só a cópia e volta para o original', L.length === 2 && !L.some(x => x.n === 'Seven Burger') && (await ev('curRec(user.c).n')) === 'Rua Burger', L.map(x => x.n));
  await toca('.fxvimg [data-dupo]'); await toca('[data-dupw=cat]'); t('a categoria atual não aparece', !(await p.locator('#dupC option').allInnerTexts()).includes('Burgers'));
  await toca('#dupF [type=submit]'); t('sem categoria, pede para escolher', /Escolha a categoria/.test(await p.innerText('#dupErr')));
  await p.selectOption('#dupC', 'Lanches da rua'); t('nome sugerido traz a categoria', (await p.inputValue('#dupN')) === 'Rua Burger (Lanches da rua)'); await foto('4-categoria');
  await p.selectOption('#dupC', '__nova'); await p.fill('#dupCn', 'Especiais'); await toca('#dupF [type=submit]'); q = (await P()).find(x => x.n === 'Rua Burger (Especiais)');
  t('cria a categoria e mantém a loja', q && q.cat === 'Especiais' && q.lj.join() === 'b' && (await ev('st(user.c).pcats.includes("Especiais")')), q);
  await toca('.undot button'); t('Desfazer tira também a categoria criada', !(await ev('pCats(user.c).includes("Especiais")')));
  await toca('.fxvimg [data-dupo]'); await p.keyboard.press('Escape'); await p.waitForTimeout(200); t('Esc fecha só a janela', !(await p.locator('#dupMod').count()) && await p.locator('#fDrw').isVisible());
  await toca('.fxvimg [data-dupo]'); await p.goBack(); await p.waitForTimeout(500); t('Voltar fecha só a janela', !(await p.locator('#dupMod').count()) && await p.locator('#fDrw').isVisible());
  // onde vai ser vendido (26/12): segue a categoria, e a pessoa pode trocar
  await ev(`(()=>{const c=user.c,s=st(c);s.pratos.push({n:'Mesa Burger',p:30,cat:'Burgers Salão',cn:'salao',lj:['b'],ing:[['Blend 160 g','un',1,6]]},{n:'Casa Burger',p:30,cat:'Linha casa',cn:'delivery',lj:['b'],ing:[['Blend 160 g','un',1,6]]});s.pcats.push('Só iFood');save(c);fichas()})()`);
  const cn = () => p.inputValue('#dupV'); await abre('Mesa Burger'); await toca('.fxvimg [data-dupo]'); t('começa com o canal do original', (await cn()) === 'salao'); await toca('[data-dupw=cat]');
  await p.selectOption('#dupC', 'Linha casa'); t('segue o canal dos produtos da categoria', (await cn()) === 'delivery', await cn()); await foto('5-canal');
  await p.selectOption('#dupC', 'Só iFood'); t('categoria vazia: segue o nome dela', (await cn()) === 'mkt', await cn());
  await p.selectOption('#dupC', '__nova'); await p.fill('#dupCn', 'Combos delivery'); t('categoria nova: segue o nome digitado', (await cn()) === 'delivery');
  await p.selectOption('#dupV', ''); await p.selectOption('#dupC', 'Linha casa'); t('o que a pessoa escolheu não muda sozinho', (await cn()) === ''); await p.selectOption('#dupV', 'delivery'); await toca('#dupF [type=submit]');
  q = (await P()).find(x => x.n === 'Mesa Burger (Linha casa)'); o = (await P()).find(x => x.n === 'Mesa Burger'); t('a cópia nasce no canal certo, com a embalagem ligada', q && q.cn === 'delivery' && q.cat === 'Linha casa' && q.embOn === true, q); t('o original continua no salão', o.cn === 'salao' && !o.embOn);
  await abre('Suco'); await toca('.fxvimg [data-dupo]'); t('produto em todas as lojas: oferece todas', (await p.locator('[data-duplj]').count()) === 2); await toca('#dupF [type=submit]'); t('sem loja, pede para escolher', /Escolha a loja/.test(await p.innerText('#dupErr')));
  await toca('[data-duplj=p]'); t('avisa que o original também aparece lá', /também aparece em Burgueria Sete Nove/.test(await p.innerText('#dupMod')));
  t('sem rolagem lateral', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('#dupMod .cvbox')].every(x => x.scrollWidth <= x.clientWidth))); await toca('[data-dupx]');
  await toca('#fDrw .drw-x'); await monta(`{q:'nao',L:[]}`); await abre('Suco'); await toca('.fxvimg [data-dupo]'); t('com uma loja só, vai direto para a categoria', !(await p.locator('[data-dupw],[data-duplj]').count()) && await p.locator('#dupC').isVisible()); await toca('[data-dupx]');
  t('sem erro de JavaScript', !erros.length, erros);
  await b.close(); console.log(bad ? bad + ' falha(s)' : 'TUDO OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
