/* Teste da contagem que não pode se perder (18/12, depois do Hortifruti da Clara de 17/12).
   Como rodar: na pasta do projeto, `python3 -m http.server 8079` e, em outro terminal, `node scripts/teste-rascunho.js`.
   Usa o protótipo (dados só no navegador). Prints opcionais: SHOTS=/pasta node scripts/teste-rascunho.js */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html';
const SHOTS = process.env.SHOTS || '';
const CNPJ = '59139633000128';
const R = [];
const ok = (cond, msg) => { R.push([!!cond, msg]); };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: +(process.env.W || 390), height: 844 }, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36', deviceScaleFactor: SHOTS ? 2 : 1 });
  const p = await ctx.newPage();
  const erros = [];
  p.on('pageerror', e => erros.push(e.message));
  await p.route(/index\.html/, async r => { const res = await r.fetch(); let t = await res.text(); t = t.replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: t }); });
  const entrar = async () => {
    await p.goto(URL + '#entrar'); await p.waitForFunction(() => window.__ev);
    if (await p.evaluate(() => !!document.querySelector('#cnpj') && document.querySelector('#cnpj').offsetParent)) {
      await p.fill('#cnpj', CNPJ); await p.fill('#senha', 'Ademar'); await p.click('#fLogin button[type=submit]');
    }
    await p.waitForTimeout(1200);
  };
  const ev = s => p.evaluate(s => window.__ev(s), s);
  const shot = async n => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${n}.png` }); };
  const click = async sel => { await p.evaluate(s => { const e = document.querySelector(s); if (!e) throw new Error('não achei ' + s); e.click() }, sel); await p.waitForTimeout(300); };
  const digita = async (id, v) => { await p.evaluate(([id, v]) => { const i = document.querySelector(`[data-escq="${id}"]`); i.focus(); i.value = String(v); i.dispatchEvent(new Event('input', { bubbles: true })) }, [id, v]); await p.waitForTimeout(100); };

  await entrar();
  // grupo de teste com 3 itens de hortifruti
  await ev(`(()=>{const c=user.c,E=estS(c);E.inv=E.inv||{};E.inv.since=Date.now();E.inv.last=Date.now();E.it=E.it.filter(x=>!/^th/.test(x.id));
    [['th1','Cebola',10],['th2','Tomate',6],['th3','Limão',4]].forEach(([id,n,q])=>E.it.push({id,n,cat:'Hortifruti',u:'kg',q,pr:5,pm:5,min:0}));
    E.grp=(E.grp||[]).filter(g=>g.id!=='ghorti');E.grp.unshift({id:'ghorti',n:'Hortifruti de teste',fr:'dia',resp:'',it:['th1','th2','th3']});E.clog=[];save(c);location.hash='estoque'})()`);
  await p.waitForTimeout(400);
  await click('#nav [data-esnav="cnt"]');
  await click('[data-escntg="ghorti"]').catch(async () => { await ev(`user.ger={nome:'Maria Clara',perms:['estoque'],pv:1,cg:'estoquista',n:2}`); await ev('estoque()'); await click('[data-escntg="ghorti"]'); });
  await digita('th1', 7); await digita('th2', 5.5);
  ok(await ev(`Object.keys(cntDrAll(user.c)).includes('ghorti|')`), '1. o número digitado fica guardado no aparelho antes de salvar');
  ok(await ev(`verDig()`), '2. com contagem aberta o portal pergunta antes de atualizar para a versão nova');
  await shot('1-contando');

  // a página recarrega no meio (aba fechada pelo celular, bateria, versão nova)
  const quem = await ev(`quemSou()`);
  await p.reload(); await p.waitForFunction(() => window.__ev); await p.waitForTimeout(1500);
  if (await ev(`!user`)) await entrar();
  if (quem !== await ev(`quemSou()`)) await ev(`user.ger={nome:'Maria Clara',perms:['estoque'],pv:1,cg:'estoquista',n:2}`);
  await ev(`location.hash='inicio'`); await p.waitForTimeout(600); await ev(`cntDrBar()`); await p.waitForTimeout(200);
  const bar = await p.evaluate(() => (document.querySelector('.cntdrb') || {}).innerText || '');
  ok(/Hortifruti de teste/.test(bar) && /2 itens/.test(bar), '3. depois de recarregar aparece "Contagem não salva: Hortifruti de teste (2 itens)"');
  await shot('2-faixa-continuar');
  await click('[data-cntdrgo]'); await p.waitForTimeout(500);
  ok(await ev(`esCntG==='ghorti'&&esCnt.th1===7&&esCnt.th2===5.5`), '4. "Continuar" volta para a contagem com os 2 números');
  const vals = await p.evaluate(() => ['th1', 'th2', 'th3'].map(id => (document.querySelector(`[data-escq="${id}"]`) || {}).value));
  ok(vals[0] === '7' && /5[,.]5/.test(vals[1]) && !vals[2], '4b. a tela mostra 7 e 5,5 nos campos e o terceiro vazio');
  await shot('3-continuando');
  await digita('th3', 3); await p.evaluate(() => document.querySelector('[data-escq="th3"]').dispatchEvent(new Event('change', { bubbles: true }))); await p.waitForTimeout(200);
  await click('[data-escsv]'); await p.waitForTimeout(400);
  ok(await ev(`estS(user.c).it.find(x=>x.id==='th1').q===7&&estS(user.c).it.find(x=>x.id==='th3').q===3`), '5. salvar lança os 3 números no estoque');
  ok(await ev(`!cntDrAll(user.c)['ghorti|']`), '6. depois de salvar o rascunho some');
  ok(await ev(`(()=>{const L=estS(user.c).clog.filter(z=>z.g==='ghorti').map(z=>z.k).join(',');return /ab/.test(L)&&/rs/.test(L)&&/sv/.test(L)})()`), '7. o registro guarda abriu, continuou e salvou');
  ok(await ev(`estS(user.c).clog.every(z=>z.d==='celular'&&z.quem)`), '7b. com o aparelho (celular) e o nome de quem contou');

  // abre de novo, digita e sai sem salvar
  await click('[data-escntg="ghorti"]'); await digita('th1', 9);
  await p.evaluate(() => document.querySelector('[data-escq="th1"]').dispatchEvent(new Event('change', { bubbles: true }))); await p.waitForTimeout(200);
  await click('[data-escntx]');
  ok(await ev(`estS(user.c).clog.some(z=>z.g==='ghorti'&&z.k==='fx'&&z.n===1)`), '8. "Sair sem salvar" fica registrado (1 item digitado)');
  ok(await ev(`!cntDrAll(user.c)['ghorti|']`), '8b. e não volta como rascunho');

  // contagem que foi salva no aparelho mas não chegou (o caso da Clara)
  await ev(`(()=>{const E=estS(user.c),t=Date.now()-3600e3;E.grp=E.grp.filter(g=>g.id!=='gperd');E.grp.push({id:'gperd',n:'Hortifruti perdido',fr:'dia',resp:'',it:['th2']});E.clog.push({id:'lx1',g:'gperd',k:'ab',quem:'Maria Clara Santos',at:t-600e3,d:'celular'},{id:'lx2',g:'gperd',k:'sv',n:8,quem:'Maria Clara Santos',at:t,d:'celular'});save(user.c)})()`);
  const ger = await ev(`!!user.ger`);
  if (ger) await ev(`user.ger=null`);
  await ev(`esV='cnt';esCnt=null;estoque()`); await p.waitForTimeout(300);
  const h = await p.evaluate(() => { const x = [...document.querySelectorAll('#esB h2')].find(h => /Quem abriu/.test(h.textContent)); return x ? x.nextElementSibling.innerText : '' });
  ok(/Hortifruti de teste[\s\S]*Saiu sem salvar/.test(h), '9. o dono vê "Saiu sem salvar" no grupo de teste');
  ok(/Hortifruti perdido[\s\S]*não chegou ao sistema/.test(h), '10. o dono vê em vermelho a contagem salva que não chegou');
  ok(/Maria Clara salvou 8 itens \(não chegou\) no celular/.test(h), '10b. com quem, quantos itens e o aparelho');
  await p.evaluate(() => { document.querySelectorAll('.toast,.mini').forEach(e => e.remove()); const x = [...document.querySelectorAll('#esB h2')].find(h => /Quem abriu/.test(h.textContent)); x && x.scrollIntoView() });
  await shot('4-registro-dono');

  // juntar ao entrar: o que ficou só no aparelho volta sem repetir movimentos
  ok(await ev(`JSON.stringify(m3({m:[{a:1}]},{m:[{a:1},{x:1}]},{m:[{a:1},{x:1},{y:1}]},'mov',1).m)==='[{"a":1},{"x":1},{"y":1}]'`), '11. reenviar não repete um movimento que o sistema já tem');
  ok(await ev(`JSON.stringify(m3({m:[{a:1}]},{m:[{a:1},{x:1}]},{m:[{a:1},{y:1}]},'mov',1).m)==='[{"a":1},{"y":1},{"x":1}]'`), '11b. e manda o que o sistema ainda não tem');
  ok(await ev(`(()=>{const c=user.c,S=st(c),old=JSON.parse(JSON.stringify(S.est.cont||[]));const b={est:JSON.parse(JSON.stringify(S.est))},l={est:JSON.parse(JSON.stringify(S.est))};l.est.cont=(l.est.cont||[]).concat([{g:'ghorti',n:3,r:'Clara',at:123}]);pendApply(c,{b,l});const ok=S.est.cont.filter(k=>k.at===123).length===1;S.est.cont=old;save(c);return ok})()`), '12. ao entrar de novo, a contagem que não subiu entra uma vez só');
  ok(!erros.length, '13. nenhum erro na tela' + (erros.length ? ': ' + erros.join(' | ') : ''));
  await b.close();
  R.forEach(([o, m]) => console.log((o ? 'OK   ' : 'FALHA') + ' ' + m));
  const f = R.filter(r => !r[0]).length; console.log(`\n${R.length - f} de ${R.length} passaram.`); process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
