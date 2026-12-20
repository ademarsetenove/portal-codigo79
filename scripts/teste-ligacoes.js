/* Teste de ponta a ponta das ligações entre as páginas (18/12, pedido do Ademar: "lança numa página e não reflete na outra").
   Como rodar: na pasta do projeto, `python3 -m http.server 8079` e, em outro terminal, `node scripts/teste-ligacoes.js`.
   Usa o protótipo (dados só no navegador, não toca no banco) e clica nos botões de verdade da tela, no tamanho de celular.
   Prova:
   1. Funcionário conta pelo link do inventário e o estoque muda (com quem contou, dia e hora), no estoque, na contagem e no "Preciso comprar".
   1b. Colaborador logado (Estoquista) conta um grupo e o estoque do dono muda, com o nome dele.
   2. Pedido para hoje aparece em "Chega hoje"; recebido, sai de "para receber", entra no estoque e em "Pedidos recebidos" com quem recebeu.
   3. Venda do dia aparece igual no Início, no Faturamento e na DRE.
   4. Preço do insumo alterado muda a ficha técnica (custo e CMV), sem precisar abrir as fichas antes.
   5. Links e cartões: nenhum leva a uma tela fechada sem explicar.
   Prints opcionais: SHOTS=/pasta node scripts/teste-ligacoes.js */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html';
