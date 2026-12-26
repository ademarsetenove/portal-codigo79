/* Teste do nome da ficha editável no título (26/12, pedido do Ademar) e das ligações que usam o nome.
   Como rodar: na pasta do projeto, `python3 -m http.server 8079` e, em outro terminal, `node scripts/teste-nome-ficha.js`.
   Usa só o protótipo, não toca no banco. Prints opcionais: SHOTS=/pasta W=1280 */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html', SHOTS = process.env.SHOTS || '', W = +(process.env.W || 390);
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: W, height: W > 700 ? 900 : 844 }, isMobile: W <= 700, hasTouch: W <= 700, deviceScaleFactor: SHOTS ? 2 : 1 });
  const p = await ctx.newPage(), erros = []; p.setDefaultTimeout(8000); let bad = 0;
  const t = (n, ok, x) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FALHA ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))) };
  p.on('pageerror', e => erros.push(e.message));
  await p.route(/index\.html/, async r => { const res = await r.fetch(); const x = (await res.text()).replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: x.replace('</head>', '<style>.dcpo{display:none!important}</style></head>') }) });
  await p.goto(URL + '#entrar'); await p.waitForFunction(() => window.__ev); await p.fill('#cnpj', '59139633000128'); await p.fill('#senha', 'Ademar'); await p.click('#fLogin button[type=submit]'); await p.waitForTimeout(1200);
  const ev = s => p.evaluate(s => window.__ev(s), s), toca = s => W <= 700 ? p.tap(s) : p.click(s), H = '#fEdit [data-fxnm]';
  await ev(`(()=>{const c=user.c,s=st(c),E=estS(c);
    s.pratos.unshift({n:'Burger Teste',p:32.9,cn:'',cw:1,ing:[['Molho Teste','kg',.02,10]]},{n:'Outro Teste',p:20,cn:'',ing:[]});
    prodS(c).unshift({n:'Molho Teste',rq:1,ru:'kg',ing:[['Sal','kg',1,3]]});
    cbS(c).unshift({n:'Combo Teste',p:40,it:[{n:'Burger Teste',q:1}]});
    prS(c).unshift({alvo:'Burger Teste',pp:25,ate:iso(addD(5)),nv:1},{alvo:'Combo: Combo Teste',brinde:'Burger Teste',pp:0,ate:iso(addD(5)),nv:1});
    E.pmap=E.pmap||{};E.pmap['x burger do cardapio']='p:Burger Teste';E.pmap['combo do cardapio']='k:Combo Teste';ifdS(c).P['Burger Teste']={pi:39.9};
    ecoS(c).push({t:'ficha',pn:'Burger Teste',ing:'Molho Teste',de:'1',para:'2',d:1,at:Date.now()});
    c.vp=[{dia:iso(new Date()),n:'Burger Teste',q:2,v:60,c:'sal'}];save(c);location.hash='fichas';fichas()})()`);
  await p.waitForTimeout(500); await p.evaluate(() => [...document.querySelectorAll('button')].filter(b => /^Agora não$/.test(b.textContent.trim()) && b.offsetParent).forEach(b => b.click()));
  const abre = async s => { await ev(s); await p.waitForTimeout(300) }, muda = async (n, k = 'Enter') => { await toca(H); await p.keyboard.press('Control+A'); await p.keyboard.type(n); if (k) await p.keyboard.press(k); await p.waitForTimeout(300) };
  const nome = () => p.evaluate(() => document.querySelector('#fEdit .fxv h2').textContent.trim()), aberta = () => p.evaluate(() => !document.getElementById('fDrw').hidden);
  await abre(`abrirFicha(0)`);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/1-antes-${W}.png` });
  await toca(H); await p.waitForTimeout(150); t('tocar no nome abre para escrever', await p.evaluate(() => document.activeElement.matches('[data-fxnm][contenteditable=true]')));
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/2-editando-${W}.png` });
  await p.keyboard.type('Desisti'); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  t('Esc desiste, sem fechar a ficha', await nome() === 'Burger Teste' && await aberta(), await nome());
  await muda('Outro teste'); t('nome repetido não entra', await nome() === 'Burger Teste');
  await muda('Combo do dia'); t('"combo" não entra no produto pronto', await nome() === 'Burger Teste');
  await muda('Smash Novo');
  const s1 = await ev(`(()=>{const c=user.c,s=st(c);return {p:s.pratos[0].n,cb:s.combos[0].it[0].n,pr:s.promos[0].alvo,br:s.promos[1].brinde,pm:estS(c).pmap,pi:ifdS(c).P,eco:ecoS(c).slice(-1)[0].pn,venda:(eLinks(c,estS(c))('Burger Teste')||[0,{}])[1].n,campo:$('#fN').value}})()`);
  t('nome salvo na ficha e no campo de baixo', await nome() === 'Smash Novo' && s1.p === 'Smash Novo' && s1.campo === 'Smash Novo', s1);
  t('combo e promoções seguem o nome novo', s1.cb === 'Smash Novo' && s1.pr === 'Smash Novo' && s1.br === 'Smash Novo', s1);
  t('baixa pelas vendas continua ligada (escolhida e automática)', s1.pm['x burger do cardapio'] === 'p:Smash Novo' && s1.venda === 'Smash Novo', s1);
  t('preço do iFood e economia vão junto', s1.pi['Smash Novo'] && s1.pi['Smash Novo'].pi === 39.9 && !s1.pi['Burger Teste'] && s1.eco === 'Smash Novo', s1);
  t('Montar pelo cardápio ainda diz que já tem ficha', await ev(`(()=>{fmCat.zz=[{id:1,n:'B',it:[{id:9,n:'Burger Teste',p:30}]}];const r=fmItems(user.c,'zz')[0].it[0].tem;delete fmCat.zz;return r})()`));
  /* sair do nome tocando em outro botão: salva e o botão responde */
  await toca(H); await p.keyboard.press('Control+A'); await p.keyboard.type('Smash Dois'); await toca('#fEdit .fxed summary'); await p.waitForTimeout(400);
  t('sair tocando em "Editar ficha" salva e abre', await nome() === 'Smash Dois' && await p.evaluate(() => document.querySelector('#fEdit .fxed').open));
  await p.fill('#fN', 'Smash Tres'); await p.press('#fN', 'Tab'); await p.waitForTimeout(300);
  t('mudar pelo campo de baixo também leva o combo', await ev(`st(user.c).combos[0].it[0].n`) === 'Smash Tres' && await nome() === 'Smash Tres');
  await abre(`fecharFicha();fTab='combos';fichas();abrirCb(0)`); await muda('Combo Novo');
  const s2 = await ev(`(()=>{const s=st(user.c);return {n:s.combos[0].n,pr:s.promos[1].alvo,pm:estS(user.c).pmap['combo do cardapio']}})()`);
  t('combo: nome, promoção e venda', s2.n === 'Combo Novo' && s2.pr === 'Combo: Combo Novo' && s2.pm === 'k:Combo Novo' && await nome() === 'Combo Novo', s2);
  await abre(`fecharFicha();abrirCb(-1)`); t('combo novo, ainda sem nome, não tem título para tocar', !await p.$(H));
  await abre(`fecharFicha();fTab='prod';fichas();abrirProd(0)`); const n0 = await ev(`[prodS(user.c).length,estS(user.c).it.length]`); await muda('Molho Novo');
  const s3 = await ev(`(()=>{const c=user.c,s=st(c),I=insS(c);return {n:prodS(c)[0].n,g:s.pratos[0].ing[0][0],velho:!!I['molho teste'],novo:!!I['molho novo'],q:[prodS(c).length,estS(c).it.length],est:estS(c).it.filter(x=>/molho (teste|novo)/i.test(x.n)).map(x=>x.n)}})()`);
  t('produção própria: ficha que usa, insumo e estoque seguem, sem duplicar', s3.n === 'Molho Novo' && s3.g === 'Molho Novo' && !s3.velho && s3.novo && s3.q.join() === n0.join() && !s3.est.includes('Molho Teste'), { s3, n0 });
  await ev(`user.ct={ver:['fichas']};fTab='pratos';fichas();abrirFicha(0)`); t('contador só olha', !await p.$(H)); await ev(`delete user.ct`);
  t('nada passa da largura da tela', await p.evaluate(() => document.querySelector('#fEdit').scrollWidth <= document.querySelector('#fEdit').clientWidth + 1));
  t('sem erro de JavaScript', !erros.length, erros);
  await b.close(); console.log(bad ? bad + ' falha(s)' : 'TUDO OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
