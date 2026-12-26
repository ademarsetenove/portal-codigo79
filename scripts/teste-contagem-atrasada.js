/* Contagem não feita não passa para o dia seguinte (26/12): a equipe só vê a do dia, a da noite continua aberta e só o dono é avisado.
   Como rodar: `python3 -m http.server 8079` na pasta do projeto e `node scripts/teste-contagem-atrasada.js`. Prints: SHOTS=/pasta */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html', SHOTS = process.env.SHOTS || '', CNPJ = '59139633000128';
const R = [], ok = (c, m) => { R.push(!!c); console.log((c ? 'OK    ' : 'FALHA ') + m); }, esp = t => new Promise(r => setTimeout(r, t));
const H = s => new Date('2026-12-' + s + ':00-03:00').getTime();
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, timezoneId: 'America/Fortaleza', locale: 'pt-BR' });
  await ctx.route(/wa\.me|supabase\.co|googleapis/, r => r.abort());
  await ctx.route(/index\.html/, async r => { const res = await r.fetch(); let t = await res.text(); t = t.replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: t }); });
  const p = await ctx.newPage(), erros = []; p.on('pageerror', e => erros.push(e.message));
  const hora = s => p.clock.setFixedTime(H(s)), ev = s => p.evaluate(s => window.__ev(s), s);
  await hora('24T10:18');
  await p.goto(URL + '#entrar'); await p.waitForFunction(() => window.__ev);
  if (await p.evaluate(() => { const i = document.querySelector('#cnpj'); return !!i && !!i.offsetParent })) { await p.fill('#cnpj', CNPJ); await p.fill('#senha', 'Ademar'); await p.click('#fLogin button[type=submit]') }
  await esp(1200);
  const gid = 'g' + H('22T12:00').toString(36);
  // Frio: todo dia, 22h30, criado na terça 22; contado na terça à noite, não contado na quarta 23. Seco: só na quarta, nunca contado. Bebidas: por setor, quarta e quinta
  await ev(`(()=>{const c=user.c,E=estS(c);eInv(E).since=Date.now();eInv(E).last=Date.now();[['th1','Cebola'],['th2','Tomate']].forEach(([id,n])=>E.it.push({id,n,cat:'Hortifruti',u:'kg',q:5,pr:5,pm:5,min:0}));
    E.cont=[{at:${H('22T23:10')},g:'${gid}1',n:2,dv:0,v:1,r:'Maria Clara Santos'}];E.sp=[{id:'sp1',g:'${gid}3',s:'s_salao',q:{th1:1},quem:'Davi',at:${H('23T22:40')}}];
    E.grp=[{id:'${gid}1',n:'Estoque Frio',fr:'dia',hr:'22:30',resp:'Maria Clara Santos',it:['th1','th2'],last:${H('22T23:10')}},{id:'${gid}2',n:'Estoque Seco',fr:'sem',dias:[3],hr:'22:30',resp:'Maria Clara Santos',it:['th1']},{id:'${gid}3',n:'Bebidas',fr:'sem',dias:[3],hr:'22:30',resp:'Maria Clara Santos',ss:['s_salao','s_deliv'],it:['th1']}];save(c)})()`);
  const agenda = () => ev(`(()=>{const u=user.ger;user.ger={nome:'Maria Clara Santos',perms:['estoque'],pv:1,cg:'estoquista',n:2};const d=document.createElement('div');d.innerHTML=cntHojeH(user.c);user.ger=u;return d.innerText||d.textContent})()`);
  const txt = f => ev(`(()=>{const d=document.createElement('div');d.innerHTML=${f};return d.textContent})()`), sit = n => ev(`(()=>{const E=estS(user.c);return gSit(E.grp[${n}],E)})()`);
  let a = await agenda();
  ok(/Estoque Frio/.test(a) && !/Não feita|Atrasada/.test(a), '1. quinta de manhã: a equipe vê só a contagem de hoje, sem atraso de ontem');
  ok(!/Estoque Seco|Bebidas/.test(a), '2. grupo que era só de quarta sai da tela da equipe (também o que ficou com setor pela metade)');
  const f = await txt('cntFaltaH(user.c)');
  ok(/3 contagens não foram feitas/.test(f) && /Estoque Frio.*ontem/.test(f) && /Estoque Seco/.test(f), '3. o dono é avisado das 3 que ficaram sem fazer');
  ok(!/ter 22/.test(f), '4. a de terça, feita às 23h10, não aparece no aviso');
  await ev(`user.ger={nome:'Maria Clara Santos',perms:['estoque'],pv:1,cg:'estoquista',n:2}`); ok(await txt('cntFaltaH(user.c)') === '', '5. a equipe não vê o aviso do dono');
  // conta de manhã, de verdade, pela tela
  await ev(`esV='cnt';location.hash='estoque';route()`); await esp(600);
  await p.evaluate(g => document.querySelector(`[data-escntg="${g}"]`).click(), gid + '1'); await esp(600);
  await p.evaluate(() => document.querySelectorAll('[data-escq]').forEach(i => { i.value = '3'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })) }));
  await p.evaluate(() => document.querySelector('[data-escsv]').click()); await esp(900);
  await p.mouse.click(195, 420); await esp(700);
  ok(await ev(`estS(user.c).it.find(x=>x.id==='th1').q`) === 3, '6. a contagem feita de manhã entra no estoque');
  a = await agenda(); ok(/Contada às 10:18 · falta a das 22:30/.test(a), '7. e a da noite continua aberta: ' + a.slice(0, 90));
  await ev(`location.hash='inicio';route()`); await esp(700); if (SHOTS) { await p.evaluate(() => { const e = document.querySelector('.gcntl'); if (e) e.scrollIntoView({ block: 'center' }) }); await esp(500); await p.screenshot({ path: SHOTS + '/1-equipe-celular.png' }) }
  await ev(`user.ger=null;location.hash='estoque';location.hash='inicio';route()`); await esp(900);
  ok(await p.evaluate(() => !!document.querySelector('#iCnt .cfal')) && /Contada às 10:18 · falta a das 22:30/.test(await txt('cntDonoH(user.c)')), '8. Início do dono: o aviso e a contagem de hoje ainda em aberto');
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), '9. nada sai da tela no celular');
  if (SHOTS) { await p.evaluate(() => document.querySelector('.cfal').scrollIntoView({ block: 'center' })); await esp(700); await p.screenshot({ path: SHOTS + '/2-dono-celular.png' }); await p.setViewportSize({ width: 1280, height: 800 }); await esp(500); await p.evaluate(() => document.querySelector('.cfal').scrollIntoView({ block: 'center' })); await esp(500); await p.screenshot({ path: SHOTS + '/3-dono-computador.png' }); await p.setViewportSize({ width: 390, height: 844 }) }
  await p.evaluate(() => document.querySelector('#iCnt [data-cfok]').click()); await esp(300);
  ok(await txt('cntFaltaH(user.c)') === '', '10. "Entendi" tira o aviso');
  await hora('24T22:40'); ok((await sit(0)).t === 'Na hora de contar', '11. às 22h40: na hora de contar');
  await hora('25T00:40'); let s = await sit(0); ok(s.k === 'late' && /22:30/.test(s.t), '12. 00h40, antes de fechar a loja: a da noite ainda aparece');
  await ev(`(()=>{const c=user.c,E=estS(c),g=E.grp[0];esCntApply(c,E,{th1:2,th2:2},g.id,{quem:'Maria Clara Santos'});g.last=Date.now()})()`);
  ok((await sit(0)).k === 'ok', '13. contada às 00h40: vale para a noite de quinta');
  await hora('25T09:00'); s = await sit(0); ok(s.k === 'wait' && !/Contada/.test(s.t), '14. sexta de manhã: a de sexta está aberta, a das 00h40 não conta como dela');
  ok(await txt('cntFaltaH(user.c)') === '', '15. nada ficou sem fazer, nenhum aviso');
  await hora('26T09:00'); const g = await txt('cntFaltaH(user.c)'); ok(/^1 contagem não foi feita/.test(g) && /ontem/.test(g), '16. sábado: avisa a de sexta que faltou');
  await ev(`estS(user.c).cont.push({at:${H('25T10:00')},g:'${gid}1',n:2,dv:0,v:1})`); ok(/ontem \(só contou às 10:00, antes da hora\)/.test(await txt('cntFaltaH(user.c)')), '17. se só contou de manhã, o aviso diz a hora');
  ok(!erros.length, '18. nenhum erro na tela ' + erros.join(' | '));
  await b.close(); console.log(`${R.filter(Boolean).length} de ${R.length} passaram.`); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
