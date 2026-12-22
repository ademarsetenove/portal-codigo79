/* Teste das embalagens cadastradas pelo cliente (22/12, pedido do Ademar): Estoque > Embalagens, entrada manual, nota, pedido e link de quem recebe.
   Como rodar: na pasta do projeto, `python3 -m http.server 8079` e, em outro terminal, `node scripts/teste-embalagens.js`.
   Usa o protótipo (dados só no navegador, não toca no banco). Prints opcionais: SHOTS=/pasta. W=390 ou W=1280 roda só um tamanho. */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html', SHOTS = process.env.SHOTS || '';
let bad = 0;
async function roda(b, W) {
  const t = (n, ok, x) => { if (!ok) bad++; console.log((ok ? 'ok    ' : 'FALHA ') + W + ' ' + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))) };
  const ctx = await b.newContext({ viewport: { width: W, height: W > 700 ? 900 : 844 }, isMobile: W < 700, hasTouch: W < 700, deviceScaleFactor: SHOTS ? 2 : 1 });
  const p = await ctx.newPage(), erros = []; p.setDefaultTimeout(6000); p.on('pageerror', e => erros.push(e.message));
  await p.route(/index\.html/, async r => { const res = await r.fetch(); const x = (await res.text()).replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: x.replace('</head>', '<style>.dcpo{display:none!important}</style></head>') }) });
  await p.goto(URL + '#entrar'); await p.waitForFunction(() => window.__ev); await p.fill('#cnpj', '59139633000128'); await p.fill('#senha', 'Ademar'); await p.click('#fLogin button[type=submit]'); await p.waitForTimeout(1200);
  const ev = s => p.evaluate(s => window.__ev(s), s), click = async s => { await p.locator(s).first().click(); await p.waitForTimeout(250) };
  const shot = async n => { if (SHOTS) { await p.waitForTimeout(1500); await p.screenshot({ path: `${SHOTS}/${n}-${W > 700 ? 'computador' : 'celular'}.png` }) } };
  const lado = async n => t(n + ': sem rolagem lateral', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const it = id => ev(`(()=>{const E=estS(user.c),x=E.it.find(y=>y.id==='${id}'),m=E.mov.filter(m=>m.id==='${id}').pop();return {q:x.q,pr:x.pr&&+x.pr.toFixed(4),uc:x.uc,cf:x.cf,emb:x.emb,mq:m&&m.q,em:m&&m.em}})()`);
  const J = JSON.stringify, ger = () => ev(`(estS(user.c).embs||[]).map(g=>g.n)`);
  const manual = async id => { await ev(`(()=>{location.hash='estoque';esMvGo(estS(user.c).it.find(y=>y.id==='${id}'),'in')})()`); await p.waitForTimeout(400) };
  await ev(`(()=>{const c=user.c,s=st(c),E=estS(c);E.inv=E.inv||{};E.inv.since=E.inv.last=Date.now();document.documentElement.classList.remove('invlock');s.pedD=[];cotS(c).forEach(Q=>delete Q.ped);
    E.it.push({id:'ta',n:'Refrigerante teste',cat:'Bebidas',u:'un',q:0,min:1,pr:3},{id:'tb',n:'Farinha teste',cat:'Estoque seco',u:'kg',q:0,min:1,pr:5},{id:'tc',n:'Copo teste',cat:'Descartáveis',u:'un',q:0,min:1,pr:.2},{id:'td',n:'Agua teste',cat:'Bebidas',u:'un',uc:'pacote',cf:6,q:0,min:1,pr:1});save(c);esV='';location.hash='estoque'})()`); await p.waitForTimeout(500);

  // cadastro geral, sem produto
  await p.evaluate(() => document.querySelector('#nav [data-esnav="embs"]').click()); await p.waitForTimeout(300);
  t('o menu do Estoque tem Embalagens', await p.locator('#nav [data-esnav="embs"]').count() === 1 && await p.innerText('#esB h1') === 'Embalagens');
  const cad = async (tp, q, u) => { await click(`.embpg [data-embtp="${tp}"]`); await p.fill('.embpg [data-embf="qt"]', q); await p.selectOption('.embpg [data-embf="u"]', u); await click('[data-embadd]') };
  await cad('Fardo', '12', 'un'); await cad('Fardo', '24', 'un'); await cad('Pacote', '10', 'kg'); await cad('Pacote', '5', 'kg');
  t('cadastra as quatro do pedido', J(await ger()) === '["Fardo com 12 unidades","Fardo com 24 unidades","Pacote com 10 kg","Pacote com 5 kg"]', await ger());
  await cad('Fardo', '12', 'un'); t('não repete a mesma', (await ger()).length === 4);
  await shot('1-embalagens'); await lado('Embalagens');

  // entrada manual
  await manual('ta'); await click('[data-embout]'); t('mostra as já cadastradas', await p.locator('.embdl [data-embg]').count() >= 4); await shot('2-outra-embalagem');
  await click('.embdl [data-embg="fardo com 24 unidades"]'); t('mesma unidade: converte sozinho e já escolhe', await p.locator('.embdl').count() === 0 && await p.locator('[data-esmvk][aria-checked=true]').innerText() === 'Fardo com 24 unidades');
  await p.fill('#esMq', '2'); await p.fill('#esMp', '60'); await shot('3-entrada-manual'); await click('.esmvp [data-esmv]'); let r = await it('ta');
  t('2 fardos com 24 a R$ 60 = 48 a R$ 2,50', r.q === 48 && r.pr === 2.5 && r.em === '2 × Fardo com 24 unidades', r);
  await manual('ta'); t('na próxima entrada ela já aparece', (await p.locator('[data-esmvk]').allInnerTexts()).includes('Fardo com 24 unidades'));
  await manual('tb'); await click('[data-embout]'); await click('.embdl [data-embg="pacote com 10 kg"]'); await p.fill('#esMq', '3'); await click('.esmvp [data-esmv]'); r = await it('tb'); t('3 pacotes com 10 kg = 30 kg', r.q === 30, r);
  // conversão feita à mão: pacote de 10 kg num item contado em unidade
  await manual('tc'); await click('[data-embout]'); await click('.embdl [data-embg="pacote com 10 kg"]'); t('unidade diferente: pede a conversão', await p.locator('.embdl [data-embf="f"]').isVisible());
  await click('.embdl [data-embsv]'); t('não salva sem a conversão', await p.locator('.embdl').count() === 1); await p.fill('.embdl [data-embf="f"]', '200'); await click('.embdl [data-embsv]'); await p.fill('#esMq', '1'); await click('.esmvp [data-esmv]'); r = await it('tc');
  t('usa e guarda a conversão feita à mão', r.q === 200 && J(r.emb) === '[{"n":"Pacote com 10 kg","f":200}]', r);
  // cria na hora
  await manual('tc'); await click('[data-embout]'); await click('.embdl [data-embtp="Caixa"]'); await p.fill('.embdl [data-embf="qt"]', '1.000'); await click('.embdl [data-embsv]'); r = await it('tc');
  t('embalagem criada na entrada fica no item e na lista geral', r.emb.length === 2 && r.emb[1].f === 1000 && (await ger()).length === 5, [r, await ger()]);
  await click('[data-embout]'); await p.keyboard.press('Escape'); t('Esc fecha', await p.locator('.embdl').count() === 0);

  // pedido, item por item
  await ev(`(()=>{const s=st(user.c);s.pedD=[{id:'dt',f:'Fornecedor teste',at:Date.now(),ent:pvT0(),t:60,L:[{id:'ta',n:'Refrigerante teste',q:24,p:2.5},{id:'td',n:'Agua teste',q:12,p:1}]}];save(user.c);pvRcvOpen('d:dt')})()`); await p.waitForTimeout(500);
  await click('[data-embrc="0"]'); t('já vem com a conta do pedido', await p.inputValue('.embdl [data-embf="qv"]') === '1' && await p.inputValue('.embdl [data-embf="pv"]') === '60'); await p.fill('.embdl [data-embf="qv"]', '3'); await p.fill('.embdl [data-embf="pv"]', '62,40'); await shot('4-receber-pedido');
  await click('.embdl [data-embok]'); t('preenche quantidade e preço na unidade do estoque', await p.inputValue('[data-cpq="0"]') === '72' && await p.inputValue('[data-cpp="0"]') === '2,6'); await shot('5-pedido-conferido'); await lado('Receber');
  await click('[data-embrc="1"]'); await click('.embdl [data-embok]'); await p.fill('[data-cpq="1"]', '13'); t('mudou a quantidade à mão: a embalagem sai do texto', /Veio em/.test(await p.innerText('[data-embrc="1"]')));
  await click('[data-pvok]'); r = await it('ta'); const r2 = await it('td'); t('dá entrada com a embalagem no histórico', r.q === 120 && r.mq === 72 && r.em === '3 × Fardo com 24 unidades' && r2.q === 13 && !r2.em, [r, r2]);

  // nota
  const xml = (u, q, v) => `<nfeProc><NFe><infNFe><ide><nNF>12</nNF></ide><emit><CNPJ>11111111000111</CNPJ><xNome>Fornecedor teste</xNome></emit><det nItem="1"><prod><cProd>9</cProd><xProd>REFRIGERANTE TESTE</xProd><uCom>${u}</uCom><qCom>${q}</qCom><vUnCom>${v}</vUnCom><vProd>${q * v}</vProd></prod></det></infNFe></NFe></nfeProc>`;
  const nota = async (u, q, v) => { await ev(`(()=>{const N=nfParse(${J(xml(u, q, v))});N.it.forEach(r=>Object.assign(r,nfGuess(estS(user.c),N.forn,r)));N.fsel='Fornecedor teste';esNF=N;esV='itens';esOpen=null;location.hash='estoque';estoque()})()`); await p.waitForTimeout(400) };
  await nota('FD', 2, 60); t('nota em fardo usa a conversão guardada', await p.inputValue('[data-nff="0"]') === '24', await p.inputValue('[data-nff="0"]'));
  await click('[data-embnf="0"]'); await click('.embdl [data-embnv]'); await click('.embdl [data-embg="fardo com 12 unidades"]'); t('troca a embalagem na nota', await p.inputValue('[data-nff="0"]') === '12' && /Fardo com 12/.test(await p.innerText('[data-embnf="0"]')));
  await p.locator('.esnf').scrollIntoViewIfNeeded(); await shot('6-nota'); await lado('Nota'); await click('[data-nfok]'); r = await it('ta'); t('dá entrada: 2 fardos com 12 = 24', r.mq === 24 && r.em === '2 × Fardo com 12 unidades', r);
  await ev(`(()=>{estS(user.c).nfm={}})()`); await nota('CX', 1, 90); await p.fill('[data-nff="0"]', '30'); await p.locator('[data-nff="0"]').blur(); await click('[data-nfok]'); r = await it('ta');
  t('conversão digitada na nota vira embalagem do item', r.mq === 30 && r.emb.some(o => o.n === 'Caixa com 30 unidades' && o.f === 30), r);

  // trocar a unidade de contagem
  await ev(`(()=>{const x=estS(user.c).it.find(y=>y.id==='tb');eChU(x,'g')})()`); r = await it('tb'); t('kg para g converte a embalagem', r.emb[0].f === 10000, r.emb);
  // a medida do pedido da cotação não muda sozinha
  t('embalagem extra não troca a medida do pedido', await ev(`coMu(user.c,{},{x:{k:'e:ta',b:'un',q:24},best:{v:{}}}).u`) === 'un');

  // remover com Desfazer
  await ev(`(()=>{esV='embs';estoque()})()`); await p.waitForTimeout(300); await p.locator('.embgl details').first().evaluate(e => e.open = true); await click('[data-embdel="fardo com 24 unidades"]');
  t('remove da lista e do item', !(await ger()).includes('Fardo com 24 unidades') && !(await it('ta')).emb.some(o => /24/.test(o.n))); await click('.undot button'); t('Desfazer volta tudo', (await ger()).includes('Fardo com 24 unidades') && (await it('ta')).emb.some(o => /24/.test(o.n)));
  // tela do item
  await ev(`(()=>{esOpen='ta';esV='item';esMoreO=true;esMvOpen=false;estoque()})()`); await p.waitForTimeout(300); await click('[data-embit]'); await click('.embdl [data-embtp="Saco"]'); await p.fill('.embdl [data-embf="qt"]', '6'); await click('.embdl [data-embsv]'); t('adiciona pela tela do item', (await it('ta')).emb.some(o => o.n === 'Saco com 6 unidades'));

  // link de quem recebe
  const url = await ev(`(()=>{const c=user.c,s=st(c);s.pedD=[{id:'dl',f:'Fornecedor teste',at:Date.now(),ent:pvT0(),t:60,L:[{id:'ta',n:'Refrigerante teste',q:24,p:2.5}]}];const r=recSrc(c,'d:dl'),k=recMk(c,r,{n:'Davi',tel:'',d:pvT0(),h:'',obs:''});save(c);return '#rec/'+c.cnpj+'-'+k})()`);
  await ev(`location.hash=${J(url)}`); await p.waitForTimeout(700); await click('[data-rvvia="item"]'); await click('[data-rvemb="0"]');
  t('link: mostra as embalagens do item', (await p.locator('.embdl [data-embk]').allInnerTexts()).includes('Fardo com 24 unidades')); await click('.embdl [data-embnv]'); await click('.embdl [data-embtp="Fardo"]'); await p.fill('.embdl [data-embf="qt"]', '8'); await shot('7-link-de-quem-recebe'); await click('.embdl [data-embsv]');
  await p.fill('.embdl [data-embf="qv"]', '3'); await p.fill('.embdl [data-embf="pv"]', '20'); await click('.embdl [data-embok]'); t('link: preenche na unidade do estoque', await p.inputValue('[data-rvq="0"]') === '24' && await p.inputValue('[data-rvp="0"]') === '2,5');
  await click('[data-rvfr="0"]'); await click('[data-rvsend]'); await p.waitForTimeout(400); await ev(`(()=>{location.hash='estoque';recSyncAt=0;return recEnvSync(user.c)})()`); await p.waitForTimeout(500); r = await it('ta');
  t('link: entrada, histórico e embalagem nova guardada', r.mq === 24 && r.em === '3 × Fardo com 8 unidades' && r.emb.some(o => o.n === 'Fardo com 8 unidades' && o.f === 8), r);
  t('sem erro de JavaScript', !erros.length, erros); await ctx.close();
}
(async () => {
  const b = await chromium.launch(), L = process.env.W ? [+process.env.W] : [390, 1280];
  await Promise.all(L.map(W => roda(b, W).catch(e => { bad++; console.error('FALHA ' + W, e.message) })));
  await b.close(); console.log(bad ? bad + ' falha(s)' : 'TUDO OK'); process.exit(bad ? 1 : 0);
})();