const SHOTS = process.env.SHOTS || '';
const CNPJ = '59139633000128';

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: SHOTS ? 2 : 1 });
  await ctx.route(/wa\.me|whatsapp/, r => r.abort());
  const erros = [];
  const abre = async () => {
    const p = await ctx.newPage();
    p.on('pageerror', e => erros.push(e.message));
    p.on('dialog', d => d.dismiss());
    await p.route(/index\.html/, async r => { const res = await r.fetch(); let t = await res.text(); t = t.replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: t }); });
    return p;
  };
  const p = await abre();
  await p.goto(URL + '#entrar');
  await p.waitForFunction(() => window.__ev);
  await p.fill('#cnpj', CNPJ); await p.fill('#senha', 'Ademar'); await p.click('#fLogin button[type=submit]'); await p.waitForTimeout(1200);
  const ev = (s, pg = p) => pg.evaluate(s => window.__ev(s), s);
  const shot = async (n, pg = p) => { if (SHOTS) await pg.screenshot({ path: `${SHOTS}/${n}.png` }); };
  const click = async (sel, pg = p) => { await pg.evaluate(s => { const e = document.querySelector(s); if (!e) throw new Error('não achei ' + s); e.scrollIntoView({ block: 'center' }); e.click() }, sel); await pg.waitForTimeout(300); };
  const val = async (sel, v, pg = p) => { await pg.evaluate(([s, v]) => { const i = document.querySelector(s); if (!i) throw new Error('não achei ' + s); i.value = String(v); i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })) }, [sel, v]); await pg.waitForTimeout(120); };
  const txt = (sel, pg = p) => pg.evaluate(s => (document.querySelector(s) || {}).innerText || '', sel);
  const R = {}, ok = [], falhou = [];
  const t = (nome, cond, info) => { (cond ? ok : falhou).push(nome + (cond || info === undefined ? '' : '  → ' + JSON.stringify(info))) };

  // restaurante de teste: carne e pão no estoque, ficha do Burger com os dois, um grupo de contagem
  await ev(`(()=>{const c=user.c,s=st(c),E=estS(c);E.inv=E.inv||{};E.inv.since=Date.now();E.inv.last=Date.now();
    E.it=E.it.filter(x=>!/^t(carne|pao)$/.test(x.id));
    E.it.push({id:'tcarne',n:'Carne teste',cat:'Estoque frio',u:'kg',q:10,pr:40,pm:40,min:8,f:'Frigorífico Teste'},{id:'tpao',n:'Pão teste',cat:'Estoque seco',u:'un',q:50,pr:1.5,pm:1.5,min:20,f:'Padaria Teste'});
    E.grp=(E.grp||[]).filter(g=>g.id!=='gteste');E.grp.unshift({id:'gteste',n:'Grupo teste',fr:'dia',resp:'Maria',it:['tcarne','tpao']});
    s.pratos=(s.pratos||[]).filter(p=>p.n!=='Burger teste');s.pratos.push({n:'Burger teste',p:30,ing:[['Carne teste','kg',.15,40],['Pão teste','un',1,1.5]]});
    s.invL={on:true,tok:'tok123',at:Date.now()};save(c);location.hash='inicio'})()`);
  await p.waitForTimeout(500);

  /* ---------- 1. funcionário pelo link do inventário ---------- */
  const f = await abre();
  await f.goto(URL + '#inv/' + CNPJ + '-tok123'); await f.waitForFunction(() => window.__ev); await f.waitForTimeout(800);
  await f.fill('#ivN', 'Davi'); await f.evaluate(() => document.querySelector('#ivF button').click()); await f.waitForTimeout(300);
  // conta tudo: carne 6 kg, pão 45, o resto igual a 0
  for (let g = 0; g < 40; g++) {
    const ids = await f.evaluate(() => [...document.querySelectorAll('[data-ivq]')].map(i => i.dataset.ivq));
    for (const id of ids) await val(`[data-ivq="${id}"]`, id === 'tcarne' ? 6 : id === 'tpao' ? 45 : 0, f);
    const nx = await f.evaluate(() => { const b = document.querySelector('.esinvn [data-ivg]:not(.ghost)'); if (b) { b.click(); return 1 } return 0 });
    await f.waitForTimeout(150); if (!nx) break;
  }
  await shot('1-funcionario-link', f);
  await click('[data-ivsend]', f); await f.waitForTimeout(500);
  R.linkOk = await txt('#ivV', f);
  t('1. o funcionário consegue mandar o inventário pelo link', /Inventário mandado/.test(R.linkOk), R.linkOk.slice(0, 120));
  await f.close();
  // o dono (ou gerente) que estiver com o portal aberto recebe sozinho, sem sair e entrar
  await ev(`invSyncAt=0;invEnvSync(user.c)`); await p.waitForTimeout(800);
  R.carne = await ev(`(()=>{const E=estS(user.c),x=E.it.find(y=>y.id==='tcarne'),m=E.mov.filter(m=>m.id==='tcarne'&&m.t==='cnt').pop(),k=E.cont[E.cont.length-1];return {q:x.q,qs:+eQs(x).toFixed(2),quem:m&&m.quem,at:m&&m.at,r:k&&k.r,need:eNeed(x)}})()`);
  t('1. contagem do link entra no estoque (carne 10 → 6 kg)', R.carne.q === 6 && R.carne.qs === 6, R.carne);
  t('1. guarda quem contou, dia e hora', R.carne.quem === 'Davi' && R.carne.r === 'Davi' && Math.abs(Date.now() - R.carne.at) < 120000, R.carne);
  t('1. "Preciso comprar" já usa o número novo (mínimo 8, tem 6)', R.carne.need > 0, R.carne);
  await ev(`location.hash='estoque'`); await p.waitForTimeout(300);
  await ev(`esV='itens';esQ='Carne teste';estoque()`); await p.waitForTimeout(300);
  R.lista = await p.evaluate(() => document.querySelector('#v-estoque').innerText);
  t('1. Lista de itens mostra 6 kg da carne', /Carne teste[\s\S]{0,200}6\s*kg/i.test(R.lista), R.lista.slice(0,400));
  await ev(`esV='cnt';esCnt=null;estoque()`); await p.waitForTimeout(300);
  R.hist = await txt('#esB');
  t('1. Contagem mostra no histórico quem contou e a hora', /às \d\d:\d\d[^\n]*Davi/.test(R.hist), (R.hist.match(/.*Davi.*/) || [''])[0]);
  await shot('1b-contagem-historico');
  // aplicar de novo não pode contar duas vezes
  await ev(`invSyncAt=0;invEnvSync(user.c)`); await p.waitForTimeout(300);
  R.cnts = await ev(`estS(user.c).mov.filter(m=>m.id==='tcarne'&&m.t==='cnt').length`);
  t('1. o mesmo envio não entra duas vezes', R.cnts === 1, R.cnts);

  /* ---------- 1b. colaborador logado conta um grupo ---------- */
  await ev(`(()=>{const c=user.c;window.__dono=user;user={c,ger:{id:'gt',nome:'Joana Estoque',cg:'estoquista',perms:['estoque','desp'],pv:1,pk2:1,pk3:1,pk4:1}};location.hash='estoque';route()})()`);
  await p.waitForTimeout(400);
  await ev(`esV='cnt';esCnt=null;estoque()`); await p.waitForTimeout(300);
  R.gerG = await p.evaluate(() => !!document.querySelector('[data-escg="gteste"],[data-esgo="gteste"],[data-escgo="gteste"]'));
  await ev(`esCntG='gteste';esCnt={};estoque()`); await p.waitForTimeout(300);
  await shot('1c-colaborador-contando');
  const qs = [];
  for (let k = 0; k < 6; k++) { // no celular aparece um item por vez: conta e vai para o próximo
    const id = await p.evaluate(feitos => { const i = [...document.querySelectorAll('[data-escq]')].find(i => !feitos.includes(i.dataset.escq)); return i && i.dataset.escq }, qs);
    if (!id) { const nx = await p.evaluate(() => { const b = [...document.querySelectorAll('[data-escc]')].find(b => b.getAttribute('aria-pressed') !== 'true' && !/(\d+)\/\1/.test(b.innerText)); if (b) { b.click(); return 1 } return 0 }); if (!nx) break; await p.waitForTimeout(200); continue }
    qs.push(id); await val(`[data-escq="${id}"]`, id === 'tpao' ? 40 : id === 'tcarne' ? 6 : 0);
  }
  await click('[data-escsv]');
  await ev(`user=window.__dono;location.hash='estoque';route()`); await p.waitForTimeout(300);
  R.pao = await ev(`(()=>{const E=estS(user.c),x=E.it.find(y=>y.id==='tpao'),m=E.mov.filter(m=>m.id==='tpao'&&m.t==='cnt').pop(),k=E.cont[E.cont.length-1];return {q:x.q,quem:m&&m.quem,r:k&&k.r}})()`);
  t('1b. colaborador conta o grupo e o estoque do dono muda (pão 45 → 40)', R.pao.q === 40, R.pao);
  t('1b. a contagem fica com o nome de quem contou (não o responsável do grupo)', R.pao.quem === 'Joana Estoque' && R.pao.r === 'Joana Estoque', R.pao);

  /* ---------- 2. pedido para hoje → Chega hoje → recebido → estoque ---------- */
  await ev(`(()=>{const c=user.c,s=st(c);s.pedD=(s.pedD||[]).filter(p=>p.id!=='pdteste');s.pedD.push({id:'pdteste',f:'Frigorífico Teste',at:Date.now()-3600e3,ent:pvT0(),eh:'',t:230,L:[{id:'tcarne',n:'Carne teste',q:5,p:40},{id:'tpao',n:'Pão teste',q:20,p:1.5}]});save(c);location.hash='compras';route()})()`);
  await p.waitForTimeout(300);
  const sem = async k => { await ev(`(()=>{esCnt=null;esV='comprar';pvTab='${k}';pvMan=null;pvEd=null;pvChg=null;if(location.hash!=='#estoque')location.hash='estoque';else{nav();estoque()}})()`); await p.waitForTimeout(500) };
  await sem('receber');
  R.rec = await p.evaluate(() => document.querySelector('.view.on').innerText);
  t('2. pedido para hoje aparece em "Chega hoje"', /Chega hoje[\s\S]{0,400}Frigorífico Teste/.test(R.rec), R.rec.slice(0, 300));
  await shot('2a-chega-hoje');
  await click('[data-pvrcv="d:pdteste"]').catch(async () => { const k = await p.evaluate(() => (document.querySelector('[data-pvrcv]') || {}).dataset?.pvrcv); await click(`[data-pvrcv="${k}"]`) });
  await click('[data-pvchg="pdteste"]');
  await val('[data-cpq="0"]', 5); await val('[data-cpp="0"]', 48); await val('[data-cpq="1"]', 0);
  await shot('2b-conferindo');
  await click('[data-pvok="pdteste"]');
  await p.waitForTimeout(500);
  R.rcv = await ev(`(()=>{const c=user.c,E=estS(c),x=E.it.find(y=>y.id==='tcarne'),m=E.mov.filter(m=>m.id==='tcarne'&&m.t==='in').pop(),pd=(st(c).pedD||[]).find(p=>p.id==='pdteste');return {q:x.q,pm:+eP(x).toFixed(2),quem:m&&m.quem,pend:cpPend(c).some(r=>r.pd&&r.pd.id==='pdteste'),resto:cpPend(c).filter(r=>r.pd&&r.pd.resto==='pdteste').map(r=>r.pd.L.map(o=>o.n+' '+o.q).join(',')),okl:pvOkL(c).some(z=>z.pd.id==='pdteste'),por:pd&&pd.chg&&pd.chg.por}})()`);
  t('2. compra recebida entra no estoque (carne 6 + 5 = 11 kg)', R.rcv.q === 11, R.rcv);
  t('2. o pedido sai de "Pedidos para receber" e vai para "Pedidos recebidos"', !R.rcv.pend && R.rcv.okl, R.rcv);
  t('2. item que não chegou (pão, digitado 0) continua esperando em Pedidos para receber', R.rcv.resto.length === 1 && R.rcv.resto[0] === 'Pão teste 20', R.rcv);
  t('2. guarda quem recebeu', R.rcv.por === 'Ademar' || R.rcv.por === 'Dono' || !!R.rcv.quem, R.rcv);
  await sem('ok');
  R.okTxt = await p.evaluate(() => document.querySelector('.view.on').innerText);
  t('2. "Pedidos recebidos" mostra quem recebeu', /Frigorífico Teste[\s\S]{0,300}Quem recebeu/.test(R.okTxt), R.okTxt.slice(0, 300));
  await shot('2c-recebidos');

  /* ---------- 4. preço do insumo muda a ficha (sem abrir Fichas antes) ---------- */
  // custo médio da carne depois da compra: (6×40 + 5×48) / 11 = 43,64 → ficha: 0,15 kg × 43,64 = 6,55 + pão 1,50 = 8,05
  await ev(`location.hash='inicio';route()`); await p.waitForTimeout(300);
  R.fc = await ev(`(()=>{const P=st(user.c).pratos.find(p=>p.n==='Burger teste'),g=P.ing.find(g=>g[0]==='Carne teste');return {g3:+(+g[3]).toFixed(2),custo:+P.ing.reduce((a,g)=>a+g[2]*g[3],0).toFixed(2)}})()`);
  t('4. a ficha usa o custo novo da carne do estoque (R$ 43,64/kg)', Math.abs(R.fc.g3 - 43.64) < 0.02, R.fc);
  t('4. custo do Burger passa de R$ 7,50 para R$ 8,05', Math.abs(R.fc.custo - 8.05) < 0.02, R.fc);
  // agora o dono muda o preço direto no item do estoque
  await ev(`(()=>{const E=estS(user.c),x=E.it.find(y=>y.id==='tcarne');x.pr=70;x.pm=70;save(user.c);location.hash='fichas';route()})()`); await p.waitForTimeout(400);
  R.fc2 = await ev(`(()=>{const P=st(user.c).pratos.find(p=>p.n==='Burger teste');return +P.ing.reduce((a,g)=>a+g[2]*g[3],0).toFixed(2)})()`);
  t('4. preço do item mudou para R$ 70/kg: custo do Burger = 0,15 × 70 + 1,50 = R$ 12,00', Math.abs(R.fc2 - 12) < 0.02, R.fc2);
  R.fichaTela = await p.evaluate(() => document.querySelector('#v-fichas').innerText);
  t('4. a tela de Fichas mostra o CMV novo (R$ 12,00 de R$ 30,00 = 40,0%)', /Burger teste[\s\S]{0,60}40,0%/.test(R.fichaTela), R.fichaTela.slice(R.fichaTela.indexOf('Burger teste'), R.fichaTela.indexOf('Burger teste') + 200));
  t('4. menu Fichas técnicas abre as fichas (produtos), não os insumos', /Burger teste/.test(R.fichaTela), R.fichaTela.slice(0, 160));
  await shot('4-ficha-custo-novo');

  /* ---------- 3. venda do dia igual em Início, Faturamento e DRE ---------- */
  // 3 pedidos de ontem (R$ 50 + R$ 70,50 + R$ 30) e 1 cancelado (R$ 999, não conta) → R$ 150,50 nas três telas
  R.v = await ev(`(()=>{const c=user.c,o=new Date(Date.now()-864e5);o.setHours(20,0,0,0);const d=iso(o),at=o.toISOString();
    const R=[{id:'v1',criado_em:at,total:50,status:'concluded',canal:'Delivery',tipo:'delivery',loja:'p'},{id:'v2',criado_em:at,total:70.5,status:'concluded',canal:'Marketplace',tipo:'delivery',loja:'p'},{id:'v3',criado_em:at,total:30,status:'concluded',canal:'Mesa',tipo:'mesa',loja:'p'},{id:'v4',criado_em:at,total:999,status:'canceled',canal:'Delivery',tipo:'delivery',loja:'p'}];
    c.vrows=R;c._vsig=null;vendasApply(c,R);const ini=fdData(c,d).v,dre=fzDre(c,fzKey(0)).fat;return {d,ini,dre,mesmoMes:d.slice(0,7)===iso(new Date()).slice(0,7)}})()`);
  t('3. Início (resumo de ontem) mostra R$ 150,50, sem o cancelado', Math.abs(R.v.ini - 150.5) < 0.01, R.v);
  if (R.v.mesmoMes) t('3. DRE do mês usa a mesma venda (R$ 150,50)', Math.abs(R.v.dre - 150.5) < 0.01, R.v);
  await ev(`location.hash='faturamento';route()`); await p.waitForTimeout(500);
  R.fat = await p.evaluate(() => document.querySelector('#v-faturamento').innerText);
  t('3. Faturamento mostra R$ 150,50 (R$ 151 arredondado)', /(Vendido no mês|Vendas sem cupom do iFood)\s*R\$ (150,50|151)\b/.test(R.fat), R.fat.slice(200, 700));
  await ev(`location.hash='inicio';route()`); await p.waitForTimeout(600);
  R.iniTxt = await p.evaluate(() => document.querySelector('#v-inicio').innerText);
  const tk = x => (x.match(/Ticket médio\s*R\$ ([\d.,]+)/) || [])[1];
  t('3. ticket médio igual no Início e no Faturamento (R$ 150,50 ÷ 3 = R$ 50,17)', tk(R.iniTxt) === '50,17' && tk(R.fat) === '50,17', { inicio: tk(R.iniTxt), faturamento: tk(R.fat) });
  const pv = x => (x.match(/Previsão do mês\s*R\$ ([\d.,]+)/) || x.match(/R\$ ([\d.,]+) \(faturamento previsto/) || [])[1];
  await ev(`location.hash='financeiro';route()`); await p.waitForTimeout(500);
  R.dreTxt = await p.evaluate(() => (document.querySelector('.view.on') || {}).innerText || '');
  if (R.v.mesmoMes) t('3. a tela Financeiro e DRE mostra R$ 150,50 no faturamento do mês', /Faturamento até hoje\s*R\$ (150,50|151)\b/.test(R.dreTxt), R.dreTxt.slice(0, 400));
  t('3. previsão do mês igual no Faturamento e no Financeiro', pv(R.fat) && pv(R.fat) === pv(R.dreTxt), { faturamento: pv(R.fat), financeiro: pv(R.dreTxt) });
  await shot('3-dre');

  /* ---------- 5. links e cartões ---------- */
  await ev(`verMent=1;location.hash='inicio';route()`); await p.waitForTimeout(500);
  R.lk = await ev(`(()=>{const v=document.querySelector('#v-inicio');return [...v.querySelectorAll('a[href^="#"]')].filter(a=>a.offsetParent).map(a=>a.getAttribute('href').slice(1)).filter(h=>h&&!h.includes('/')&&!rtAbre(h))})()`).catch(e => ['erro: ' + e.message.split('\n')[0]]);
  t('5. mentorado: nenhum cartão do Início leva a uma tela fechada (Financeiro em breve, Acesso da equipe)', R.lk.length === 0, R.lk);
  R.nv = await ev(`nivel(user.c).R.map(r=>r[4])`);
  t('5. nível de dono não cobra o que está em breve', !R.nv.includes('financeiro'), R.nv);
  await ev(`verMent=0;route()`);

  if (erros.length) falhou.push('erros na página: ' + [...new Set(erros)].join(' | '));
  ok.forEach(n => console.log('OK     ' + n)); falhou.forEach(n => console.log('FALHOU ' + n));
  process.exitCode = falhou.length ? 1 : 0;
  await b.close();
})();
