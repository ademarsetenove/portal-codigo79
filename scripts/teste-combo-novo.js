/* Teste do combo novo (26/12, pedido do Ademar): abre vazio e só entra na lista com item e preço.
   Como rodar: na pasta do projeto, `python3 -m http.server 8079` e, em outro terminal, `node scripts/teste-combo-novo.js`.
   Usa o protótipo (dados só no navegador, não toca no banco). Prints opcionais: SHOTS=/pasta W=390 */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html', SHOTS = process.env.SHOTS || '', W = +(process.env.W || 390);
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: W, height: W > 700 ? 900 : 844 }, isMobile: W <= 700, hasTouch: W <= 700, deviceScaleFactor: SHOTS ? 2 : 1 });
  const p = await ctx.newPage(), erros = []; p.setDefaultTimeout(8000); let bad = 0;
  const t = (n, ok, x) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FALHA ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))) };
  p.on('pageerror', e => erros.push(e.message)); p.on('console', m => m.type() === 'error' && /Error/.test(m.text()) && erros.push(m.text()));
  await p.route(/index\.html/, async r => { const res = await r.fetch(); const x = (await res.text()).replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: x.replace('</head>', '<style>.dcpo{display:none!important}</style></head>') }) });
  await p.goto(URL + '#entrar'); await p.waitForFunction(() => window.__ev); await p.fill('#cnpj', '59139633000128'); await p.fill('#senha', 'Ademar'); await p.click('#fLogin button[type=submit]'); await p.waitForTimeout(1200);
  const ev = s => p.evaluate(s => window.__ev(s), s), toca = s => W <= 700 ? p.tap(s) : p.click(s), txt = s => p.locator(s).first().innerText();
  const foto = async n => { if (SHOTS) { await p.waitForTimeout(300); await p.screenshot({ path: `${SHOTS}/${n}-${W}.png` }) } };
  const CB = () => ev('JSON.parse(JSON.stringify(st(user.c).combos||[]))'), val = j => p.getAttribute(`[data-pk="cb:${j}"]`, 'data-v'), esc = async (j, v) => { if (!await p.locator('#pkMod').count()) await toca(`[data-pk="cb:${j}"]`); await p.waitForTimeout(150); await p.fill('#pkQ', v); await toca(`[data-pkp="${v}"]`); await p.waitForTimeout(200) }, nova = async () => { await toca('#novoCb'); await p.waitForTimeout(250) };
  await ev(`(()=>{const c=user.c,s=st(c);s.meta=34;delete s.metaC;s.lojas={q:'nao',L:[]};const f=(n,p,ct)=>({n,p,ing:[['Insumo '+n,'un',1,ct]]});
    s.pratos=[f('Milk',30,9),f('Intenso',50,14),f('Batata',20,6),{n:'Sem ficha',p:10,ing:[]}];delete s.combos;c.nome='Loja de teste';save(c);location.hash='fichas';fichas()})()`);
  await p.waitForTimeout(600); await p.evaluate(() => [...document.querySelectorAll('button')].filter(b => /^Agora não$/.test(b.textContent.trim()) && b.offsetParent).forEach(b => b.click()));
  await toca('#fTabs [data-t=combos]'); await p.waitForTimeout(300); t('a lista começa vazia, sem combo inventado', (await CB()).length === 0, await CB());
  await nova(); t('novo: nada gravado e nenhum item marcado', (await CB()).length === 0 && await val(0) === '' && await p.inputValue('#cbN') === '' && !await p.locator('#cbP').count()); await foto('1-novo-combo');
  await toca('#fDrw .drw-x'); await p.waitForTimeout(200); t('fechar sem escolher não deixa sobra', (await CB()).length === 0);
  await nova(); await p.fill('#cbN', 'Dupla'); await p.locator('#cbN').dispatchEvent('change'); await p.waitForTimeout(150); await esc(0, 'Intenso');
  t('escolheu o item: mostra o custo, preço vazio, ainda sem gravar', /14,00/.test(await txt('#fEdit')) && await p.inputValue('#cbP') === '' && (await CB()).length === 0 && !/NaN|Infinity/.test(await txt('#fEdit')), await txt('#fEdit'));
  await toca('[data-cbact=add]'); await p.waitForTimeout(200); t('adicionar item abre uma linha vazia e já a escolha', await val(1) === '' && await p.locator('#pkMod').count() === 1); await esc(1, 'Batata'); await foto('2-itens-combo');
  t('cada item cabe numa linha, sem nada por cima', await p.evaluate(() => [...document.querySelectorAll('.cbit .r')].every(r => { const B = [...r.children].map(e => e.getBoundingClientRect()); return B.every((b, i) => !i || (b.left >= B[i - 1].right - 1 && b.top < B[0].bottom)) })));
  const topo = () => p.evaluate(() => document.querySelector('#cbP').getBoundingClientRect().top);
  await p.locator('#cbP').scrollIntoViewIfNeeded(); await p.fill('#cbP', '60'); const y0 = await topo(); await p.locator('#cbP').dispatchEvent('change'); await p.waitForTimeout(300); let L = await CB();
  t('com item e preço, entra na lista', L.length === 1 && L[0].n === 'Dupla' && L[0].p === 60 && L[0].it.map(x => x.n).join() === 'Intenso,Batata', L);
  t('ao criar, a tela não pula', Math.abs(await topo() - y0) < 60, [y0, await topo()]);
  await toca('[data-cbact=add]'); await p.waitForTimeout(150); await toca('[data-pkx]'); await p.waitForTimeout(150); await toca('#fDrw .drw-x'); await p.waitForTimeout(200); t('linha vazia não fica no combo pronto', (await CB())[0].it.length === 2, await CB());
  await toca('[data-cb="0"]'); await p.waitForTimeout(250); if (!await p.locator('[data-cbx="1"]').isVisible()) await toca('#fEdit .fxed summary'); await toca('[data-cbx="1"]'); await p.waitForTimeout(200); t('tirar item', (await CB())[0].it.length === 1);
  await toca('[data-cbact=del]'); await p.waitForTimeout(200); t('excluir', (await CB()).length === 0); await toca('.undot button'); await p.waitForTimeout(200); t('desfazer traz de volta', (await CB()).length === 1);
  await nova(); await esc(0, 'Milk'); await toca('[data-cbact=sug][data-v]'); await p.waitForTimeout(300); L = await CB(); t('usar o preço sugerido cria o combo', L.length === 2 && L[1].p > 0 && L[1].n, L); await toca('#fDrw .drw-x');
  await nova(); await esc(0, 'Sem ficha'); t('item sem ficha: avisa e não sugere preço', /sem ficha/.test(await txt('#fEdit .sug')) && !/NaN|Infinity/.test(await txt('#fEdit'))); await toca('[data-cbact=sair]'); await p.waitForTimeout(200); t('fechar sem criar', (await CB()).length === 2);
  t('sem rolagem lateral', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  t('sem erro de JavaScript', !erros.length, erros);
  await b.close(); console.log(bad ? bad + ' falha(s)' : 'TUDO OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
