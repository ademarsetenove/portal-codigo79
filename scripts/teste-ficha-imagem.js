/* Teste da "Imagem para o dono, com custos" da ficha técnica (22/12, pedido do Ademar).
   Como rodar: na pasta do projeto, `python3 -m http.server 8079` e, em outro terminal, `node scripts/teste-ficha-imagem.js`.
   Usa o protótipo (dados só no navegador, não toca no banco). Prints opcionais: SHOTS=/pasta W=390 */
const { chromium } = require('playwright'), fs = require('fs');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html', SHOTS = process.env.SHOTS || '', W = +(process.env.W || 390);
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: W, height: W > 700 ? 900 : 844 }, isMobile: W <= 700, hasTouch: W <= 700, deviceScaleFactor: SHOTS ? 2 : 1 });
  const p = await ctx.newPage(), erros = []; p.setDefaultTimeout(8000); let bad = 0;
  const t = (n, ok, x) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FALHA ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))) };
  p.on('pageerror', e => erros.push(e.message));
  // guarda tudo o que é escrito nas imagens, para conferir os textos
  await p.addInitScript(() => { window.__tx = []; const f = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (s, ...a) { window.__tx.push(String(s)); return f.call(this, s, ...a) } });
  await p.route(/index\.html/, async r => { const res = await r.fetch(); const x = (await res.text()).replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: x.replace('</head>', '<style>.dcpo{display:none!important}</style></head>') }) });
  await p.goto(URL + '#entrar'); await p.waitForFunction(() => window.__ev); await p.fill('#cnpj', '59139633000128'); await p.fill('#senha', 'Ademar'); await p.click('#fLogin button[type=submit]'); await p.waitForTimeout(1200);
  const ev = s => p.evaluate(s => window.__ev(s), s), toca = s => W <= 700 ? p.tap(s) : p.click(s);
  await ev(`(()=>{const c=user.c,s=st(c),I=insS(c);[['Pão brioche','un',1,1.8],['Blend bovino 180 g','kg',1,39.9],['Bacon','kg',1,42,45],['Queijo cheddar fatiado','kg',1,46],['Molho especial da casa com nome bem comprido','kg',1,18]].forEach(([n,u,q,pr,rd])=>{I[n.toLowerCase()]=Object.assign(I[n.toLowerCase()]||{},{n,cu:u,cq:q,pr,rd:rd||100})});
    const g=(n,q)=>{const i=I[n.toLowerCase()];return [i.n,i.cu,q,+insCost(i).toFixed(4)]};
    s.pratos.unshift({n:'Burger teste da imagem',p:38.9,cn:'',mp:'Selar o blend 2 min de cada lado\\nQueijo por cima e abafar 30 s\\nMontar e servir',ing:[g('Pão brioche',1),g('Blend bovino 180 g',.18),g('Bacon',.03),g('Queijo cheddar fatiado',.04),g('Molho especial da casa com nome bem comprido',.03),['Picles da casa','kg',.01,0]],embOn:true,ei:[['Papel acoplado','un',1,.35]]});
    prodS(c).unshift({n:'Molho teste da imagem',rq:2,ru:'kg',mp:'Bater tudo',ing:[g('Queijo cheddar fatiado',.5),g('Bacon',.2)]});save(c);location.hash='fichas';fichas()})()`);
  await p.waitForTimeout(600); await p.evaluate(() => [...document.querySelectorAll('button')].filter(b => /^Agora não$/.test(b.textContent.trim()) && b.offsetParent).forEach(b => b.click()));
  const nBtn = s => p.locator(s).count();
  const gera = async (sel, nome) => { await p.evaluate(() => { window.__tx = [] }); await toca(sel); await p.waitForSelector('.imgfo'); const av = await p.locator('.imgfo-av').count(), tx = await p.evaluate(() => window.__tx.join(' | '));
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/formato-${nome}-${W}.png` });
    if (W <= 700) { await toca('[data-imok]'); await p.waitForSelector('.imgsh img'); const [u, fn] = await p.evaluate(() => [document.querySelector('.imgsh img').src, document.querySelector('.imgsh a[download]').download]); if (SHOTS) fs.writeFileSync(`${SHOTS}/${nome}.png`, Buffer.from(u.split(',')[1], 'base64')); await toca('[data-imshx]'); return { av, tx, fn } }
    const [d] = await Promise.all([p.waitForEvent('download'), toca('[data-imok]')]); if (SHOTS) await d.saveAs(`${SHOTS}/${nome}.png`); return { av, tx, fn: d.suggestedFilename() } };
  await ev(`abrirFicha(0)`); await p.waitForTimeout(500);
  if (SHOTS) { await p.locator('.fxvimg').scrollIntoViewIfNeeded(); await p.screenshot({ path: `${SHOTS}/botoes-${W}.png` }) }
  const D = await gera('.fxvimg [data-fximgd]', 'dono');
  t('dono: nome do arquivo e aviso', /^custos-/.test(D.fn) && D.av === 1, D.fn);
  t('dono: diz que é só do dono', /SÓ PARA O DONO/.test(D.tx));
  t('dono: quanto paga por kg e o preço limpo do bacon', /R\$ 42,00 \/ kg/.test(D.tx) && /limpo sai R\$ 93,33/.test(D.tx), D.tx);
  const N = await ev(`(()=>{const c=user.c,p=st(c).pratos[0],ct=custo(p),m=mcCalc(c,p.p,ct,'',0,0);return {ct:brl2(ct),cm:pct(ct/p.p*100),imp:brl2(m.imp),maq:brl2(m.maq),sob:brl2(m.sob)}})()`);
  t('dono: custo, CMV, imposto, maquininha e sobra iguais aos da tela', Object.values(N).every(v => D.tx.includes(v)), [N, D.tx]);
  t('dono: avisa insumo sem preço', /Falta o preço de 1 item/.test(D.tx) && /sem preço/.test(D.tx));
  t('dono: embalagem entra', /Papel acoplado/.test(D.tx));
  const E = await gera('.fxvimg [data-fximg]', 'equipe');
  t('equipe: continua sem nenhum preço, custo ou CMV', !/R\$|CMV|custo|%/i.test(E.tx) && /^ficha-/.test(E.fn) && E.av === 0, E);
  await ev(`(()=>{const q=st(user.c).pratos[0];q.cn='mkt';q.cpOn=true;q.cpv=5;q.egOn=true;q.egv=4;save(user.c);fichas()})()`); await p.waitForTimeout(300);
  const M = await gera('.fxvimg [data-fximgd]', 'dono-marketplace');
  const Q = await ev(`(()=>{const c=user.c,p=st(c).pratos[0],m=mktConta(mktCfg(c,mcLj(c,p)),{p:p.p,cl:5,ci:0,ct:custo(p),ent:4});return [brl2(m.tx),brl2(m.imp),brl2(Math.abs(m.sob))]})()`);
  t('marketplace: taxa, imposto, cupom, entrega e sobra', Q.every(v => M.tx.includes(v)) && /Cupom da loja/.test(M.tx) && /Entrega/.test(M.tx), [Q, M.tx]);
  await ev(`fecharFicha();abrirProd(0)`); await p.waitForTimeout(400);
  const R = await gera('.fxvimg [data-fximgd]', 'dono-producao');
  t('produção: custo da receita e do kg', /CUSTO DA RECEITA/.test(R.tx) && /1 kg SAI POR/.test(R.tx) && !/QUANTO SOBRA/.test(R.tx), R.tx);
  await ev(`(()=>{user.ger={nome:'Teste',perms:['fichas'],pv:9};ficha()})()`);
  t('colaborador não tem o botão com custos', await nBtn('[data-fximgd]') === 0 && await nBtn('[data-fximg]') > 0);
  await ev(`delete user.ger;ficha()`);
  t('sem rolagem lateral', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  t('sem erro de JavaScript', !erros.length, erros);
  await b.close(); console.log(bad ? bad + ' falha(s)' : 'TUDO OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
