/* Contagem ao vivo (23/12): o dono vê "Fulano está contando X agora".
   Como rodar: `python3 -m http.server 8079` na pasta do projeto e `node scripts/teste-contagem-viva.js`.
   Usa o protótipo: duas abas no mesmo navegador (funcionária e dono). Prints: SHOTS=/pasta */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html', SHOTS = process.env.SHOTS || '', CNPJ = '59139633000128';
const R = [], ok = (c, m) => { R.push(!!c); console.log((c ? 'OK    ' : 'FALHA ') + m); };
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await ctx.route(/wa\.me|supabase\.co|googleapis/, r => r.abort());
  await ctx.route(/index\.html/, async r => { const res = await r.fetch(); let t = await res.text(); t = t.replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: t }); });
  const erros = [];
  const abre = async () => { const p = await ctx.newPage(); p.on('pageerror', e => erros.push(e.message)); await p.goto(URL + '#entrar'); await p.waitForFunction(() => window.__ev);
    if (await p.evaluate(() => { const i = document.querySelector('#cnpj'); return !!i && !!i.offsetParent })) { await p.fill('#cnpj', CNPJ); await p.fill('#senha', 'Ademar'); await p.click('#fLogin button[type=submit]') }
    await p.waitForTimeout(1200); return p };
  const ev = (p, s) => p.evaluate(s => window.__ev(s), s), viv = p => p.evaluate(() => [...document.querySelectorAll('.vivs')].filter(e => e.offsetParent).map(e => e.innerText).join(' ')), esp = t => new Promise(r => setTimeout(r, t));
  const f = await abre();
  await ev(f, `(()=>{const c=user.c,E=estS(c);eInv(E).since=Date.now();eInv(E).last=Date.now();[['th1','Cebola'],['th2','Tomate'],['th3','Limão']].forEach(([id,n])=>E.it.push({id,n,cat:'Hortifruti',u:'kg',q:5,pr:5,pm:5,min:0}));E.grp.unshift({id:'ghorti',n:'Hortifruti',fr:'dia',resp:'Maria Clara Santos',it:['th1','th2','th3']});save(c)})()`);
  const d = await abre();
  await ev(d, `user.ger=null;location.hash='inicio'`); await esp(600);
  ok(await viv(d) === '', '1. sem ninguém contando, nada aparece para o dono');
  await ev(f, `user.ger={nome:'Maria Clara Santos',perms:['estoque'],pv:1,cg:'estoquista',n:2};esV='cnt';location.hash='estoque';route()`); await esp(500);
  await f.evaluate(() => document.querySelector('[data-escntg="ghorti"]').click()); await esp(700);
  const digita = (id, v) => f.evaluate(([id, v]) => { const i = document.querySelector(`[data-escq="${id}"]`); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })) }, [id, v]);
  await digita('th1', '7'); await digita('th2', '4'); await ev(f, `vivMe.at=0;vivTick()`);
  const ini = await ev(d, `vivLoad(true)`).then(() => viv(d));
  ok(/Contagem ao vivo[\s\S]*Maria Clara está contando Hortifruti agora[\s\S]*2 de 3 itens/.test(ini), '2. Início do dono: "Maria Clara está contando Hortifruti agora", 2 de 3 itens');
  ok(!/\b7\b/.test(JSON.stringify(await d.evaluate(() => JSON.parse(localStorage.getItem('c79-viv-59139633000128') || '[]').map(x => Object.keys(x).filter(k => !['quem','g','s','n','tot','d','par','ini','at','mex'].includes(k)))))), '3. o sinal não leva as quantidades contadas');
  await d.evaluate(() => { const e = [...document.querySelectorAll('.vivs')].find(e => e.offsetParent); e.scrollIntoView({ block: 'center' }) }); await esp(1400); if (SHOTS) await d.screenshot({ path: SHOTS + '/1-inicio-celular.png' });
  await digita('th3', '2'); await esp(18500);
  ok(/3 de 3 itens/.test(await viv(d)), '4. o número sobe sozinho na tela do dono, sem tocar em nada');
  await ev(d, `esV='cnt';esCnt=null;location.hash='estoque';route()`); await esp(900);
  ok(/Maria Clara está contando Hortifruti agora/.test(await viv(d)), '5. também em Estoque › Contagem');
  await esp(1200); if (SHOTS) { await d.screenshot({ path: SHOTS + '/2-contagem-celular.png' }); await d.setViewportSize({ width: 1280, height: 800 }); await esp(500); await d.screenshot({ path: SHOTS + '/3-contagem-computador.png' }); await d.setViewportSize({ width: 390, height: 844 }) }
  ok(await d.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), '6. nada sai da tela no celular');
  ok(await ev(f, `(user.ger&&vivH(user.c))===''`), '7. a funcionária não vê o painel');
  await ev(f, `esPrev='';location.hash='inicio'`); await esp(500);
  await d.evaluate(() => { const k = 'c79-viv-59139633000128', A = JSON.parse(localStorage.getItem(k)); A.forEach(x => { x.at -= 6 * 6e4; x.mex -= 6 * 6e4 }); localStorage.setItem(k, JSON.stringify(A)) });
  await ev(d, `vivLoad(true)`);
  const pz = await viv(d); ok(/Contagem parada no meio[\s\S]*Maria Clara parou em Hortifruti há 6 min[\s\S]*ainda não salvou/.test(pz), '8. saiu da tela sem salvar: "parou há 6 min"'); if (SHOTS) await d.screenshot({ path: SHOTS + '/4-parou-celular.png' });
  await ev(f, `location.hash='estoque'`); await esp(600); if (!await ev(f, `!!esCnt`)) { await f.evaluate(() => (document.querySelector('[data-cntdrgo]')||document.querySelector('[data-escntg="ghorti"]')).click()); await esp(600) }
  await f.evaluate(() => document.querySelector('[data-escsv]').click()); await esp(900); await ev(d, `vivLoad(true)`);
  ok(await viv(d) === '', '9. salvou: some do ao vivo');
  await ev(f, `save(user.c)`);
  // link do inventário (sem login)
  const l = await ev(f, `(()=>{user.ger=null;const u=invEnsure(user.c);save(user.c);return u.split('#inv/')[1]})()`);
  const k = await ctx.newPage(); k.on('pageerror', e => erros.push(e.message)); await k.goto(URL + '#inv/' + l); await k.waitForSelector('#ivN'); await k.fill('#ivN', 'Davi <b>x</b>'); await k.click('#ivF button'); await k.waitForSelector('[data-ivq]');
  await k.fill('[data-ivq]', '3'); await esp(5200); await ev(d, `vivLoad(true)`);
  const lk = await viv(d); ok(/Davi <b>x<\/b> está contando Inventário agora[\s\S]*1 de \d+ itens[\s\S]*pelo link/.test(lk), '10. quem conta pelo link também aparece (e o nome não vira código)');
  // caminho real: chama as funções certas do banco
  ok(await ev(f, `/SB\\.rpc\\('cont_vivo_link',\\{p_l:x\\.l,p:d\\}\\)/.test(vivSend+'')&&/cont_vivo_bate/.test(vivSend+'')&&/cont_vivo_ver/.test(vivLoad+'')`), '11. no portal de verdade usa as funções do banco');
  ok(!erros.length, '12. nenhum erro na tela ' + erros.join(' | '));
  await b.close(); console.log(`${R.filter(Boolean).length} de ${R.length} passaram.`); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
