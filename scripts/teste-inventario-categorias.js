/* Teste das categorias do inventário (22/12, pedido do Ademar: o inventário é de uma pessoa e as bebidas são contadas por outra).
   Como rodar: na pasta do projeto, `python3 -m http.server 8079` e, em outro terminal, `node scripts/teste-inventario-categorias.js`.
   Usa o protótipo (dados só no navegador, não toca no banco). Prints opcionais: SHOTS=/pasta W=390 */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html';
const SHOTS = process.env.SHOTS || '', W = +(process.env.W || 390);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: W, height: W > 700 ? 900 : 844 }, isMobile: W <= 700, hasTouch: W <= 700, deviceScaleFactor: SHOTS ? 2 : 1 });
  const p = await ctx.newPage(); const erros = []; p.on('pageerror', e => erros.push(e.message));
  await p.route(/index\.html/, async r => { const res = await r.fetch(); let t = await res.text(); t = t.replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: t }); });
  await p.goto(URL + '#entrar'); await p.waitForFunction(() => window.__ev);
  await p.fill('#cnpj', '59139633000128'); await p.fill('#senha', 'Ademar'); await p.click('#fLogin button[type=submit]'); await p.waitForTimeout(1200);
  const ev = s => p.evaluate(s => window.__ev(s), s);
  const click = async sel => { await p.evaluate(s => { const e = document.querySelector(s); if (!e) throw new Error('não achei ' + s); e.click() }, sel); await p.waitForTimeout(300); };
  const tem = sel => p.evaluate(s => !!document.querySelector(s), sel), txt = sel => p.evaluate(s => (document.querySelector(s) || {}).innerText || '', sel);
  const shot = async (n, sel) => { if (!SHOTS) return; await p.waitForTimeout(2600); await p.evaluate(() => document.querySelectorAll('.dcpo').forEach(x => x.remove())); if (sel) await p.evaluate(s => { const e = document.querySelector(s); if (e) scrollTo(0, e.getBoundingClientRect().top + scrollY - 80) }, sel); await p.waitForTimeout(300); await p.screenshot({ path: `${SHOTS}/${n}-${W > 700 ? 'computador' : 'celular'}.png` }); };
  const R = [], ok = (n, v, x) => { R.push(!!v); console.log((v ? 'OK    ' : 'FALHOU') + ' ' + n + (x !== undefined ? ' · ' + JSON.stringify(x) : '')) };

  // o lembrete do inventário não pode cobrir a tela nos prints
  await p.addStyleTag({ content: '.dcpo{display:none!important}' });
  await ev(`(()=>{const E=estS(user.c),v=eInv(E);v.since=Date.now();v.last=Date.now()-6*864e5;delete v.fora;E.cont=[];E.grp=[];localStorage.removeItem('c79-cntop');save(user.c);location.hash='estoque'})()`);
  await p.waitForTimeout(400); await click('#nav [data-esnav="cnt"]');
  const tot = await ev(`estS(user.c).it.length`), beb = await ev(`estS(user.c).it.filter(x=>x.cat==='Bebidas').length`);
  ok('sem mexer em nada, o inventário conta tudo', (await txt('.esinv .cntop')).includes(`todos os ${tot} itens`));
  await click('[data-cntg="inv"]');
  await shot('1-escolher-categorias', '.invct');
  await click('[data-invct="Bebidas"]');
  ok('avisa que ninguém conta as bebidas', (await txt('.invfr')).includes('ninguém conta') && (await txt('.invsem')).includes(String(beb)));
  await shot('2-bebidas-de-fora', '.invct');
  await click('[data-invctg="Bebidas"]');
  ok('criar grupo já vem com nome e itens', await ev(`esGEd&&esGEd.n==='Bebidas'&&esGEd.it.length===${beb}`));
  await click('[data-esgsv]');
  await ev(`(()=>{const g=eGrp(estS(user.c)).find(g=>g.n==='Bebidas');g.resp='Davi Lima';save(user.c);estoque()})()`);
  ok('mostra o grupo e quem conta', (await txt('.invfr')).includes('Davi') && !(await tem('[data-invctg]')) && !(await tem('.invsem')));
  await shot('3-bebidas-com-davi', '.invct');
  // item novo na categoria, fora do grupo
  await ev(`(()=>{estS(user.c).it.push({id:'tnovo',n:'Água nova',cat:'Bebidas',u:'un',q:10,pr:2,pm:2,min:0});save(user.c);estoque()})()`);
  ok('item novo da categoria avisa', (await txt('.invfr')).includes('1 item não está'));
  await click('[data-invctg="Bebidas"]');
  ok('um toque coloca no grupo', await ev(`eGrp(estS(user.c)).find(g=>g.n==='Bebidas').it.includes('tnovo')`) && !(await tem('[data-invctg]')));

  // link do funcionário
  await click('[data-invprev]');
  ok('o link não mostra bebidas', await ev(`ivI.it.every(x=>x.cat!=='Bebidas')&&ivI.it.length===${tot - beb}`));
  await p.fill('#ivN', 'Clara'); await click('#ivF button'); ok('o link explica o que ficou de fora', (await txt('#ivV')).includes('Bebidas não entra aqui'));
  await click('[data-ivprevx]');

  // fazer o inventário sem bebidas; rascunho antigo com bebida não entra
  await click('[data-esinv]');
  ok('a tela não tem o grupo Bebidas', !(await txt('.esinvs')).includes('Bebidas') && (await txt('#esB')).includes(`de ${tot - beb} itens`));
  await shot('4-inventario-sem-bebidas');
  const antes = await ev(`(()=>{const E=estS(user.c);return {q:E.it.find(x=>x.id==='tnovo').q,vc:E.it.filter(eCmvOn).reduce((a,x)=>a+eV(x),0)}})()`);
  await ev(`(()=>{const E=estS(user.c);invIts(E).forEach(x=>esCnt[x.id]=Math.max(0,x.q));esCnt.tnovo=0;esInvI=99;estoque()})()`);
  await click('[data-escsv]');
  const K = await ev(`(()=>{const E=estS(user.c),k=E.cont.find(z=>z.g==='inv');return {n:k.n,vc:k.vc,fora:k.fora,q:E.it.find(x=>x.id==='tnovo').q,due:invDue(E).due,catB:eCntItens(E,k).some(r=>r.x.cat==='Bebidas')}})()`);
  ok('conclui e vale como inventário feito', K.n === tot - beb && !K.due, K);
  ok('bebidas não viram zero nem aparecem como contadas', K.q === antes.q && !K.catB);
  ok('o valor do CMV continua somando as bebidas', Math.abs(K.vc - antes.vc) < 1, { antes: antes.vc, inventario: K.vc });

  // Davi conta as bebidas depois: faltam 4 águas (R$ 8)
  await ev(`(()=>{const c=user.c,E=estS(c),g=eGrp(E).find(g=>g.n==='Bebidas'),q={};g.it.forEach(id=>{const x=E.it.find(y=>y.id===id);q[id]=Math.max(0,x.q)});q.tnovo=6;esCntApply(c,E,q,g.id,{at:Date.now()+36e5,quem:'Davi'});q.tnovo=1;esCntApply(c,E,q,g.id,{at:Date.now()+72e5,quem:'Davi'});save(c)})()`);
  const vc2 = await ev(`estS(user.c).cont.find(z=>z.g==='inv').vc`);
  ok('a contagem do Davi no mesmo dia acerta o CMV, uma vez só', Math.abs(K.vc - vc2 - 8) < .011, { de: K.vc, para: vc2 });
  await ev(`(()=>{const c=user.c,E=estS(c);esCntApply(c,E,{tnovo:50},eGrp(E).find(g=>g.n==='Bebidas').id,{at:Date.now()+3*864e5,quem:'Davi'})})()`);
  ok('contagem de outro dia não mexe no inventário antigo', await ev(`estS(user.c).cont.find(z=>z.g==='inv').vc`) === vc2);

  // não deixa ficar sem nenhuma; volta tudo
  await ev(`(()=>{const E=estS(user.c),C=eCats(E).filter(k=>E.it.some(x=>x.cat===k));eInv(E).fora=C.slice(1);save(user.c);esV='cnt';estoque()})()`);
  await click('[data-invct][aria-pressed="true"]'); ok('não deixa tirar a última', await ev(`invCats(estS(user.c)).length===1`));
  await ev(`(()=>{eInv(estS(user.c)).fora=['Bebidas'];save(user.c);estoque()})()`); await click('[data-invct="Bebidas"]');
  ok('voltar a categoria conta tudo de novo', await ev(`invIts(estS(user.c)).length===estS(user.c).it.length`));
  ok('sem barra lateral na tela', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  ok('sem erro de página', !erros.length, erros);
  await b.close(); const f = R.filter(x => !x).length; console.log(f ? f + ' FALHOU' : 'TUDO OK (' + R.length + ')'); process.exit(f ? 1 : 0);
})();
