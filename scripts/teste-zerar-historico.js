/* Teste do botão "Zerar histórico" de contagens (02/01, pedido do Ademar).
   Como rodar: `python3 -m http.server 8079` e, em outro terminal, `node scripts/teste-zerar-historico.js`. Protótipo, não toca no banco. SHOTS=/pasta W=390 opcionais. */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html', SHOTS = process.env.SHOTS || '', W = +(process.env.W || 1280), T = W <= 760;
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: W, height: T ? 844 : 900 }, isMobile: T, hasTouch: T, deviceScaleFactor: SHOTS ? 2 : 1, timezoneId: 'America/Fortaleza' });
  const p = await ctx.newPage(), erros = []; p.on('pageerror', e => erros.push(e.message));
  await p.route(/index\.html/, async r => { const res = await r.fetch(); let t = await res.text(); t = t.replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: t }); });
  await p.goto(URL + '#entrar'); await p.waitForFunction(() => window.__ev);
  await p.fill('#cnpj', '59139633000128'); await p.fill('#senha', 'Ademar'); await p.click('#fLogin button[type=submit]'); await p.waitForTimeout(1200);
  const ev = s => p.evaluate(s => window.__ev(s), s), n = s => p.locator(s).count();
  const click = async s => { await p.evaluate(s => { const e = document.querySelector(s); if (!e) throw new Error('não achei ' + s); e.click() }, s); await p.waitForTimeout(500) };
  const shot = async nome => { if (!SHOTS) return; await p.evaluate(() => { [...document.querySelectorAll('button')].filter(b => /^Agora não$/.test(b.textContent.trim()) && b.offsetParent).forEach(b => b.click()); scrollTo(0, document.querySelector('.cmpp').getBoundingClientRect().top + scrollY - 130) }); await p.waitForTimeout(3500); await p.screenshot({ path: `${SHOTS}/${nome}-${T ? 'celular' : 'computador'}.png` }) };
  let falhas = 0; const ok = (t, c, x) => { if (!c) falhas++; console.log((c ? 'OK   ' : 'FALHA') + ' ' + t + (c || x === undefined ? '' : ' → ' + JSON.stringify(x))) };
  await ev(`(()=>{const c=user.c,E=estS(c),I=E.it.slice(0,4).map(x=>x.id),H=36e5;E.mov=[];E.cont=[];delete E.chz;E.grp=[{id:'gA',n:'Câmara fria',fr:'dia',it:I}];
    [[72,'gA',10],[48,'gA',7],[30,'inv',6],[3,'gA',4]].forEach(([h,g,q])=>esCntApply(c,E,Object.fromEntries((g==='inv'?E.it.map(x=>x.id):I).map(i=>[i,q])),g,{at:Date.now()-h*H,quem:'Clara'}));save(c);location.hash='estoque'})()`);
  await p.waitForTimeout(500); await click('#nav [data-esnav="cnt"]');
  /* o que não pode mudar: contagens guardadas, quantidades, movimentos, grupos, inventário e o CMV */
  const foto = () => ev(`(()=>{const c=user.c,E=estS(c);return JSON.stringify([E.cont,E.it.map(x=>x.q),E.mov,E.grp,E.inv,iniCmv(c),invDue(E),gSit(E.grp[0],E)])})()`);
  const antes = await foto();
  ok('lista com 4 contagens e o botão', await n('.cmpp .eschb') === 4 && await n('[data-chz]') === 1); await shot('1-botao');
  await click('[data-chz]'); ok('pergunta antes', await n('#chzP') === 1 && await n('.cmpp .eschb') === 4); await shot('2-confirmar');
  await click('[data-chzx]'); ok('cancelar não muda nada', await n('#chzP') === 0 && await n('.cmpp .eschb') === 4);
  await click('[data-chz]'); await click('[data-chzok]');
  ok('histórico vazio, com Desfazer', await n('.cmpp .eschb') === 0 && await n('[data-chzun]') === 1 && await n('[data-chz]') === 0);
  ok('estoque, CMV, grupos e agenda iguais', await foto() === antes); await shot('3-zerado');
  ok('comparação também zera', (await ev(`cmpGs(estS(user.c)).length+cmpData(estS(user.c),'gA',0).K.length`)) === 0);
  await click('[data-chzun]'); ok('desfazer traz tudo', await n('.cmpp .eschb') === 4 && await ev('!estS(user.c).chz'));
  await click('[data-chz]'); await click('[data-chzok]');
  await p.waitForTimeout(20); await ev(`(()=>{const c=user.c,E=estS(c);esCntApply(c,E,{[E.it[0].id]:3},'gA',{quem:'Clara'});save(c);estoque()})()`);
  ok('contagem nova aparece sozinha', await n('.cmpp .eschb') === 1, await n('.cmpp .eschb'));
  ok('guardou no aparelho', await ev(`Object.keys(localStorage).some(k=>/"chz"/.test(localStorage.getItem(k)))`));
  await ev(`user.ger={nome:'Clara'},estCntHub(user.c,estS(user.c))`); ok('gerente não vê zerar nem desfazer', await n('.cmpp') === 1 && await n('[data-chz],[data-chzun]') === 0);
  ok('nada sai da tela', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); ok('sem erro na página', !erros.length, erros);
  console.log(falhas ? falhas + ' FALHARAM' : 'TUDO OK'); await b.close(); process.exit(falhas ? 1 : 0);
})();
