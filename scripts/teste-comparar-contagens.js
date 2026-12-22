/* Teste do filtro por grupo e da comparação das contagens da semana (22/12, pedido do Ademar).
   Como rodar: na pasta do projeto, `python3 -m http.server 8079` e, em outro terminal, `node scripts/teste-comparar-contagens.js`.
   Usa o protótipo (dados só no navegador, não toca no banco). Prints opcionais: SHOTS=/pasta W=390 node scripts/teste-comparar-contagens.js */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html';
const SHOTS = process.env.SHOTS || '', W = +(process.env.W || 1280), T = W <= 760;
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: W, height: T ? 844 : 900 }, isMobile: T, hasTouch: T, deviceScaleFactor: SHOTS ? 2 : 1, acceptDownloads: true, timezoneId: 'America/Fortaleza' });
  const p = await ctx.newPage(); const erros = []; p.on('pageerror', e => erros.push(e.message));
  await p.clock.setFixedTime(new Date('2026-12-22T14:00:00-03:00'));
  await p.route(/index\.html/, async r => { const res = await r.fetch(); let t = await res.text(); t = t.replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: t }); });
  await p.goto(URL + '#entrar'); await p.waitForFunction(() => window.__ev);
  await p.fill('#cnpj', '59139633000128'); await p.fill('#senha', 'Ademar'); await p.click('#fLogin button[type=submit]'); await p.waitForTimeout(1200);
  const ev = s => p.evaluate(s => window.__ev(s), s);
  const click = async sel => { await p.evaluate(s => { const e = document.querySelector(s); if (!e) throw new Error('não achei ' + s); e.click() }, sel); await p.waitForTimeout(500); };
  const shot = async n => { if (!SHOTS) return; await p.evaluate(() => { [...document.querySelectorAll('button')].filter(b => /^Agora não$/.test(b.textContent.trim()) && b.offsetParent).forEach(b => b.click()); scrollTo(0, document.querySelector('.cmpp').getBoundingClientRect().top + scrollY - 130) }); await p.waitForTimeout(500); await p.screenshot({ path: `${SHOTS}/${n}-${T ? 'celular' : 'computador'}.png` }); };
  let falhas = 0; const ok = (n, c, x) => { if (!c) falhas++; console.log((c ? 'OK   ' : 'FALHA') + ' ' + n + (c || x === undefined ? '' : ' → ' + JSON.stringify(x))) };
  /* o exemplo dele: 10 no dia 1, entraram 40, 30 no dia 2 = saída real de 20. O item B sobra sem entrada; o C não foi contado na 2ª. */
  await ev(`(()=>{const c=user.c,E=estS(c),I=E.it.slice(0,6).map(x=>x.id),d=s=>new Date(s+'-03:00').getTime();E.mov=[];E.cont=[];E.grp=[{id:'gA',n:'Estoque Frio - Curva A [Todos os dias]',fr:'dia',it:I},{id:'gB',n:'Estoque Bebidas - Curva B [1x semana]',fr:'sem',dias:[5],it:E.it.slice(6,9).map(x=>x.id)},{id:'gC',n:'Nunca contado',fr:'livre',it:[I[0]]}];
    const cn=(s,g,q)=>esCntApply(c,E,Object.fromEntries(q),g,{at:d(s),quem:'Clara'}),en=(s,id,q,t)=>E.mov.push({id,t:t||'in',q,at:d(s),p:1});
    cn('2026-12-17T23:44:00','gA',[[I[0],10],[I[1],5],[I[2],8],[I[3],4],[I[4],2.5],[I[5],0]]);
    en('2026-12-18T10:00:00',I[0],15);en('2026-12-18T15:00:00',I[0],25,'prod');E.mov.push({id:I[0],t:'loss',q:2,at:d('2026-12-18T16:00:00'),p:1});
    cn('2026-12-18T22:57:00','gB',E.it.slice(6,9).map((x,i)=>[x.id,20+i]));
    cn('2026-12-18T23:14:00','gA',[[I[0],30],[I[1],9],[I[3],4],[I[4],1.25],[I[5],0]]);
    en('2026-12-19T10:00:00',I[2],10);
    cn('2026-12-19T23:22:00','gA',[[I[0],22],[I[1],3],[I[2],6],[I[3],1],[I[4],.5],[I[5],0]]);
    cn('2026-12-21T00:15:00','inv',E.it.map((x,i)=>[x.id,i<6?1:i<9?12:3]));
    save(c);location.hash='estoque'})()`);
  await p.waitForTimeout(500); await click('#nav [data-esnav="cnt"]');
  const hist = () => p.evaluate(() => [...document.querySelectorAll('.cmpp .eschb .nm b')].map(b => b.textContent));
  const chips = () => p.evaluate(() => [...document.querySelectorAll('.cmpg button')].map(b => b.textContent));
  ok('lista começa com todas as contagens', (await hist()).length === 5, await hist());
  ok('só aparecem grupos com contagem, mais Inventário', (await chips()).join('|') === 'Todos|Estoque Bebidas - Curva B [1x semana]|Estoque Frio - Curva A [Todos os dias]|Inventário', await chips());
  await click('[data-cmpg="gA"]'); let h = await hist();
  ok('filtro por grupo mostra só as dele', h.length === 3 && h.every(x => /Frio/.test(x)), h); await shot('1-lista-por-grupo');
  await click('[data-cmpg=""]'); await click('[data-cmpm="c"]');
  ok('comparar escolhe sozinho o grupo mais contado', await ev('esHG') === 'gA');
  const D = await ev(`(()=>{const D=cmpData(estS(user.c),'gA',0),I=estS(user.c).it;return {w:iso(new Date(D.w)),n:D.K.length,R:Object.fromEntries(D.R.map(r=>[I.indexOf(r.x),r]))}})()`);
  const r = D.R;
  ok('semana de 14/12 com 3 contagens + inventário de 0h15', D.w === '2026-12-14' && D.n === 4, D.w + ' ' + D.n);
  ok('exemplo dele: 10, entraram 40, 30 = saída real 20 (perda não conta duas vezes)', r[0].P[1].ent === 40 && r[0].P[1].sai === 20, r[0].P);
  ok('sem entrada: 30 para 22 = 8', r[0].P[2].ent === 0 && r[0].P[2].sai === 8, r[0].P);
  ok('total do item = primeira + entradas − última', r[0].sai === 49 && r[0].ent === 40, r[0].sai);
  ok('tem mais do que deveria = conferir', r[1].P[1].ck && r[1].ck, r[1].P);
  ok('não contado numa contagem: calcula contra a anterior', r[2].P[1] === null && r[2].P[2].ent === 10 && r[2].P[2].sai === 12, r[2].P);
  ok('quantidade quebrada', r[4].P[1].sai === 1.25, r[4].P);
  ok('só itens do grupo', Object.keys(r).length === 6);
  const tela = await p.evaluate(m => document.querySelector(m).innerText, T ? '.cmpm' : '.cmpt');
  if (T) await p.evaluate(() => [...document.querySelectorAll('.cmpm details')].find(d => /40 de entrada/.test(d.innerText)).querySelector('summary').click());
  const tela2 = await p.evaluate(() => document.querySelector('.cmpp').innerText);
  ok('a tela mostra entrada e saída', /entraram 40/.test(tela2) && /saída real 20/.test(tela2), tela.slice(0, 300));
  if (T) ok('saída real do item aparece no cartão', await p.evaluate(() => { const e = document.querySelector('.cmpm .sreal'); return !!e && e.offsetWidth > 40 }));
  ok('nada sai da tela', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await shot('2-comparar');
  await click('[data-cmpg="gB"]');
  ok('grupo de 1x por semana compara com o inventário', (await ev(`cmpData(estS(user.c),'gB',0)`)).R.every(x => x.P.length === 2 && x.sai >= 8));
  await click('[data-cmpg="gA"]'); await click('[data-cmpw]:last-child');
  ok('semana sem contagem avisa', /Nenhuma contagem deste grupo/.test(await p.evaluate(() => document.querySelector('.cmpp').innerText)));
  await click('[data-cmpw]');
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 5000 }).catch(() => null), click('[data-cmpx]')]);
  const csv = dl ? require('fs').readFileSync(await dl.path(), 'utf8') : '';
  ok('exporta', /Saída real no total/.test(csv) && csv.trim().split('\n').length === 7, csv.slice(0, 200));
  /* imagem para mandar ao gerente (22/12): no computador baixa; no celular compartilha dentro do toque */
  await p.evaluate(() => { window.__sh = null; navigator.canShare = () => true; navigator.share = async d => { window.__sh = { n: d.files[0].name, b: await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(d.files[0]) }) } } });
  const imagem = async nome => {
    await click('[data-cmpimg]'); await p.waitForSelector('[data-imok]'); let buf = null, n = '';
    if (T) { await p.tap('[data-imok]'); await p.waitForFunction(() => window.__sh && window.__sh.b); const s = await p.evaluate(() => { const s = window.__sh; window.__sh = null; return s }); buf = Buffer.from(s.b, 'base64'); n = s.n }
    else { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), p.click('[data-imok]')]); buf = require('fs').readFileSync(await d.path()); n = d.suggestedFilename() }
    if (SHOTS && nome && !T) require('fs').writeFileSync(`${SHOTS}/${nome}.png`, buf);
    return { n, w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) } };
  let im = await imagem('3-imagem-para-o-gerente');
  ok('exporta a imagem do grupo', /^comparar-estoque-frio.*2026-12-14\.png$/.test(im.n) && im.w === 1080 && im.h > 1000, im);
  await click('[data-cmpg="inv"]'); im = await imagem('');
  ok('inventário inteiro cabe no limite do iPhone', im.w * im.h < 16.7e6 && im.h <= 14001, im);
  await click('[data-cmpg="gA"]');
  /* só uma contagem na semana: puxa a anterior como ponto de partida */
  const u = await ev(`(()=>{const c=user.c,E=estS(c);esCntApply(c,E,{[E.it[0].id]:0},'gA',{at:new Date('2026-12-22T12:00:00-03:00').getTime()});const D=cmpData(E,'gA',0);return {b:D.K.map(k=>!!k.base),s:D.R.find(r=>r.x===E.it[0]).sai}})()`);
  ok('semana com uma só contagem usa a anterior', u.b.join() === 'true,false' && u.s === 1, u);
  await p.evaluate(() => history.back()); await p.waitForTimeout(500);
  ok('Voltar volta para a lista, sem sair da Contagem', await p.evaluate(() => location.hash === '#estoque' && document.querySelector('[data-cmpm="h"]')?.getAttribute('aria-pressed') === 'true'));
  ok('sem erro na página', !erros.length, erros);
  console.log(falhas ? falhas + ' FALHARAM' : 'TUDO OK'); await b.close(); process.exit(falhas ? 1 : 0);
})();
