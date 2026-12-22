/* Teste do "Cotar em" (22/12, pedido do Ademar): o dono define na etiqueta do estoque como o fornecedor informa o preço; o fornecedor só digita o valor;
   "Vendo diferente" chega destacado; respostas antigas continuam valendo.
   Rodar: python3 -m http.server 8079 (na pasta do projeto) e NODE_PATH=$(npm root -g) W=390 node scripts/teste-cotar-em.js. Prints: SHOTS=/pasta. Não toca no banco. */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html', SHOTS = process.env.SHOTS || '', W = +(process.env.W || 390);
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: W, height: W > 700 ? 900 : 844 }, isMobile: W <= 700, hasTouch: W <= 700, deviceScaleFactor: SHOTS ? 2 : 1 });
  const p = await ctx.newPage(), erros = []; p.setDefaultTimeout(4000); let bad = 0;
  const t = (n, ok, x) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FALHA ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))) };
  p.on('pageerror', e => erros.push(e.message));
  await p.route(/index\.html/, async r => { const res = await r.fetch(); const x = (await res.text()).replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: x.replace('</head>', '<style>.dcpo{display:none!important}</style></head>') }) });
  await p.goto(URL + '#entrar'); await p.waitForFunction(() => window.__ev); await p.fill('#cnpj', '59139633000128'); await p.fill('#senha', 'Ademar'); await p.click('#fLogin button[type=submit]'); await p.waitForTimeout(1200);
  const ev = s => p.evaluate(s => window.__ev(s), s), toca = s => W <= 700 ? p.tap(s) : p.click(s), shot = async (n, sel) => { if (!SHOTS) return; if (sel) await p.locator(sel).first().scrollIntoViewIfNeeded(); await p.waitForTimeout(500); await p.screenshot({ path: `${SHOTS}/${n}-${W > 700 ? 'computador' : 'celular'}.png` }) };
  /* itens: 0 un comprado em fardo 12 · 1 un sem compra · 2 kg · 3 g comprado em kg · 4 pacote de 50 comprado em unidade */
  const ids = await ev(`(()=>{const c=user.c,E=estS(c),L=E.it.filter(y=>y.cat==='Bebidas').slice(0,5);const S=[['un','fardo',12],['un'],['kg'],['g','kg',1000],['pacote','un',1/50]];L.forEach((x,i)=>{x.u=S[i][0];x.pr=x.pm=i===3?.05:4;delete x.uc;delete x.cf;delete x.cot;if(S[i][1]){x.uc=S[i][1];x.cf=S[i][2]}});save(c);esV='itens';esCat='Bebidas';esOpen=null;location.hash='estoque';estoque();return L.map(x=>x.id)})()`);
  await p.waitForTimeout(500); await p.evaluate(() => [...document.querySelectorAll('button')].filter(b => /^Agora não$/.test(b.textContent.trim()) && b.offsetParent).forEach(b => b.click()));
  const chip = i => `.esr2 [data-escot="${ids[i]}"]`, txt = i => p.locator(chip(i)).innerText(), cot = i => ev(`estS(user.c).it.find(y=>y.id==='${ids[i]}').cot||null`), cf = '.escotp [data-k=cf]', sel = '.escotp select', ok = '.escotp [data-ok]';
  for (const [i, e] of [[0, 'fardo com 12 unidades'], [1, 'unidade'], [2, 'kg'], [3, 'kg'], [4, 'pacote com 50 unidades']]) t(`já vem igual à compra: ${e}`, (await txt(i)).trim() === 'Cotar em: ' + e, await txt(i));
  await shot('1-lista', chip(0));
  await toca(chip(1)); t('não entra no item', await ev('esOpen') === null); await p.selectOption(sel, 'caixa');
  t('pede quantas vêm, com o cursor no número', await p.evaluate(s => document.activeElement === document.querySelector(s), cf));
  await toca(ok); t('sem número não salva', await cot(1) === null && await p.locator(cf).isVisible());
  await p.fill(cf, '24'); t('mostra a pergunta do fornecedor', /Qual o preço de 1 caixa com 24 unidades\?/.test(await p.locator('.escotp .pv').innerText()));
  t('a janela cabe na tela', await p.evaluate(() => { const r = document.querySelector('.escotp').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth }));
  await shot('2-escolher'); await toca(ok); await p.waitForTimeout(300);
  t('salva caixa com 24', JSON.stringify(await cot(1)) === '{"u":"caixa","f":24}' && /caixa com 24/.test(await txt(1)), await cot(1));
  t('a compra não muda', await ev(`eCompra(estS(user.c).it.find(y=>y.id==='${ids[1]}')).uc`) === 'un');
  await toca(chip(0)); await p.selectOption(sel, 'un'); await toca(ok); await p.waitForTimeout(300); t('fardo na compra, unidade na cotação', /: unidade$/.test((await txt(0)).trim()), await txt(0));
  await toca(chip(0)); await p.selectOption(sel, ''); await toca(ok); await p.waitForTimeout(300); t('volta para igual à compra', await cot(0) === null && /fardo com 12/.test(await txt(0)));
  t('trocar kg por g converte a medida', await ev(`(()=>{const x={u:'kg',cot:{u:'saco',f:5}};eChU(x,'g');return x.cot.f})()`) === 5000);
  t('trocar para outra família volta à compra', await ev(`(()=>{const x={u:'un',cot:{u:'caixa',f:24}};eChU(x,'kg');return !x.cot})()`));
  t('sem rolagem lateral na lista', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await ev(`(()=>{esV='item';esOpen='${ids[1]}';estoque()})()`); await p.waitForTimeout(400); if (!await p.locator('.escotb').isVisible()) await toca('[data-esmored] summary, summary[data-esmored], [data-esmored]'); await p.waitForTimeout(300); t('tela do item mostra a medida', /caixa com 24/.test(await p.locator('.escotb').innerText())); await shot('3-item', '.escotb');
  await toca('.escotb'); t('e abre a mesma janela', await p.locator(sel).inputValue() === 'caixa'); await toca('.escotp [data-x]');

  /* fornecedor: prévia no próprio portal, com a cotação aberta */
  await ev(`(()=>{const c=user.c,E=estS(c);const D=iso(addD(2));cotS(c).unshift({id:'qce',t:'Cotação teste',at:Date.now(),lim:Date.now()+864e5,vis:0,sq:true,ent:{d:D,ds:[],p:'Manhã',h1:'08:00',h2:'12:00'},it:${JSON.stringify(ids)}.map(id=>{const x=E.it.find(y=>y.id===id);return {k:'e:'+id,n:x.n,b:x.u,q:1,ref:x.pr,cat:x.cat}}),resp:[{id:'rx',f:{n:'Distribuidora Teste',v:'Ana',tel:'83999998888',cnpj:'13639085000102'},at:Date.now(),it:{},min:0,pz:['Pix'],obs:''},
    {id:'ry',f:{n:'Antigo Atacado',v:'Beto',tel:'83999997777',cnpj:'27938392000190'},at:Date.now(),min:0,pz:['Pix'],obs:'',it:{['e:'+'${ids[0]}']:{ok:1,u:'un',qv:1,pr:3.9,ent:D},['e:'+'${ids[1]}']:{ok:1,u:'caixa',qv:6,pr:21,ent:D}}}]});save(c);sessionStorage.setItem('c79-fv-59139633000128-qce','rx');fornView('59139633000128-qce')})()`);
  await p.waitForTimeout(600);
  const card = i => `[data-fvi="e:${ids[i]}"]`, z = i => ev(`cotS(user.c).find(q=>q.id==='qce').resp[0].it['e:${ids[i]}']`), ctxt = i => p.locator(card(i)).innerText();
  const PR = ['48,00', '96,00', '4,00', '50,00', '4,00'], PG = ['fardo com 12 unidades', 'caixa com 24 unidades', 'kg', 'kg', 'pacote com 50 unidades'];
  for (let i = 0; i < 5; i++) { await toca(card(i) + ' [data-fvok="1"]'); await p.waitForTimeout(120); t('pergunta pronta: ' + PG[i], (await ctxt(i)).includes(`Qual o preço de 1 ${PG[i]}?`) && !await p.locator(card(i) + ' [data-f="u"]').count(), await ctxt(i)); await p.fill(card(i) + ' [data-f="pr"]', PR[i]); await p.selectOption(card(i) + ' [data-f="ent"]', { index: 1 }) }
  await shot('4-fornecedor', card(0));
  await toca(card(1) + ' [data-fvow]'); await p.waitForTimeout(200); t('"Vendo diferente" abre a escolha', await p.locator(card(1) + ' [data-f="u"]').count() === 1);
  await toca(card(1) + ' [data-fvowx]'); await p.waitForTimeout(200); t('e dá para voltar', /Qual o preço de 1 caixa com 24/.test(await ctxt(1)) && !(await z(1)).ow);
  await toca(card(1) + ' [data-fvow]'); await p.waitForTimeout(200); await p.selectOption(card(1) + ' [data-f="u"]', 'fardo'); await p.waitForTimeout(200); await p.fill(card(1) + ' [data-f="qv"]', '6'); await p.fill(card(1) + ' [data-f="pr"]', '20,00'); await shot('5-vendo-diferente', card(1));
  /* preço estranho no item 0: preço de 1 unidade no lugar do fardo */
  await p.fill(card(0) + ' [data-f="pr"]', '4,00'); await toca('[data-fvsend]'); await p.waitForTimeout(900);
  const av = await p.locator(card(0) + ' .fvck[data-fvck]').innerText(); t('avisa o preço estranho e não envia', /Confira este preço/.test(av) && /fardo com 12/.test(av) && !await ev(`cotS(user.c).find(q=>q.id==='qce').resp[0].sent`), av);
  t('o aviso não diz valor nem se está alto ou baixo', !/R\$|\d,\d|alto|baixo|caro|barato|acima|abaixo/i.test(av), av); await shot('6-preco-estranho', card(0) + ' .fvck[data-fvck]');
  await p.fill(card(0) + ' [data-f="pr"]', '48,00'); await toca('[data-fvsend]'); await p.waitForTimeout(900);
  const Z = [await z(0), await z(1), await z(2), await z(3), await z(4)]; t('envia depois de corrigir', !!await ev(`cotS(user.c).find(q=>q.id==='qce').resp[0].sent`));
  t('respostas na medida certa', JSON.stringify(Z.map(z => [z.u, z.qv, z.pr])) === '[["fardo",12,48],["fardo",6,20],["kg",1,4],["kg",1000,50],["pacote",1,4]]', Z.map(z => [z.u, z.qv, z.pr]));

  /* dono: compara tudo na mesma medida, com o "Vende diferente" destacado */
  await ev(`(()=>{fornClose();coSel='qce';coTab='cmp';coCmF='all';location.hash='cotacao';cotacao()})()`); await p.waitForTimeout(700);
  const C = await ev(`(()=>{const Q=cotS(user.c).find(q=>q.id==='qce');return cotCalc(Q).items.slice(0,5).map(o=>o.L.map(z=>[z.r.id,+z.p.toFixed(3)]))})()`);
  t('preços por unidade (e resposta antiga vale)', JSON.stringify(C) === '[[["ry",3.9],["rx",4]],[["rx",3.333],["ry",3.5]],[["rx",4]],[["rx",0.05]],[["rx",4]]]', C);
  const T = () => p.locator('#coB').innerText(); t('destaca só quem vende diferente', ((await T()).match(/Vende diferente/g) || []).length === 1 && /Vende diferente: fardo com 6 unidades\. Você pediu em caixa com 24 unidades\./.test(await T()));
  await p.evaluate(() => document.querySelectorAll('.toast,.fogos').forEach(e => e.remove())); await p.mouse.click(5, 300); await p.waitForTimeout(500);
  await shot('7-dono-confere', '.cmac .cosus');
  await p.evaluate(() => document.querySelectorAll('.toast').forEach(e => e.remove())); await toca('.cmac:has(.cosus) [data-cosok]'); await p.waitForTimeout(300); t('"Está certo" tira o destaque', !/Vende diferente/.test(await T()));
  await ev(`(()=>{const Q=cotS(user.c).find(q=>q.id==='qce');Q.cfx={};Q.edx={['13639085000102|e:${ids[1]}']:{u:'caixa',qv:24,pr:80}};cotacao()})()`); await p.waitForTimeout(200); t('corrigir a resposta também tira', !/Vende diferente/.test(await T()));

  /* reenvio: preço antigo em outra medida */
  const RX = await ev(`(()=>{const f=(b,PK,z)=>{const x={k:'z',n:'Item',b,pk:PK};fvPkFix(x,z,fvPk(null,x));return [z.pre,z.pr,z.u]};return [f('un',{uc:'fardo',cf:12,ex:1},{ok:1,pre:1,u:'un',qv:1,pr:4}),f('un',{uc:'un',cf:1},{ok:1,pre:1,u:'caixa',qv:12,pr:40}),f('un',{uc:'un',cf:1,ex:1},{ok:1,pre:1,u:'caixa',qv:12,pr:40}),f('un',{uc:'fardo',cf:12,ex:1},{ok:1,pre:1,ow:1,u:'un',qv:1,pr:4})]})()`);
  t('reenvio: só pede de novo quando a medida foi escolhida', JSON.stringify(RX) === '[[0,0,"fardo"],[1,40,"caixa"],[0,0,"un"],[1,4,"un"]]', RX);
  t('peso próprio e preço por kg antigos ficam no formulário completo', await ev(`(()=>{const x={n:'Bacon 1kg',b:'un'},P={uc:'un',cf:1};return !fvLk(P,{pr:9,u:'un',qv:1,pe:.65},x)&&!fvLk(P,{pr:9,u:'un',qv:1,pb:'kg'},x)&&fvLk(P,{pr:9,u:'un',qv:1,pe:1},x)})()`));
  t('sem rolagem lateral', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); t('sem erro de JavaScript', !erros.length, erros);
  await b.close(); console.log(bad ? bad + ' falha(s)' : 'TUDO OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
