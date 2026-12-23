/* Teste de digitar o nome do item do estoque na entrada pela nota e na manual (22/12, pedido do Ademar).
   Como rodar: na pasta do projeto, `python3 -m http.server 8079` e, em outro terminal, `node scripts/teste-nota-busca.js`.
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
  await ev(`(()=>{const c=user.c,E=estS(c);[['zz1','Coca-Cola lata 350ml','Bebidas','un',12],['zz2','Açúcar cristal','Estoque seco','kg'],['zz3','Molho da casa zz',EPROD,'kg']].forEach(([id,n,cat,u,cf])=>E.it.push(Object.assign({id,n,cat,u,q:0,min:0,pr:1,f:''},cf?{uc:'pacote',cf}:{})));save(c);
    esNF={forn:'Atacado Teste',cnpj:'',num:'77',dt:'2026-12-22',it:[{cp:'a',n:'REFRIG COCA COLA LT 350',q:2,u:'pct',vu:30,vt:60,id:'',f:1},{cp:'b',n:'PRODUTO QUALQUER',q:1,u:'un',vu:5,vt:5,id:'',f:1},{cp:'c',n:'SACOLA NOVA XYZ',q:1,u:'un',vu:5,vt:5,id:'',f:1}]};esV='itens';esOpen=null;location.hash='estoque';estoque()})()`);
  await p.waitForTimeout(500); await p.evaluate(() => { [...document.querySelectorAll('button')].filter(b => /^Agora não$/.test(b.textContent.trim()) && b.offsetParent).forEach(b => b.click()); document.querySelector('.esnf').scrollIntoView() });
  const nf = i => ev(`(()=>{const r=esNF.it[${i}];return [r.id,r.f]})()`), nomes = () => p.locator('#scL [data-scit] b').allInnerTexts();
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/1-nota-${W}.png` });
  await toca('[data-nfi="0"]');
  t('abre com o cursor no campo de digitar', await p.evaluate(() => document.activeElement.id === 'scQ'));
  t('mostra primeiro os parecidos com o da nota', (await nomes()).slice(0, 4).some(n => /^Coca-Cola lata/.test(n)) && /Parecidos/.test(await p.locator('#scL').innerText()), (await nomes()).slice(0, 5));
  const tot = await ev(`estS(user.c).it.filter(x=>x.cat!==EPROD).length`);
  t('a lista tem todos os itens, sem produção própria', (await nomes()).length === tot && !(await nomes()).includes('Molho da casa zz'), [(await nomes()).length, tot]);
  await p.keyboard.type('lata coca');
  t('acha por pedaços do nome, em qualquer ordem', (await nomes()).includes('Coca-Cola lata 350ml') && (await nomes()).every(n => /coca/i.test(n) && /lata/i.test(n)), await nomes());
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/2-digitando-${W}.png` });
  const y0 = await p.evaluate(() => scrollY); await toca('[data-scit=zz1]'); await p.waitForTimeout(250);
  t('liga ao item e já converte o pacote', JSON.stringify(await nf(0)) === '["zz1",12]' && /Coca-Cola lata/.test(await p.locator('[data-nfi="0"]').innerText()), await nf(0));
  t('fica no mesmo lugar da tela', Math.abs(await p.evaluate(() => scrollY) - y0) < 5);
  await toca('[data-nfi="1"]'); await p.fill('#scQ', 'acucar cris'); t('acha sem acento', (await nomes()).includes('Açúcar cristal'), await nomes());
  await p.fill('#scQ', 'qqqq'); t('sem resultado, avisa e deixa cadastrar', /Nenhum item com esse nome/.test(await p.locator('#scL').innerText()) && await p.locator('[data-scex="+"]').isVisible());
  await toca('[data-scex=x]'); await p.waitForTimeout(200); t('não entra no estoque', (await nf(1))[0] === 'x');
  await toca('[data-nfi="2"]'); await toca('.scano [data-scx]'); t('fechar não muda nada', (await nf(2))[0] === '' && !await p.locator('.scano').count());
  await toca('[data-nfi="2"]'); await toca('[data-scex="+"]'); await p.waitForTimeout(200); t('cadastrar como item novo', (await nf(2))[0] === '+');
  await ev(`esNF.fsel='+';estoque()`); await toca('[data-nfok]'); await p.waitForTimeout(300);
  const r = await ev(`(()=>{const E=estS(user.c);return [E.it.find(x=>x.id==='zz1').q,E.it.some(x=>/sacola nova/i.test(x.n)),esNF]})()`);
  t('dar entrada: 24 latas no estoque e o item novo criado', r[0] === 24 && r[1] && !r[2], r);
  await ev(`itPick('Qual item entrou?',x=>esMvGo(x,'in'))`); await p.keyboard.type('coca lata'); await toca('[data-scit=zz1]'); await p.waitForTimeout(250);
  t('entrada manual: digita o nome e abre o item', await ev(`esOpen==='zz1'&&esMvOpen`));
  t('sem rolagem lateral', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  t('sem erro de JavaScript', !erros.length, erros);
  await b.close(); console.log(bad ? bad + ' falha(s)' : 'TUDO OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
