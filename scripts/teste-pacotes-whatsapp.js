/* Teste e prints dos pacotes de mensagens do WhatsApp (19/12). Rodar: python3 -m http.server 8079 e node scripts/teste-pacotes-whatsapp.js (prints em /home/user/work/shots). */
const { chromium } = require('playwright');
const SH='/home/user/work/shots';
(async()=>{const b=await chromium.launch();
 for (const [nm,vp] of [['celular',{width:390,height:844,isMobile:true,hasTouch:true}],['computador',{width:1366,height:900}]]){
 const ctx=await b.newContext({viewport:{width:vp.width,height:vp.height},isMobile:!!vp.isMobile,hasTouch:!!vp.hasTouch,deviceScaleFactor:2});
 const p=await ctx.newPage();const erros=[];p.on('pageerror',e=>erros.push(e.message));
 await p.route(/index\.html/,async r=>{const res=await r.fetch();let t=await res.text();t=t.replace('<script>\n{\nconst $=','<script>\n{\nwindow.__ev=s=>eval(s);const $=');await r.fulfill({response:res,body:t})});
 await p.goto('http://127.0.0.1:8079/index.html#entrar');await p.waitForFunction(()=>window.__ev);
 await p.fill('#cnpj','59139633000128');await p.fill('#senha','Ademar');await p.click('#fLogin button[type=submit]');await p.waitForTimeout(1200);
 const ev=s=>p.evaluate(s=>window.__ev(s),s);const fecha=async()=>{await p.evaluate(()=>{document.querySelectorAll('[role=dialog],[aria-modal=true]').forEach(d=>{const x=(d.closest('.ov,.ovl,.modal,.mbg')||d);x.remove()})});await p.keyboard.press('Escape').catch(()=>{});await p.waitForTimeout(200)};
 // dono de um cliente de teste com 500 compradas e 455 usadas
 await ev(`(()=>{const c=user.c,s=st(c);s.waUso=455;s.waSem=70;save(c);const c2=CLIENTES[0],s2=st(c2);s2.waUso=980;s2.waSem=120;const o=consS();o.wpk={cfg:{isentos:[]},cred:[{id:'c0',cnpj:wpDg(c2),mensagens:1000,valor:80,pago_em:'2026-12-01',criado_em:'2026-12-01T12:00:00Z',desfeito_em:null},{id:'c1',cnpj:wpDg(c),mensagens:500,valor:40,pago_em:'2026-12-08',criado_em:'2026-12-08T12:00:00Z',desfeito_em:null}]};consSave();wpCfg=null;location.hash='empresa';setTimeout(()=>location.hash='inicio',300)})()`);
 await p.waitForTimeout(900);
 await p.evaluate(()=>document.querySelector('#iWa')?.scrollIntoView({block:'center'}));await p.waitForTimeout(300);
 await fecha();await p.screenshot({path:`${SH}/1-inicio-aviso-${nm}.png`});
 console.log(nm,'iWa:',await p.evaluate(()=>document.querySelector('#iWa')?.innerText));
 await ev(`location.hash='whats'`);await p.waitForTimeout(900);
 await p.evaluate(()=>{const b=document.querySelector('[data-wpbuy="1"]');b&&b.click()});await p.waitForTimeout(500);
 await p.evaluate(()=>document.querySelector('#wpB')?.scrollIntoView({block:'start'}));await p.waitForTimeout(300);
 await fecha();await p.screenshot({path:`${SH}/2-saldo-comprar-${nm}.png`});
 console.log(nm,'wpB:',(await p.evaluate(()=>document.querySelector('#wpB')?.innerText||'')).slice(0,400));
 // saldo zerado
 await ev(`(()=>{const s=st(user.c);s.waUso=500;LS.set('c79-wpav-'+wpDg(user.c),0);save(user.c);location.hash='empresa';setTimeout(()=>location.hash='inicio',300)})()`);await p.waitForTimeout(1200);
 await p.evaluate(()=>document.querySelector('#iWa')?.scrollIntoView({block:'center'}));await p.waitForTimeout(300);
 await fecha();await p.screenshot({path:`${SH}/3-inicio-acabou-${nm}.png`});
 // consultor
 await ev(`(()=>{user.cons=true;user.c=null;BSV.push('bsfin');location.hash='bsfin'})()`);await p.waitForTimeout(1000);
 await p.evaluate(()=>{const b=document.querySelector('[data-gcv="wa"]');b&&b.click()});await p.waitForTimeout(800);
 await p.evaluate(()=>{const b=document.querySelector('[data-wppay]');b&&b.click()});await p.waitForTimeout(500);
 await fecha();await p.screenshot({path:`${SH}/4-backstage-whatsapp-${nm}.png`,fullPage:nm==='computador'});
 console.log(nm,'bgB:',(await p.evaluate(()=>document.querySelector('#bgB')?.innerText||'')).slice(0,900));
 await p.evaluate(()=>{const b=document.querySelector('[data-wpsv]');b&&b.click()});await p.waitForTimeout(800);
 console.log(nm,'after pay saldo:',await ev(`JSON.stringify(wpProtoSaldo(wpDg(CLIENTES[0])))`));
 console.log('erros',erros);await ctx.close()}
 await b.close()})();
