/* Teste da página do fornecedor (21/12): cadastro novo, reenvio com "Está tudo igual" e link antigo, no celular e no computador.
   O servidor de mentira marca 2 itens como preço fora do normal; o fornecedor precisa ver o amarelo, conferir e conseguir enviar.
   Rodar: python3 -m http.server 8079 (na pasta do repositório) e NODE_PATH=$(npm root -g) node scripts/teste-fornecedor.js */
const { chromium } = require('playwright');
const base='http://127.0.0.1:8079/';
const Q={t:"Cotação teste",at:Date.now()-3600e3,id:"qtst",lim:Date.now()+2*864e5,sq:true,ent:{d:new Date(Date.now()+2*864e5).toISOString().slice(0,10),p:"Tarde",ds:[],h1:"15:00",h2:"18:00"},
 it:[["e:1","Abacaxi","un"],["e:2","Cebola branca","kg"],["e:3","Bacon fatiado 1kg","un"],["e:4","Papel toalha","un"],["e:5","Tomate","kg"]].map(([k,n,b])=>({k,n,b,q:0,cat:'Itens'}))};
Q.it[3].pk={uc:'fardo',cf:12,ex:1};Q.it[1].pk={uc:'kg',cf:1};Q.it[2].pk={uc:'un',cf:1};/* 22/12: medida pronta em todo item do estoque; o abacaxi fica sem, como item que não é do estoque */ // 21/12: papel toalha comprado em fardo de 12 (vem do cadastro do estoque, pelo servidor)
const PRE={f:{n:'BL distribuidora ltda',v:'Joao',tel:'83999998888',cnpj:'13639085000102'},pz:['Pix'],it:{'e:1':{ok:1,u:'un',pr:5.5,ent:Q.ent.d},'e:2':{ok:1,u:'kg',pr:4.2,ent:Q.ent.d},'e:3':{ok:1,u:'un',pr:39.9,pe:1,ent:Q.ent.d},'e:4':{ok:1,u:'un',pr:45,ent:Q.ent.d},'e:5':{ok:0}}};
const FLAG=['e:3','e:4']; // servidor acha estes fora do normal
let fails=0;const ok=(c,m)=>{console.log((c?'OK   ':'FALHA ')+m);if(!c)fails++};
(async()=>{const b=await chromium.launch();
for(const vp of [{width:390,height:844,m:1},{width:1366,height:800}]){
 for(const cen of ['novo','reenvio-igual','reenvio-link-antigo']){
  const ctx=await b.newContext({viewport:{width:vp.width,height:vp.height},isMobile:!!vp.m,hasTouch:!!vp.m});
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r=>r.fulfill({status:200,contentType:'application/json',body:'{}'}));
  const posts=[];
  await ctx.route(/functions\/v1\/cotacao-publica/, async r=>{const q=r.request();const H={'access-control-allow-origin':'*','access-control-allow-headers':'*'};
   if(q.method()==='OPTIONS')return r.fulfill({status:200,headers:H,body:'ok'});
   if(q.method()==='POST'){const B=JSON.parse(q.postData());posts.push(B);const cf=FLAG.filter(k=>{const z=B.r.it[k];return z&&z.ok===1&&z.pr>0&&!z.cf});return r.fulfill({status:200,headers:H,contentType:'application/json',body:JSON.stringify({ok:true,cf})})}
   return r.fulfill({status:200,headers:H,contentType:'application/json',body:JSON.stringify({pre:/[?&]r=/.test(q.url())?PRE:null,cli:{nome:'Burgueria Sete Nove',cid:'Campina Grande'},q:Q})})});
  const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
  const tag=`${vp.width} ${cen}:`;
  const url=cen==='novo'?base+'fornecedor.html#forn/59139633000128-qtst':cen==='reenvio-igual'?base+'fornecedor.html#forn/59139633000128-qtst/p/AbCd1234':base+'index.html#forn/59139633000128-qtst/p/AbCd1234';
  await p.goto(url);await p.waitForTimeout(1500);
  const click=async sel=>{const el=p.locator(sel).first();await el.scrollIntoViewIfNeeded();await el.click()};
  if(cen==='novo'){
   await p.fill('#fvN','BL distribuidora ltda');await p.fill('#fvV','Joao');await p.fill('#fvT','83999998888');await p.fill('#fvC','13639085000102');
   await click('#fvReg button[type=submit], #fvReg .btn');await p.waitForTimeout(800);
   for(const [k,pr] of [['e:1','5,50'],['e:2','4,20'],['e:3','39,90'],['e:4','45,00']]){
     await click(`[data-fvi="${k}"] [data-fvok="1"]`);await p.waitForTimeout(250);
     await p.fill(`[data-fvi="${k}"] [data-f="pr"]`,pr);
     if(await p.locator(`[data-fvi="${k}"] [data-f="pe"]`).count())await p.fill(`[data-fvi="${k}"] [data-f="pe"]`,'1');
     const se=p.locator(`[data-fvi="${k}"] [data-f="ent"]`);if(await se.count()){const v=await se.locator('option').nth(1).getAttribute('value');await se.selectOption(v)}
   }
   await click('[data-fvi="e:5"] [data-fvok="0"]');
   const pz=p.locator('.fvpz input[type=checkbox]').first();await pz.scrollIntoViewIfNeeded();await pz.check();
  } else {
   ok(await p.locator('[data-fvpreall]').count()===1,tag+' mostra "Está tudo igual"');
   await click('[data-fvpreall]');await p.waitForTimeout(400);
   const t4=await p.locator('[data-fvi="e:4"]').innerText();
   ok(/fardo com 12 unidades/.test(t4)&&/Da última vez você mandou R\$\s?45,00 por unidade/.test(t4),tag+' papel toalha da última vez em unidade volta para o preço do fardo');
   await click('[data-fvsend]');await p.waitForTimeout(500);
   ok(posts.every(b=>!b.r.sent),tag+' não envia sem o preço do fardo');
   await p.fill('[data-fvi="e:4"] [data-f="pr"]','45,00');
  }
  {const t4=await p.locator('[data-fvi="e:4"]').innerText();const sel=await p.locator('[data-fvi="e:4"] [data-f="u"]').count();
   ok(/Qual o preço de 1 fardo com 12 unidades\?/.test(t4)&&sel===0,tag+' papel toalha travado em fardo de 12 (sem escolher a unidade)');}
  await click('[data-fvsend]');await p.waitForTimeout(1200);
  const vis=await p.evaluate(()=>[...document.querySelectorAll('#fornV [data-fvi] [data-fvck]')].filter(e=>!e.hidden&&e.offsetParent).map(e=>e.dataset.fvck));
  ok(vis.length===2,tag+' os 2 itens a conferir aparecem em amarelo no próprio item ('+vis.join(',')+')');
  const all=await p.evaluate(()=>{const b=document.getElementById('fvCkAll');return b&&!b.hidden?b.innerText:''});
  ok(/Bacon/.test(all)&&/Papel/.test(all),tag+' lista junto do Enviar com os nomes');
  // confere um pelo item e o outro pela lista
  await click(`[data-fvi="${vis[0]||'e:3'}"] [data-fvcf]`);await p.waitForTimeout(300);
  const all2=await p.evaluate(()=>{const b=document.getElementById('fvCkAll');return b&&!b.hidden?b.innerText:''});
  ok(all2&&!all2.includes('Bacon')||!all2.includes('Papel'),tag+' a lista diminui depois de conferir um');
  if(all2){await click('[data-fvcfall]');await p.waitForTimeout(300)}
  await click('[data-fvsend]');await p.waitForTimeout(1500);
  const last=posts.at(-1);
  ok(last&&last.r.sent===1,tag+' cotação enviada (sent=1) depois de conferir');
  ok(last&&last.r.it['e:3'].cf===1&&last.r.it['e:4'].cf===1,tag+' os dois itens vão com "conferido"');
  ok(last&&last.r.it['e:4'].u==='fardo'&&last.r.it['e:4'].qv===12,tag+' papel toalha vai como fardo de 12');
  ok(errs.length===0,tag+' sem erro na página '+errs.join(' | '));
  await p.screenshot({path:`/tmp/t/vr-${vp.width}-${cen}.png`});
  await ctx.close();
 }}
 console.log(fails?`${fails} FALHAS`:'TUDO OK');await b.close()})();
