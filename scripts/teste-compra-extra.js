/* Teste da "Compra extra" pelo estoque (28/12, pedido do Ademar): marcar itens na lista e na tela do item, tudo na mesma lista de compra.
   Como rodar: na pasta do projeto, `python3 -m http.server 8079` e, em outro terminal, `node scripts/teste-compra-extra.js`.
   Usa o protótipo (dados só no navegador, não toca no banco). Prints opcionais: SHOTS=/pasta W=390 */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html', SHOTS = process.env.SHOTS || '', W = +(process.env.W || 390);
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: W, height: W > 700 ? 900 : 844 }, isMobile: W <= 700, hasTouch: W <= 700, deviceScaleFactor: SHOTS ? 2 : 1 });
  const p = await ctx.newPage(), erros = []; p.setDefaultTimeout(6000); let bad = 0;
  const t = (n, ok, x) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FALHA ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))) };
  p.on('pageerror', e => erros.push(e.message));
  await p.route(/index\.html/, async r => { const res = await r.fetch(); const x = (await res.text()).replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: x.replace('</head>', '<style>.dcpo{display:none!important}</style></head>') }) });
  const login = async () => { await p.goto(URL + '#entrar'); await p.waitForFunction(() => window.__ev); await p.fill('#cnpj', '59139633000128'); await p.fill('#senha', 'Ademar'); await p.click('#fLogin button[type=submit]'); await p.waitForTimeout(1200) };
  await login();
  const ev = s => p.evaluate(s => window.__ev(s), s), w = ms => p.waitForTimeout(ms);
  const shot = async n => { if (SHOTS) { await w(500); await p.screenshot({ path: `${SHOTS}/${n}-${W > 700 ? 'computador' : 'celular'}.png` }) } };
  const lat = async n => t('sem rolagem lateral: ' + n, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const ped = () => ev(`JSON.parse(JSON.stringify((st(user.c).pedD||[]).filter(z=>z.ext)))`);
  // o estoque do protótipo, com o inventário fora do caminho; o 1º item fica sem fornecedor e compra em caixa com 12
  const ids = await ev(`(()=>{const c=user.c,E=estS(c);eInv(E).dia=(new Date().getDay()+3)%7;st(c).pedD=[];const L=E.it.filter(x=>x.cat!==EPROD).sort((a,b)=>a.n.localeCompare(b.n,'pt')).slice(0,6);L.forEach(x=>{x.q=0;x.min=2;x.ideal=0;x.pr=5});Object.assign(L[0],{f:'',fs:[],u:'un',uc:'caixa',cf:12});save(c);esOrd='n';esV='itens';location.hash='estoque';estoque();return L.map(x=>x.id)})()`);
  await w(600);
  const ck = i => `.esr2 [data-exck="${ids[i]}"]`;
  t('todo cartão de compra tem a caixinha', await p.locator('.esr2 .exck').count() > 3);
  await p.click(ck(0)); await w(150);
  t('marcar não abre o item', await ev('esV') === 'itens');
  t('a caixinha fica marcada', await p.getAttribute(ck(0), 'aria-checked') === 'true');
  await p.click(ck(1)); await p.click(ck(2)); await w(150);
  let P = await ped();
  t('3 itens na mesma compra', P.length === 1 && P[0].L.length === 3, P);
  t('1 caixa com 12 entra como 12 unidades', P[0].L[0].q === 12, P[0].L[0]);
  await p.evaluate(s => scrollTo(0, document.querySelector(s).getBoundingClientRect().top + scrollY - 130), ck(2)); await shot('1-marcar-na-lista'); await lat('lista');
  await p.click(ck(2)); await w(100);
  t('desmarcar tira da compra', (await ped())[0].L.length === 2);
  // tela do item
  await p.click(`[data-esop="${ids[3]}"] .esth, [data-esop="${ids[3]}"] .sl`); await w(400);
  await p.click('#esB > button.exck'); await w(150);
  t('marcar pela tela do item', (await ped())[0].L.length === 3);
  await shot('2-tela-do-item'); await lat('item');
  // lista
  await p.click('[data-exgo]'); await w(500);
  t('abre a lista com os 3', await p.locator('[data-exq]').count() === 3);
  t('a barra some na lista', await p.locator('#exBarB').count() === 0);
  await p.fill(`[data-exq="${ids[0]}"]`, '2'); await w(600);
  t('quantidade em caixa muda o pedido', (await ped())[0].L.find(o => o.id === ids[0]).q === 24);
  await p.evaluate(() => { document.activeElement.blur(); scrollTo(0, 0) }); await shot('3-lista-de-compra'); await lat('lista de compra');
  await p.click(`[data-exrm="${ids[1]}"]`); await w(300);
  t('Tirar funciona', (await ped())[0].L.length === 2);
  await p.click('.undot button'); await w(500);
  t('Desfazer traz de volta e continua na lista', (await ped())[0].L.length === 3 && await p.locator('[data-exq]').count() === 3);
  const nm = await ev(`estS(user.c).it.find(x=>x.id==='${ids[4]}').n`);
  await p.fill('#pvMq', nm); await w(500); await p.click(`[data-pvadd="${ids[4]}"]`); await w(300);
  t('somar item pela busca', (await ped())[0].L.length === 4);
  await p.click(`[data-pvimg^="d:"]`); await w(300);
  t('mandar no WhatsApp abre a escolha', await p.locator('.pvsh').isVisible()); await p.click('[data-pvshx]');
  await ev(`(async()=>{const c=user.c,k='d:'+exOf(c).id;const b=await pvImgMake(c,pvImgSrc(c,k));window.__img=await new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(b)})})()`);
  if (SHOTS) require('fs').writeFileSync(`${SHOTS}/4-imagem.jpg`, Buffer.from((await p.evaluate(() => window.__img)).split(',')[1], 'base64'));
  await ev(`(()=>{pvGo('fazer')})()`); await w(400);
  t('aparece em Lançar pedidos, sem "Atrasado"', /Compra extra/i.test(await p.innerText('#esB')) && !/Atrasado/.test(await p.innerText('#esB')));
  await p.click('[data-pvfze]'); await w(400);
  t('Abrir a lista volta para ela', await p.locator('[data-exq]').count() === 4);
  await w(600); await p.reload(); await p.waitForFunction(() => window.__ev); await w(1000); if (!await ev('!!(user&&user.c)')) await login();
  t('a lista continua depois de sair e voltar', (await ped())[0].L.length === 4);
  // comprei
  await ev(`exGo()`); await w(500); await p.click('[data-cxtok]'); await w(600);
  t('Já comprei abre a tela de receber', await p.locator('[data-cpq]').count() === 4);
  const i1 = (await ped())[0].L.findIndex(o => o.id === ids[1]);
  await p.fill(`[data-cpq="${i1}"]`, '0'); await shot('5-dar-entrada'); await lat('receber');
  await p.click('[data-pvok]'); await w(500);
  const r = await ev(`(()=>{const E=estS(user.c),x=E.it.find(y=>y.id==='${ids[0]}'),m=E.mov.filter(z=>z.id===x.id&&z.t==='in').pop();return {q:x.q,f:x.f,mf:m.f,o:m.o,forn:cfvAll(user.c).some(F=>F.n===EXN),y:E.it.find(y=>y.id==='${ids[1]}').q}})()`);
  t('o estoque sobe', r.q === 24 && r.y === 0, r);
  t('"Compra extra" não vira fornecedor', !r.f && !r.mf && r.o === 'Compra extra' && !r.forn, r);
  P = await ped(); const ab = P.filter(z => z.fz);
  t('o que não achou continua na lista aberta', ab.length === 1 && ab[0].L.length === 1 && ab[0].L[0].id === ids[1], P);
  // pedir ao fornecedor e agendar o recebimento, sem dar entrada (28/12)
  await ev(`(()=>{st(user.c).pedD=[];st(user.c).fornC=[{n:'Fornecedor Zap',tel:'83999990000',v:'Bia'}];const c=user.c,E=estS(c);[0,1].forEach(i=>exAdd(c,E.it.find(x=>x.id===${JSON.stringify(ids)}[i])));save(c);exGo()})()`); await w(400);
  await p.evaluate(() => scrollTo(0, 1e5)); await shot('7-botoes');
  await p.click('.pvform [data-exag]'); await w(300);
  await p.selectOption('#exAf', 'Fornecedor Zap'); await p.fill('#exAh', '14:00'); await shot('8-agendar'); await lat('agendar'); await p.click('[data-exagok]'); await w(500);
  P = await ped(); t('agendar fecha a lista sem dar entrada', P.length === 1 && !P[0].fz && !P[0].chg && P[0].ent && P[0].eh === '14:00' && P[0].f === 'Fornecedor Zap', P);
  t('está em Pedidos para receber', await ev('pvTab') === 'receber' && /Fornecedor Zap/.test(await p.innerText('#esB'))); if (SHOTS) await w(2500); await shot('9-para-receber'); await lat('para receber');
  await ev(`(()=>{const c=user.c;exAdd(c,estS(c).it.find(x=>x.id==='${ids[2]}'));save(c)})()`); P = await ped();
  t('o próximo item começa outra lista', P.length === 2 && P.filter(z => z.fz).length === 1 && P.find(z => !z.fz).L.length === 2, P);
  await p.click('.pvc [data-pvfze]'); await w(400);
  t('Editar abre o pedido certo', await p.locator('[data-exq]').count() === 2);
  await p.fill(`[data-exq="${ids[1]}"]`, '7'); await w(600); await p.click('.pvbt [data-pvtab="receber"]'); await w(300);
  P = await ped(); t('editar não tira de Para receber', P.find(z => z.L.length === 2 && !z.fz)?.L[1].q > 0 && P.filter(z => z.fz).length === 1, P);
  await ev(`(()=>{const c=user.c,k='d:'+exOf(c).id;exGo();pvAfterImg(c,k,{n:'Fornecedor Zap',k:'f'})})()`); await w(900);
  P = await ped(); t('mandou para o fornecedor: pergunta quando chega', await p.locator('.exag').isVisible() && P.every(z => !z.fz && z.f === 'Fornecedor Zap'), P);
  await p.click('[data-exagok]'); await w(400); t('os dois ficam agendados', (await ped()).every(z => z.ent));
  // escolher a medida de compra (28/12): conta em pacote, compra em caixa com 36, mas hoje vai comprar pacote
  await ev(`(()=>{const c=user.c,E=estS(c),x=E.it.find(x=>x.id==='${ids[5]}');Object.assign(x,{u:'pacote',uc:'caixa',cf:36,q:21,min:36,ideal:60,pr:10,pm:10,mult:0});delete x.emb;st(c).pedD=[];exAdd(c,x);save(c);exGo()})()`); await w(400);
  const l1 = async () => (await ped())[0].L[0], mu = `[data-exmu="${ids[5]}"]`, qx = `[data-exq="${ids[5]}"]`, op = tx => p.selectOption(mu, { label: tx });
  t('começa na medida do cadastro', (await l1()).q === 36 && await p.$eval(mu, s => s.selectedOptions[0].text) === 'caixa com 36', await p.$eval(mu, s => [...s.options].map(o => o.text)));
  await op('pacote'); await w(300);
  t('em pacote, sugere só o que falta', (await l1()).q === 39 && await p.inputValue(qx) === '39', await l1());
  await p.fill(qx, '40'); await w(600); t('40 pacotes grava 40', (await l1()).q === 40, await l1()); await shot('10-medida'); await lat('medida');
  t('a lista do WhatsApp sai em pacotes', await ev(`(()=>{const z=pvImgSrc(user.c,'d:'+exOf(user.c).id).L[0];return z.q+'|'+z.pu+'|'+z.t})()`) === '40 pacotes|pacote|400', await ev(`pvImgSrc(user.c,'d:'+exOf(user.c).id).L[0]`));
  await op('caixa com 36'); await w(300); t('voltar para caixa arredonda para cima', (await l1()).q === 72, await l1());
  await op('+ Outra embalagem'); await w(300); t('abre outra embalagem', await p.locator('.embdl').isVisible());
  await p.click('.embdl [data-scx]'); await w(200); t('cancelar mantém a caixa', await p.$eval(mu, s => s.selectedOptions[0].text) === 'caixa com 36' && !await p.locator('.embdl').count());
  await op('+ Outra embalagem'); await w(200); await p.click('[data-embtp="Fardo"]'); await p.fill('[data-embf="qt"]', '10'); await p.click('[data-embsv]'); await w(400);
  t('embalagem nova entra na lista', (await l1()).mu.f === 10 && (await l1()).q % 10 === 0 && /10/.test(await p.$eval(mu, s => s.selectedOptions[0].text)), await l1()); await shot('11-outra-embalagem'); await lat('outra embalagem');
  await op('pacote'); await p.fill(qx, '40'); await w(600);
  t('o cadastro do item não muda', await ev(`(()=>{const x=estS(user.c).it.find(x=>x.id==='${ids[5]}');return x.uc+x.cf+x.u})()`) === 'caixa36pacote');
  t('o link de quem recebe não fala em caixa', await ev(`(()=>{const o=recSnap(user.c,recSrc(user.c,'d:'+exOf(user.c).id),{}).L[0];return o.q===40&&o.mt===''})()`));
  await ev(`(()=>{const pd=exOf(user.c);delete pd.fz;save(user.c);pvRcvOpen('d:'+pd.id)})()`); await w(400);
  t('receber mostra 40 pacotes', await p.inputValue('[data-cpq="0"]') === '40' && !/caixas? de/.test(await p.innerText('.cpin')), await p.innerText('.cpin')); await shot('12-receber');
  await p.click('[data-pvok]'); await w(400); t('entram 40 pacotes no estoque', await ev(`estS(user.c).it.find(x=>x.id==='${ids[5]}').q`) === 61);
  // selecionar vários
  await ev(`(()=>{st(user.c).pedD=[];save(user.c);esV='itens';esOpen=null;estoque()})()`); await p.click('[data-esselm]'); await w(200);
  for (const i of [0, 1, 2, 3]) await p.click(`[data-essel="${ids[i]}"]`);
  if (SHOTS) await w(2500); await shot('6-selecionar-varios'); await p.click('[data-exsel]'); await w(500);
  t('Selecionar vários manda todos para a mesma compra', (await ped()).length === 1 && await p.locator('[data-exq]').count() === 4);
  await p.click('[data-exclr]'); await w(400); t('Apagar a lista', (await ped()).length === 0);
  await p.click('.undot button'); await w(400); t('Desfazer o apagar', (await ped()).length === 1);
  t('colaborador sem Compras da semana não vê', await ev(`(()=>{const g=user.ger;user.ger={nome:'X',perms:['estoque'],pk2:1};const r=exCan();if(g)user.ger=g;else delete user.ger;return r===false})()`));
  t('sem erro de JavaScript', !erros.length, erros);
  await b.close(); console.log(bad ? bad + ' falha(s)' : 'TUDO OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
