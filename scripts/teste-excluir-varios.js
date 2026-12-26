/* Teste de excluir vários Produtos prontos de uma vez (26/12, pedido do Ademar).
   Como rodar: na pasta do projeto, `python3 -m http.server 8079` e, em outro terminal, `node scripts/teste-excluir-varios.js`.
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
  const foto = async n => { if (SHOTS) { await p.evaluate(() => { const e = document.querySelector('#fichas'); scrollTo(0, e.getBoundingClientRect().top + scrollY - 90) }); await p.waitForTimeout(500); await p.screenshot({ path: `${SHOTS}/${n}-${W}.png` }) } };
  const nomes = () => ev('st(user.c).pratos.map(p=>p.n)'), linha = n => `#fichas .insr:has-text("${n}")`;
  await ev(`(()=>{const c=user.c,s=st(c);s.meta=32;delete s.metaC;delete s.metaL;delete s.pcats;s.lojas={q:'nao',L:[]};
    const f=(n,p,ct,cwc)=>({n,p,ing:ct?[['Insumo '+n,'un',1,ct]]:[],cwc});
    s.pratos=[f('Original e fritas',36,10,'BURGERS'),f('Milk de Oreo',24,0,'MILKSHAKES'),f('Havaiano e fritas',38,0,'BURGERS'),f('Milk de Bacon',24,0,'MILKSHAKES'),f('Milk de Morango',24,0,'MILKSHAKES'),f('Fritas Trufada',38,0,'ENTRADAS')];
    s.combos=[];s.promos=[];save(c);location.hash='fichas';fichas()})()`);
  await p.waitForTimeout(600); await p.evaluate(() => [...document.querySelectorAll('button')].filter(b => /^Agora não$/.test(b.textContent.trim()) && b.offsetParent).forEach(b => b.click()));
  const antes = await nomes();
  t('o botão diz que exclui', /Excluir/.test(await txt('[data-fselon]'))); await foto('1-botao');
  await toca('[data-fselon]'); t('sem nada marcado, não há botão de excluir', !(await p.locator('[data-fsdel]').count()));
  await p.selectOption('[data-fpcatsel]', 'MILKSHAKES'); await p.waitForTimeout(200); await toca('[data-fsall]');
  t('marca a categoria inteira', /Excluir 3 produtos/.test(await txt('[data-fsdel]')), await txt('.fselp')); await foto('2-marcados');
  await p.selectOption('[data-fpcatsel]', 'ENTRADAS'); await p.waitForTimeout(200); t('avisa os marcados fora do filtro', /3 fora deste filtro/.test(await txt('.fselt')));
  await p.selectOption('[data-fpcatsel]', ''); await p.waitForTimeout(200); await toca('[data-fsdel]');
  t('exclui só os marcados', (await nomes()).join() === 'Original e fritas,Havaiano e fritas,Fritas Trufada', await nomes());
  t('aviso com Desfazer', /3 produtos excluídos/.test(await txt('.undot')), await txt('.undot')); await foto('3-excluidos');
  await toca('.undot button'); await p.waitForTimeout(300); t('Desfazer traz todos de volta, na mesma ordem', (await nomes()).join() === antes.join(), await nomes());
  await toca('[data-fselon]'); await toca(linha('Milk de Bacon')); await ev('st(user.c).pratos.shift()'); await ev('fichas()');
  t('se a lista mudou no meio, solta o marcado', !(await p.locator('[data-fsdel]').count()));
  await toca(linha('Fritas Trufada')); await p.fill('#fsCat', 'Porções'); await toca('[data-fsok]'); t('mudar a categoria em lote segue funcionando', await ev(`fPc(st(user.c).pratos.find(p=>p.n==='Fritas Trufada'))`) === 'Porções');
  await toca('[data-fselon]'); await toca(linha('Milk de Oreo')); await toca('[data-fsdel]'); await p.waitForTimeout(10800);
  t('fica guardado depois do aviso', !(await ev(`JSON.parse(localStorage.getItem('c79-59139633000128')).pratos.map(p=>p.n)`)).includes('Milk de Oreo'));
  t('sem rolagem lateral', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); t('sem erro de JavaScript', !erros.length, erros);
  await b.close(); console.log(bad ? bad + ' falha(s)' : 'TUDO OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
