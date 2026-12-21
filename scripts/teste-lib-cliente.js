/* Escolha por cliente (21/12): o consultor marca no Backstage o que cada mentorado usa.
   Como rodar: `python3 -m http.server 8079` na pasta do projeto e `node scripts/teste-lib-cliente.js`. */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html';
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1280,height:900}});await ctx.route(/wa\.me|supabase|googleapis|instagram/,r=>r.abort());
const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.route(/index\.html/,async r=>{const res=await r.fetch();let t=await res.text();t=t.replace('<script>\n{\nconst $=','<script>\n{\nwindow.__ev=s=>eval(s);const $=');await r.fulfill({response:res,body:t})});
await p.goto(URL+'#entrar');await p.waitForFunction(()=>window.__ev);const ev=s=>p.evaluate(s=>window.__ev(s),s);const R=[];const t=(n,ok,d)=>{R.push(ok);console.log(ok?'OK    ':'FALHOU',n,ok?'':JSON.stringify(d).slice(0,400))};
await ev(`ABERTOS=['acessos','equipe','pessoas']`);const ci=await ev(`CLIENTES.findIndex(c=>c.cnpj!==MASTER)`);const cn=await ev(`CLIENTES[${ci}].cnpj`);
// consultor abre o cliente
await ev(`user={cons:true};location.hash='clientes';route()`);await p.waitForTimeout(400);await ev(`libOpen=true;abrirCli(${ci})`);await p.waitForTimeout(500);
let box=await p.evaluate(()=>[...document.querySelectorAll('.libb')].find(x=>/este cliente usa/.test(x.innerText))?.innerText||'');t('1. caixa mostra todos os módulos, inclusive os Em breve',/Igual aos outros/.test(box)&&/Caixa do dia/.test(box)&&/Login da equipe/.test(box)&&/Preço no iFood/.test(box),box);
await p.screenshot({path:'/tmp/t/antes.png'});
// marcar Financeiro (está Em breve para todos) só para este cliente
await p.evaluate(()=>document.querySelector('[data-libk="financeiro"]').click());await p.waitForTimeout(300);
let L=await ev(`JSON.stringify((consS().lib||{})[${JSON.stringify(cn)}])`);t('2. marcar um item vira escolha própria do cliente, com Financeiro',/"m":/.test(L)&&/financeiro/.test(L),L);
t('3. o que já valia continua (ex.: RH liberado no geral)',/"pessoas"/.test(L)&&/"acessos"/.test(L)&&!/"caixa"/.test(L),L);
await p.evaluate(()=>document.querySelector('[data-libk="estoque"]').click());await p.waitForTimeout(300);
await p.evaluate(()=>[...document.querySelectorAll('.libb')].find(x=>/este cliente usa/.test(x.innerText)).open=true);await p.screenshot({path:'/tmp/t/depois.png',fullPage:false});
await p.evaluate(()=>[...document.querySelectorAll('.libb')].find(x=>/este cliente usa/.test(x.innerText)).scrollIntoView());await p.screenshot({path:'/tmp/t/caixa.png'});
// entrar como o cliente
await ev(`user={c:CLIENTES[${ci}]};nav();location.hash='financeiro';route()`);await p.waitForTimeout(400);
t('4. cliente vê Financeiro (não Em breve)',(await ev(`location.hash`))==='#financeiro'&&!(await ev(`emBreve('financeiro')`)),await ev('location.hash'));
await ev(`location.hash='estoque';route()`);await p.waitForTimeout(300);t('5. Estoque desmarcado some para ele',(await ev('location.hash'))!=='#estoque'&&!(await ev(`can('estoque')`)));
t('6. Caixa do dia segue fechado para ele',!(await ev(`can('caixa')`))&&(await ev(`emBreve('caixa')`)));
t('7. outro cliente segue o geral (Financeiro Em breve)',await ev(`(()=>{const o=CLIENTES.find((c,i)=>i!==${ci}&&c.cnpj!==MASTER);user={c:o};return emBreve('financeiro')})()`));
// voltar ao geral
await ev(`user={cons:true};location.hash='clientes';route()`);await p.waitForTimeout(400);await ev(`libOpen=true;abrirCli(${ci})`);await p.waitForTimeout(300);await p.evaluate(()=>document.querySelector('[data-libp="padrao"]').click());await p.waitForTimeout(300);
t('8. "Igual aos outros clientes" volta ao geral',(await ev(`(consS().lib||{})[${JSON.stringify(cn)}]??null`))===null);
t('9. sem erro de JavaScript',!errs.length,errs);console.log(R.filter(Boolean).length+' de '+R.length+' passaram.');await b.close()})();
