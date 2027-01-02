/* O que cada sócio vê (02/01/2027): a lista segue o menu do dono, o menu do sócio mostra só o que foi liberado e o Início não mostra o resto.
   Como rodar: `python3 -m http.server 8079` na pasta do projeto e `node scripts/teste-socio-menu.js`. Prints: SHOTS=/pasta */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html', SHOTS = process.env.SHOTS || '';
const R = [], ok = (c, m, x) => { R.push(!!c); console.log((c ? 'OK    ' : 'FALHA ') + m + (c || x === undefined ? '' : ' → ' + JSON.stringify(x))); }, esp = t => new Promise(r => setTimeout(r, t)), J = JSON.stringify;
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: SHOTS ? 2 : 1, timezoneId: 'America/Fortaleza', locale: 'pt-BR' });
  await ctx.route(/wa\.me|supabase\.co|googleapis/, r => r.abort());
  await ctx.route(/index\.html/, async r => { const res = await r.fetch(); let t = await res.text(); t = t.replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: t }); });
  const p = await ctx.newPage(), erros = []; p.on('pageerror', e => erros.push(e.message));
  const ev = s => p.evaluate(s => window.__ev(s), s), ger = i => ev(`JSON.parse(JSON.stringify(ACC[user.c.cnpj].ger[${i}]))`);
  const click = async s => { await p.evaluate(s => { const e = document.querySelector(s); if (!e) throw new Error('não achei ' + s); e.click() }, s); await esp(200) };
  const shot = async (n, s) => { if (!SHOTS) return; await esp(1500); await p.evaluate(s => { [...document.querySelectorAll('button')].filter(b => /^Agora não$/.test(b.textContent.trim()) && b.offsetParent).forEach(b => b.click()); document.querySelectorAll('.undot').forEach(x => x.remove()); if (s) { document.querySelector(s).scrollIntoView(); scrollBy(0, -75) } }, s); await esp(900); await p.screenshot({ path: `${SHOTS}/${n}.png` }) };
  /* lê o menu inteiro, abrindo bloco por bloco: [[título, [partes]], ...] */
  const menu = async () => { const r = []; const T = await p.evaluate(() => [...document.querySelectorAll('#nav .nvx>a')].map(a => a.querySelector('span') ? a.querySelector('span').textContent : a.textContent.trim())); for (const t of T) { await p.evaluate(t => { const a = [...document.querySelectorAll('#nav .nvx>a')].find(a => a.textContent.trim().startsWith(t)); if (!a.parentNode.classList.contains('open')) a.click() }, t); await esp(60); r.push([t, await p.evaluate(() => [...document.querySelectorAll('#nav .nvx.open .nvs>*')].filter(x => !x.matches('.navsoon,.nvsoon,[data-gtnav]')).map(x => { const y = x.cloneNode(true); y.querySelectorAll('em,svg').forEach(z => z.remove()); return y.textContent.trim() }))]) } return r };
  const como = async (n, h) => { await ev(`user={c:user.c,socio:${n > 1 ? `st(user.c).socios.find(x=>x.n===${n})` : 'undefined'}};NVX={};location.hash='${h || 'inicio'}';route()`); await esp(350) }, soc = () => ev(`JSON.parse(JSON.stringify(st(user.c).socios.find(x=>x.n===2)))`);
  const vis = s => p.evaluate(s => [...document.querySelectorAll(s)].some(x => s === '#iRing' ? !x.matches('.sohid') : x.offsetParent && x.getClientRects().length), s), vai = async h => { await ev(`location.hash='${h}'`); await esp(200); return p.evaluate(() => location.hash.slice(1)) };
  await p.goto(URL + '#entrar'); await p.waitForFunction(() => window.__ev);
  await p.fill('#cnpj', '59139633000128'); await p.fill('#senha', 'Ademar'); await p.click('#fLogin button[type=submit]'); await esp(1000);
  await ev(`(()=>{const s=st(user.c);s.socQ='sim';s.socios=[{n:1,nome:'Ademar',ar:[]},{n:2,nome:'Bia Lima',ar:[]}]})()`);
  const md = await menu(); await como(2); ok(J(await menu()) === J(md), '1. sócio sem escolha: menu igual ao do titular');
  // escolha antiga: nada muda
  const antigo = await ev(`['estoque','fichas','cotacao'].concat('x')`); await ev(`st(user.c).socios[1].v=${J(antigo)}`); await como(2); let m = await menu(), B = Object.fromEntries(m), D = Object.fromEntries(md);
  ok(J(B.Estoque) === J(D.Estoque) && J(B['Compras da semana']) === J(D['Compras da semana'].filter(x => x !== 'Entrada de compras')) && /Caixa do dia/.test(await p.textContent('#nav')) && !/Faturamento/.test(await p.textContent('#nav')) && /Entregas/.test(await p.textContent('#nav')), '2. escolha antiga continua valendo igual', m);
  await ev(`delete st(user.c).socios[1].v`);
  // titular escolhe
  await como(1, 'empresa'); await click('[data-socvo="2"]');
  const q = await ev(`accTree(1).map(([t,W])=>[t,W.map(w=>[w.n,w.um||w.fix?[]:w.L.map(x=>x.n)])])`), C = Object.fromEntries(q[0][1]);
  ok(J(C.Estoque) === J(D.Estoque) && J(C['Compras da semana']) === J(D['Compras da semana']) && ['Vendas', 'Financeiro', 'Equipe', 'Configurações'].every(t => J(q.find(x => x[0] === t)[1].map(x => x[0])) === J(D[t])), '3. lista igual ao menu', { q, md });
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), '4. cabe no celular'); await shot('4-socio-lista-celular', '[data-socvo="2"]');
  await click('[data-socvall="2|0"]'); let x = await soc(); ok(J(x.v) === '[]' && x.v2 && x.trv, '5. Tirar tudo', x); ok(/Só o Início e os Dados da empresa/.test(await p.textContent('[data-socvo="2"]')), '6. resumo');
  await como(2); ok(!/Estoque|Compras|Vendas|Financeiro|Equipe|Fichas|CRM|Trilha/.test(await p.textContent('#nav')) && /Dados da empresa/.test(await p.textContent('#nav')), '7. menu só com o que todos veem', await p.textContent('#nav'));
  for (const s of ['#iHk', '.liveband', '#iRing', '#iRes', '#iFech', '#iCnt', '#iEN']) ok(!await vis(s), '8. Início sem ' + s); await shot('5-socio-inicio-limitado-celular');
  const F = []; for (const h of ['estoque', 'desp', 'cotacao', 'fornecedores', 'compras', 'fichas', 'faturamento', 'entregas', 'avaliacoes', 'financeiro', 'caixa', 'contador', 'pessoas', 'dia', 'gter', 'gerente', 'acessos', 'whats', 'config', 'integracoes']) if (await vai(h) === h) F.push(h); ok(!F.length, '9. nenhuma tela bloqueada abre pelo endereço', F);
  await vai('empresa'); ok(await p.evaluate(() => document.querySelector('[data-socvo="2"]').disabled) && /Quem escolhe é Ademar/.test(await p.textContent('[data-socvo="2"]')), '10. o que o titular escolheu, o sócio não muda');
  // partes
  await como(1, 'empresa'); await ev(`socVOpen=2;socDraw()`); await p.evaluate(() => [...document.querySelectorAll('#socB .socgp>.gpi')].find(x => x.textContent === 'Estoque').click()); await esp(150); for (const k of await ev(`accTree(1)[0][1][0].L.map(accId).filter(k=>k!=='estoque.cnt')`)) await click(`[data-gpx="2|0|${k}"]`); await ev(`(()=>{const c=user.c,x=st(c).socios[1];socPut(x,g=>accSet(g,['compras','pessoas.custo','faturamento'],true));socDraw()})()`); x = await soc(); ok(J(x.sub) === J({ estoque: ['cnt'], pessoas: ['custo'] }), '11. libera por parte', x); await shot('6-socio-lista-partes-celular', '[data-socvo="2"]');
  await como(2); m = Object.fromEntries(await menu()); ok(J(m) === J({ Estoque: ['Contagem'], 'Compras da semana': ['Entrada de compras'] }) && /Faturamento/.test(await p.textContent('#nav')) && /Minha equipe/.test(await p.textContent('#nav')), '12. menu com as partes', m);
  ok(await vis('#iHk') && !await vis('#iRing'), '13. Início volta a mostrar as vendas');
  await vai('estoque'); ok(await ev(`esV`) === 'cnt', '14. Estoque abre na Contagem', await ev(`esV`)); await vai('pessoas'); ok(await ev(`psV`) === 'custo', '15. Equipe abre em Custo');
  await vai('empresa'); await como(1, 'inicio'); const r16 = await vis('#iHk') && await vis('#iRing'), m16 = await menu(); ok(J(m16) === J(md) && r16, '16. titular continua vendo tudo', [r16, m16, await p.evaluate(() => document.querySelector('#iRing').className + ' ' + location.hash)]);
  await como(1, 'empresa'); await ev(`socVOpen=2;socDraw()`); await click('[data-socvall="2|1"]'); x = await soc(); ok(!x.v && !x.sub && !x.trv, '17. Liberar tudo volta a ver tudo', x);
  await p.fill('#socNm', 'Carla'); await click('#socAdd'); ok(await p.evaluate(() => !!document.querySelector('[data-socvall="3|0"]')), '18. sócio novo já abre a lista para escolher');
  await p.setViewportSize({ width: 1280, height: 900 }); await shot('7-socio-lista-computador', '[data-socvo="3"]');
  ok(!erros.length, '19. nenhum erro ' + erros.join(' | '));
  await b.close(); console.log(`${R.filter(Boolean).length} de ${R.length} passaram.`); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
