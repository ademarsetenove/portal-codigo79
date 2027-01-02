/* Criar cargos e funções da equipe (02/01/2027): Acesso da equipe e RH > Equipe usam a mesma lista (st.cgs).
   Como rodar: `python3 -m http.server 8079` na pasta do projeto e `node scripts/teste-cargos.js`. Prints: SHOTS=/pasta */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html', SHOTS = process.env.SHOTS || '';
const R = [], ok = (c, m, x) => { R.push(!!c); console.log((c ? 'OK    ' : 'FALHA ') + m + (c || x === undefined ? '' : ' → ' + JSON.stringify(x))); }, esp = t => new Promise(r => setTimeout(r, t));
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: SHOTS ? 2 : 1, timezoneId: 'America/Fortaleza', locale: 'pt-BR' });
  await ctx.route(/wa\.me|supabase\.co|googleapis/, r => r.abort());
  await ctx.route(/index\.html/, async r => { const res = await r.fetch(); let t = await res.text(); t = t.replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: t }); });
  const p = await ctx.newPage(), erros = []; p.on('pageerror', e => erros.push(e.message)); p.on('dialog', d => { erros.push('prompt: ' + d.message()); d.dismiss() });
  const ev = s => p.evaluate(s => window.__ev(s), s);
  const click = async s => { await p.evaluate(s => { const e = document.querySelector(s); if (!e) throw new Error('não achei ' + s); e.click() }, s); await esp(400) };
  const sel = async (s, v) => { await p.evaluate(([s, v]) => { const e = document.querySelector(s); e.value = v; if (e.value !== v) throw new Error('sem opção ' + v); e.dispatchEvent(new Event('change', { bubbles: true })) }, [s, v]); await esp(400) };
  const marca = (s, L) => p.evaluate(([s, L]) => L.forEach(v => { const q = k => document.querySelector(`${s} input[data-lf="${k}"]`); v === 'dia' ? [q('dia.proc'), q('dia.rotina')].forEach(x => x.click()) : v === 'estoque' ? document.querySelector(`${s} input[data-pai]`).click() : q(v).click() }), [s, L]);
  const shot = async (n, s) => { if (!SHOTS) return; await esp(2500); await p.evaluate(s => { [...document.querySelectorAll('button')].filter(b => /^Agora não$/.test(b.textContent.trim()) && b.offsetParent).forEach(b => b.click()); document.querySelector(s).scrollIntoView({ block: 'center' }) }, s); await esp(900); await p.screenshot({ path: `${SHOTS}/${n}.png` }) };
  const larg = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), ger = i => ev(`JSON.parse(JSON.stringify(ACC[user.c.cnpj].ger[${i}]))`);
  await p.goto(URL + '#entrar'); await p.waitForFunction(() => window.__ev);
  await p.fill('#cnpj', '59139633000128'); await p.fill('#senha', 'Ademar'); await p.click('#fLogin button[type=submit]'); await esp(1000);
  await ev(`(()=>{const c=user.c;delete st(c).cgs;ACC[c.cnpj].ger=[{nome:'Davi Souza',code:'G79-AAAA',senha:null,perms:['estoque'],pv:1,pk2:1,pk3:1,pk4:1,cg:'estoquista'},{nome:'Rita Alves',code:'G79-BBBB',senha:null,perms:['dia'],pv:1,pk2:1,pk3:1,pk4:1,cg:'outro',cgo:'Hostess'}];location.hash='acessos';route()})()`); await esp(600);
  ok(await ev(`$('[data-gcg="1"]').selectedOptions[0].textContent`) === 'Hostess', '1. cargo antigo digitado à mão continua aparecendo');
  await click('[data-cgnew]'); await click('.cgd [type=submit]'); ok(/Escreva o nome/.test(await p.textContent('#cgE')), '2. sem nome, não cria');
  await p.fill('#cgI', 'estoquista'); await click('.cgd [type=submit]'); ok(/já existe/.test(await p.textContent('#cgE')), '3. não repete um cargo que já existe');
  await p.fill('#cgI', 'Líder do salão'); await marca('.cgd', ['dia', 'avaliacoes', 'estoque']); await p.evaluate(() => document.querySelector('.cgd input[data-sub="estoque"]').click());
  ok(await larg(), '4. janela cabe no celular'); await shot('1-novo-cargo-celular', '.cgd h2'); await click('.cgd [type=submit]');
  ok(/Líder do salão/.test(await p.textContent('#cgP')) && await ev(`[...$('#gCg').options].some(o=>o.textContent==='Líder do salão')`), '5. entra no quadro e na lista');
  const id = await ev(`cgS(user.c)[0].id`); await sel('[data-gcg="0"]', id); let g = await ger(0);
  ok(g.cg === id && g.cgo === 'Líder do salão' && g.perms.includes('dia') && g.perms.includes('avaliacoes') && g.sub.estoque.length > 0 && !g.perms.includes('financeiro'), '6. a pessoa recebe o que o cargo vê', g);
  await p.evaluate(() => document.querySelector('.undot button').click()); await esp(300); g = await ger(0); ok(g.cg === 'estoquista' && g.perms.join() === 'estoque' && !g.sub, '7. Desfazer volta', g);
  await sel('[data-gcg="0"]', id); await shot('2-cargos-criados-celular', '#cgP');
  await click('[data-cged]'); ok(await p.evaluate(() => document.querySelector('.cgd input[data-sub="estoque"]').checked + ',' + document.querySelector('.cgd input[data-lf="dia.proc"]').checked) === 'false,true', '8. editar abre com o que estava marcado');
  await p.fill('#cgI', 'Líder de salão'); await marca('.cgd', ['fichas']); await ev(`gS(user.c).eq[0].f='Líder do salão'`); await click('.cgd [type=submit]'); g = await ger(0);
  ok(g.cgo === 'Líder de salão' && g.perms.includes('fichas') && await ev(`gS(user.c).eq[0].f`) === 'Líder de salão', '9. nome e acesso novos chegam em quem já tem o cargo', g);
  // cadastro
  await sel('#gCg', 'outro'); ok(await p.evaluate(() => !document.querySelector('#gCgoF').hidden && !document.querySelectorAll('#gPerm input:checked').length), '10. cadastro: novo cargo começa sem nada marcado');
  await p.fill('#gNome', 'Bia Costa'); await p.fill('#gCgo', 'Confeiteira'); await marca('#gPerm', ['fichas']); await click('#fGer [type=submit]'); g = await ger(2);
  ok(/^cx/.test(g.cg) && g.cgo === 'Confeiteira' && g.perms.join() === 'fichas' && await ev(`cgS(user.c).length`) === 2, '11. cadastro cria o cargo e deixa salvo', g);
  ok(await ev(`cgN(ACC[user.c.cnpj].ger[2])`) === 'Confeiteira' && await ev(`gCgGuess('confeiteira')[0]`) === g.cg, '12. RH com o mesmo nome acha o cargo');
  await sel('[data-gcg="1"]', 'outro'); await p.fill('#cgI', 'Hostess'); await click('.cgd [type=submit]'); g = await ger(1); ok(/^cx/.test(g.cg) && g.cgo === 'Hostess', '13. criar direto no cartão da pessoa', g);
  await click('[data-cgdel]'); ok(await ev(`cgS(user.c).length`) === 2 && await ev(`$('[data-gcg="0"]').selectedOptions[0].textContent`) === 'Líder de salão', '14. excluir: quem tinha continua com o nome');
  await p.evaluate(() => document.querySelector('.undot button').click()); await esp(500); ok(await ev(`cgS(user.c).length`) === 3, '15. Desfazer traz o cargo de volta'); ok(await larg(), '16. nada sai da tela');
  // RH
  await ev(`psV='equipe';location.hash='pessoas';route()`); await esp(600); await click('[data-psfnew]'); await p.fill('#cgI', 'Saladeiro'); await shot('3-nova-funcao-rh-celular', '.cgd h2'); await click('.cgd [type=submit]');
  await click('[data-psadd="1"]'); await p.fill('#psN', 'caio'); await sel('#psF', '+'); await p.fill('#cgI', 'Parrillero'); await click('.cgd [type=submit]'); ok(await p.inputValue('#psF') === 'Parrillero' && await p.inputValue('#psN') === 'caio', '17. RH: cria a função sem perder o nome digitado');
  await click('[data-psaddok]'); const e = await ev(`gS(user.c).eq.slice(-1)[0]`); ok(e.n === 'Caio' && e.f === 'Parrillero', '18. pessoa entra com a função', e);
  await click(`[data-psop="${e.id}"]`); await sel(`[data-psf="${e.id}"]`, 'Saladeiro'); ok((await ev(`gS(user.c).eq.slice(-1)[0]`)).f === 'Saladeiro', '19. trocar a função'); await shot('4-funcao-da-pessoa-celular', '.psed');
  await sel(`[data-psf="${e.id}"]`, '+'); await click('[data-cgcan]'); ok(await ev(`$('[data-psf="${e.id}"]').value`) === 'Saladeiro', '20. cancelar mantém a função');
  await ev(`location.hash='acessos';route()`); await esp(500); ok(/Saladeiro\s*Só vê o Início/.test(await p.textContent('#cgP')), '21. função do RH vira cargo, sem acesso a nada'); ok(await ev(`Object.keys(localStorage).some(k=>/Parrillero/.test(localStorage.getItem(k)))`), '22. guardado');
  await ev(`psV='vagas';psVgNew=true;location.hash='pessoas';route()`); await esp(500); ok(await ev(`[...$('#psVgT').options].some(o=>o.textContent==='Saladeiro')`), '23. aparece também em Vagas');
  // 02/01: cargo próprio de gerente também tem o Território e a avaliação
  const ve = n => ev(`(()=>{const o=user;user={c:o.c,ger:ACC[o.c.cnpj].ger[${n}]};location.hash='ghoje';nav();const r=[...document.querySelectorAll('#nav a')].map(a=>a.getAttribute('href')).filter(h=>h==='#gter'||h==='#geq').join();user=o;nav();location.hash='acessos';route();return r})()`);
  await ev(`(()=>{const c=user.c,x=cgCria(c,'Gerente Geral');delete x.gt;const g=ACC[c.cnpj].ger[0];g.cg=x.id;g.cgo='Gerente Geral';delete g.gt;saveAcc();location.hash='acessos';route()})()`); await esp(400);
  ok(await ve(0) === '' && !(await p.evaluate(() => document.querySelector('[data-ggt="0"]').classList.contains('on'))), '25. cargo criado, sem o dono marcar, não vê'); await esp(300);
  await click('[data-ggt="0"]'); ok(await ve(0) === '#gter,#geq', '25b. o dono marca e as duas páginas aparecem'); await esp(300); await click('[data-ggt="0"]'); ok(await ve(0) === '' && (await ger(0)).gt === 0, '26. o dono tira'); await esp(300); await click('[data-ggt="0"]'); ok(await ve(0) === '#gter,#geq', '27. e põe de volta'); await esp(300); await shot('6-territorio-no-cartao-celular', '.gc .gpl');
  await ev(`ACC[user.c.cnpj].ger[1].gt=0;acessos()`); await click('[data-ggt="1"]'); ok(await ve(1) === '#gter,#geq', '28. outro cargo também pode receber'); await esp(300);
  await sel('[data-gcg="1"]', 'outro'); ok(!(await p.evaluate(() => document.querySelector('.cgd [data-ter]').checked)), '29. cargo novo começa sem'); await p.fill('#cgI', 'Gerente de salão'); ok(!(await p.evaluate(() => document.querySelector('.cgd [data-ter]').checked)), '30. o nome do cargo não libera nada sozinho'); await shot('7-criar-cargo-celular', '.cgd h2'); await click('.cgd [data-ter]'); await click('.cgd [type=submit]'); ok((await ev(`cgS(user.c).find(x=>x.n==='Gerente de salão').gt`)) === 1 && await ve(1) === '#gter,#geq', '30b. marcado na janela, a página abre'); await esp(300); ok((await ger(1)).gt === 1, '31. a pessoa recebe');
  await click('[data-gpa="1:0"]'); ok((await ger(1)).gt === 0, '31b. Tirar tudo tira também'); await click('[data-gpa="1:1"]'); ok((await ger(1)).gt === 1, '31c. Liberar tudo libera');
  await sel('[data-gcg="1"]', 'cozinha'); ok(await ve(1) === '', '32. trocou para cozinha, sai'); await esp(300);
  await p.setViewportSize({ width: 1280, height: 800 }); await ev(`location.hash='acessos';route()`); await esp(500); await shot('5-acesso-computador', '#cgP');
  ok(!erros.length, '24. nenhum erro ' + erros.join(' | '));
  await b.close(); console.log(`${R.filter(Boolean).length} de ${R.length} passaram.`); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
