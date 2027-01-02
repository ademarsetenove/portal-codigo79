/* O que cada pessoa da equipe vê (02/01/2027): o quadro "Pode ver" e o menu do colaborador seguem o menu do dono (blocos, nomes e ordem).
   Como rodar: `python3 -m http.server 8079` na pasta do projeto e `node scripts/teste-gerente-menu.js`. Prints: SHOTS=/pasta */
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
  const como = async g => { await ev(`window.__o=window.__o||user;user={c:window.__o.c,ger:${typeof g === 'number' ? `ACC[user.c.cnpj].ger[${g}]` : J(g)}};NVX={};location.hash='ghoje';route()`); await esp(300) }, dono = async h => { await ev(`user=window.__o||user;NVX={};location.hash='${h}';route()`); await esp(300) };
  await p.goto(URL + '#entrar'); await p.waitForFunction(() => window.__ev);
  await p.fill('#cnpj', '59139633000128'); await p.fill('#senha', 'Ademar'); await p.click('#fLogin button[type=submit]'); await esp(1000);
  const SO = ['Contador', 'Acompanhar a equipe', 'Acesso da equipe', 'Integrações', 'Território do gerente'];
  const md = (await menu()).map(([t, L]) => [t, L.filter(x => !SO.includes(x))]);
  await ev(`(()=>{const c=user.c,k={pv:1,pk2:1,pk3:1,pk4:1,senha:null};ACC[c.cnpj].ger=[{n:3,nome:'Rita Alves',code:'G79-AAAA',perms:PERMS.map(x=>x[0]),cg:'gerente',...k},{n:4,nome:'Davi Souza',code:'G79-BBBB',perms:['estoque','semana','cotacao','dia'],sub:{estoque:['itens'],dia:['rotina']},cg:'estoquista',...k},{n:5,nome:'Ana Reis',code:'G79-CCCC',perms:['financeiro','compras'],cg:'financeiro',...k}]})()`);
  await como(0); let m = await menu(); ok(J(m) === J(md), '1. gerente com tudo liberado: menu igual ao do dono', { dono: md, gerente: m });
  await p.evaluate(() => document.body.classList.add('navop')); await shot('1-menu-do-gerente-celular'); await p.evaluate(() => document.body.classList.remove('navop'));
  ok(await p.evaluate(() => /Território do gerente/.test(document.querySelector('#nav').textContent)), '2. Território no topo do menu do gerente');
  await dono('acessos');
  const q = await ev(`accTree().map(([t,W])=>[t,W.map(w=>[w.n.replace(/ \\(.*/,''),w.um||w.fix?[]:w.L.map(x=>x.n)])])`), C = q[0][1], B = Object.fromEntries(md);
  ok(J(C.find(x => x[0] === 'Estoque')[1]) === J(B.Estoque) && J(C.find(x => x[0] === 'Compras da semana')[1]) === J(B['Compras da semana']), '3. quadro: Estoque e Compras iguais ao menu', C);
  ok(['Vendas', 'Financeiro', 'Equipe', 'Configurações'].every(t => J(q.find(x => x[0] === t)[1].map(x => x[0]).filter(x => x !== 'Território do gerente')) === J(B[t])), '4. quadro: os outros blocos iguais ao menu', q);
  ok(!/Trilha e materiais|Seu CPF/.test(await p.textContent('#tGer')), '5. o que não abre para a equipe não aparece no quadro');
  ok(await p.evaluate(() => [...document.querySelectorAll('.gc')].map(g => [...g.querySelectorAll('.gpi.on')].some(x => x.textContent === 'Território do gerente')).join()) === 'true,false,false', '6. Território ligado só no cargo Gerente');
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), '7. cabe no celular'); await shot('2-pode-ver-celular', '.gc .gpl');
  // marcar e desmarcar
  let g = await ger(1); const antes = J([g.perms, g.sub]); await click('[data-gpx="1|1|estoque.cnt"]'); g = await ger(1); ok(J(g.sub.estoque) === J(['itens', 'cnt']), '8. libera uma parte só', g); await click('[data-gpx="1|0|estoque.cnt"]'); g = await ger(1); ok(J([g.perms.slice().sort(), g.sub]) === J([JSON.parse(antes)[0].sort(), JSON.parse(antes)[1]]), '9. tirar volta ao que era', g);
  await click('[data-gpx="1|1|pessoas.equipe,pessoas.escala,pessoas.ponto,pessoas.treino"]'); g = await ger(1); ok(g.perms.includes('pessoas') && !g.sub.pessoas.includes('vagas'), '10. Minha equipe não libera Contratações', g.sub);
  await click('[data-gpx="1|1|dia.proc"]'); g = await ger(1); ok(g.perms.includes('dia') && !g.sub.dia, '11. Processos e Checklist separados', g.sub);
  await p.evaluate(() => document.querySelectorAll('.gc')[1].querySelector('.gpi.on:not(.fix)').click()); await esp(200); g = await ger(1); ok(!g.perms.includes('estoque') && !(g.sub || {}).estoque && g.perms.includes('cotacao') && g.perms.includes('semana'), '12. tirar Estoque não mexe em Compras', g);
  ok(await p.evaluate(() => [...document.querySelectorAll('.gc')[2].querySelectorAll('.gpgrp')].map(x => x.textContent).join()) === 'Compras da semana 1 de 7', '13. quem só tem Entrada de compras aparece no quadro');
  await click('[data-gpx="0|0|estoque."]'); g = await ger(0); ok(g.perms.includes('estoque') && g.sub.estoque.length === 8 && !g.sub.estoque.includes(''), '13b. tirar só a Visão geral não tira o Estoque', g.sub); await click('[data-gpx="0|1|estoque."]'); g = await ger(0); ok(!g.sub, '13c. e volta', g.sub);
  // menus parciais
  await como(2); ok(J(await menu()) === '[]' && await p.evaluate(() => [...document.querySelectorAll('#nav a')].map(a => a.getAttribute('href')).join()) === '#gdem,#compras,#financeiro'.replace('#gdem', '#ghoje,#gdem'), '14. bloco com uma parte só vira link direto', await p.evaluate(() => [...document.querySelectorAll('#nav a')].map(a => a.getAttribute('href')).join()));
  const base = { nome: 'X', cg: 'outro', pv: 1, pk2: 1, pk3: 1, pk4: 1 };
  await como({ ...base, perms: ['dia', 'desp'], sub: { dia: ['rotina'] } }); ok(/Desperdício[\s\S]*Checklist/.test(await p.textContent('#nav')) && !/Processos|Estoque/.test(await p.textContent('#nav')), '15. só Checklist e Desperdício', await p.textContent('#nav'));
  await click('#nav a[href="#dia"]'); await esp(300); ok(await ev(`diaV`) === 'rotina', '16. o link abre o Checklist');
  await como({ ...base, perms: ['pessoas'], sub: { pessoas: ['dia'] } }); await click('#nav a[href="#pessoas"]'); await esp(300); ok(/Contratações/.test(await p.textContent('#nav')) && await ev(`psV`) === 'dia', '17. só Diaristas abre Diaristas', await ev(`psV`));
  await como({ ...base, perms: [] }); ok(!/Coração|O restaurante/.test(await p.textContent('#nav')), '18. sem nada liberado, sem títulos sobrando');
  // cadastro
  await dono('acessos'); ok(J(await ev(`CARGOS.filter(x=>x[0]!=='outro').map(x=>{const P=cgP(x[0]);permSet($('#gPerm'),P,{});return J1(permGet($('#gPerm'),P).p)===J1(P)});function J1(a){return JSON.stringify([...new Set(a)].sort())}`)) === J(Array(8).fill(true)), '19. cadastro: cada cargo dá exatamente o acesso de antes');
  ok(await p.evaluate(() => { const s = document.querySelector('#gCg'), v = k => { s.value = k; s.onchange(); const x = document.querySelector('#gPerm [data-ter]'); return x.checked + '/' + x.disabled }; return [v('cozinha'), v('gerente')].join() }) === 'false/false,true/true', '20. cadastro mostra o Território só para Gerente');
  await p.evaluate(() => { document.querySelector('#gPerm [data-gpall="0"]').click(); document.querySelector('#gPerm [data-lf="desp"]').click() }); ok(J(await ev(`permGet($('#gPerm')).p`)) === '["desp"]' && await p.evaluate(() => document.querySelector('#gPerm [data-pai]').indeterminate), '21. cadastro: só Desperdício, sem o resto do Estoque');
  // multilojas e o que o restaurante não tem
  const tr = await ev(`(()=>{const c=user.c,A=JSON.stringify(ljS(c)),L=ljS(c);L.q='sim';L.L=(L.L||[]).concat({id:'zz',tp:'unidade',n:'B'});const on=ljTr(c),t=accTree()[0][1][0].L.some(x=>x.k==='transf'),velho=accOn({perms:['estoque'],pv:1,pk2:1,pk3:1,pk4:1},{k:'transf'});Object.keys(L).forEach(k=>delete L[k]);Object.assign(L,JSON.parse(A));return [on,t,velho,accTree()[0][1][0].L.some(x=>x.k==='transf')]})()`); ok(J(tr) === '[true,true,false,false]', '22. Transferências só para quem tem mais de uma loja, e desmarcada para quem já tinha acesso', tr);
  await p.setViewportSize({ width: 1280, height: 900 }); await dono('acessos'); await shot('3-pode-ver-computador', '.gc .gpl'); await dono('gerente'); ok(/Território do gerente/.test(await p.textContent('.gopv')), '23. Acompanhar a equipe mostra os mesmos nomes', await p.textContent('.gopv').catch(() => ''));
  ok(!erros.length, '24. nenhum erro ' + erros.join(' | '));
  await b.close(); console.log(`${R.filter(Boolean).length} de ${R.length} passaram.`); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
