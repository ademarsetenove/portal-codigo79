/* Teste do recebimento separado da cotação (22/12, pedido do Ademar: "clica em Receber agora e vai para a de cotação").
   Como rodar: `python3 -m http.server 8079` na pasta do projeto e `node scripts/teste-receber.js`. Prints: SHOTS=/pasta
   Usa o protótipo (dados só no navegador). Confere todos os botões que levam ao recebimento, no celular e no computador, como dono e como equipe. */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html', SHOTS = process.env.SHOTS || '';
let bad = 0, W = 0; const t = (n, ok, x) => { if (!ok) bad++; console.log((ok ? 'ok    ' : 'FALHA ') + W + ' ' + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))) };
(async () => {
  const b = await chromium.launch();
  for (W of [390, 1280]) {
    const ctx = await b.newContext({ viewport: { width: W, height: 844 }, isMobile: W < 700, hasTouch: W < 700, deviceScaleFactor: SHOTS ? 2 : 1 });
    const p = await ctx.newPage(), erros = []; p.setDefaultTimeout(6000); p.on('pageerror', e => erros.push(e.message));
    await p.route(/index\.html/, async r => { const res = await r.fetch(); const x = (await res.text()).replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: x.replace('</head>', '<style>.dcpo{display:none!important}</style></head>') }) });
    await p.goto(URL + '#entrar'); await p.waitForFunction(() => window.__ev); await p.fill('#cnpj', '59139633000128'); await p.fill('#senha', 'Ademar'); await p.click('#fLogin button[type=submit]'); await p.waitForTimeout(1200);
    const ev = s => p.evaluate(s => window.__ev(s), s);
    const click = async s => { await p.locator(s).first().click(); await p.waitForTimeout(500) };
    const tela = () => ev(`({h:location.hash,r:!!document.querySelector('#esB .pvrcvs'),t:(document.querySelector('#esB h1')||{}).innerText||''})`);
    const abriu = async (n, f) => { const x = await tela(); t(n, x.h === '#estoque' && x.r && x.t.includes(f), x) };
    const ir = async h => { await ev(`(()=>{pvRcvK=null;coChg=null;pvTab='receber';esV='comprar';if(location.hash==='#${h}')route();else location.hash='${h}'})()`); await p.waitForTimeout(500) };
    await ev(`(()=>{const c=user.c,s=st(c),E=estS(c);E.inv=E.inv||{};E.inv.since=E.inv.last=Date.now();document.documentElement.classList.remove('invlock');
      E.it.push({id:'ta',n:'Queijo teste',cat:'Estoque frio',u:'kg',q:2,min:1,pr:30},{id:'tb',n:'Presunto teste',cat:'Estoque frio',u:'kg',q:1,min:1,pr:20});
      cotS(c).forEach(Q=>delete Q.ped);cotS(c).unshift({id:'qt',t:'Cotação teste',at:Date.now()-864e5,lim:Date.now()-8e6,it:[],resp:[]});s.pedD=[{id:'dt',f:'Padaria Teste',at:Date.now()-36e5,ent:pvT0(),t:60,L:[{id:'ta',n:'Queijo teste',q:2,p:30}]}];
      const Q=cotS(c)[0];Q.ped={'111':{at:Date.now()-72e5,f:'Laticínio Teste',ent:pvT0(),t:200,L:[{k:'e:ta',id:'ta',n:'Queijo teste',b:'kg',q:4,p:30},{k:'e:tb',id:'tb',n:'Presunto teste',b:'kg',q:4,p:20},{k:'zz',id:'',n:'Fora do estoque',b:'un',q:1,p:5}]}};window.__q='q:'+Q.id+':111';save(c)})()`);
    const K = await ev('__q');
    await ir('estoque'); await click(`[data-pvrcv="${K}"]`); await abriu('Receber agora (pedido da cotação) abre a tela de receber', 'Laticínio Teste');
    t('vem com os itens e avisa o que não está no estoque', await p.locator('#esB [data-cpq]').count() === 2 && /Não está no estoque/.test(await p.innerText('#esB')));
    t('sem rolagem lateral', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/receber-${W}.png` });
    await click('#vtb'); let x = await tela(); t('Voltar do portal volta para a lista', x.h === '#estoque' && !x.r && await p.locator('[data-pvrcv]').count() === 2, x);
    await click('[data-pvrcv="d:dt"]'); await abriu('Receber agora (pedido direto) abre a mesma tela', 'Padaria Teste');
    await click('#esB [data-pvrcvx]'); t('"Pedidos para receber" fecha a tela', !(await tela()).r);
    await ir('compras'); const i = await ev(`cpPend(user.c).findIndex(r=>r.k==='q')`); await click(`[data-cpchg="${i}"]`); await abriu('Entrada de compras › Chegou', 'Laticínio Teste');
    // "Chegou" de dentro da Cotação: o botão fica no pedido de cada fornecedor
    await ir('cotacao'); await ev(`(()=>{const Q=cotS(user.c)[0];coSel=Q.id;const b=document.createElement('button');b.id='tcg';b.dataset.cochg='111';document.querySelector('.view.on,.view.active').appendChild(b);b.click()})()`); await p.waitForTimeout(500); await abriu('Cotação › Chegou sai da cotação', 'Laticínio Teste');
    // nota em XML a partir desta tela
    await p.setInputFiles('#esB [data-cpnf]', { name: 'n.xml', mimeType: 'text/xml', buffer: Buffer.from('<nfeProc><NFe><infNFe><ide><nNF>12</nNF></ide><emit><CNPJ>11111111000111</CNPJ><xNome>Laticinio Teste</xNome></emit><det nItem="1"><prod><xProd>QUEIJO TESTE</xProd><uCom>KG</uCom><qCom>4</qCom><vUnCom>30</vUnCom><vProd>120</vProd></prod></det></infNFe></NFe></nfeProc>') }); await p.waitForTimeout(700);
    t('XML da nota abre a conferência da nota', await p.locator('.esnf').count() > 0); await ev('esNF=null');
    // dá entrada
    await ir('estoque'); await click(`[data-pvrcv="${K}"]`); await p.locator('[data-cpq="0"]').fill('3'); await click('[data-pvok]');
    x = await ev(`(()=>{const E=estS(user.c),g=i=>E.it.find(y=>y.id===i).q;return {a:g('ta'),b:g('tb'),pend:cpPend(user.c).length,o:E.mov[E.mov.length-1].o,h:location.hash,r:!!document.querySelector('.pvrcvs')}})()`);
    t('dá entrada, soma no estoque e volta para a lista', x.a === 5 && x.b === 5 && x.pend === 1 && /^Cotação/.test(x.o) && x.h === '#estoque' && !x.r, x);
    // equipe
    await ev(`(()=>{delete cotS(user.c)[0].ped['111'].chg;save(user.c);user={c:user.c,ger:{n:1,nome:'Davi',cg:'estoquista',perms:['semana'],pv:1,pk2:1,pk3:1,pk4:1}};pvRcvK=null;location.hash='ghoje'})()`); await p.waitForTimeout(700);
    await click(`[data-pvrcvgo="${K}"]`); await abriu('colaborador sem acesso à Cotação: Conferir e dar entrada', 'Laticínio Teste');
    t('sem acesso à Lista de itens, não oferece a nota', await p.locator('#esB [data-cpnf]').count() === 0);
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/receber-equipe-${W}.png` });
    await click('#esB [data-pvrcvx]'); await click(`[data-pvrcv="${K}"]`); await abriu('colaborador: Receber agora', 'Laticínio Teste');
    t('sem erro de JavaScript', !erros.length, erros); await ctx.close();
  }
  await b.close(); console.log(bad ? bad + ' falha(s)' : 'TUDO OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
