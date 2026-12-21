/* Trocar mentoria/consultoria (21/12). Rodar: `python3 -m http.server 8079` na pasta do projeto e `node scripts/teste-tipo-cliente.js` (prints na pasta SHOTS, se definida). */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html', SH = process.env.SHOTS;
(async()=>{const b=await chromium.launch(),R=[];
for(const [nm,W] of [['celular',390],['computador',1280]]){
 const ctx=await b.newContext({viewport:{width:W,height:844},isMobile:W<800,hasTouch:W<800,deviceScaleFactor:2});await ctx.route(/wa\.me|supabase|googleapis|instagram/,r=>r.abort());
 const p=await ctx.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.route(/index\.html/,async r=>{const res=await r.fetch();let t=await res.text();t=t.replace('<script>\n{\nconst $=','<script>\n{\nwindow.__ev=s=>eval(s);const $=');await r.fulfill({response:res,body:t})});
 await p.goto(URL+'#entrar');await p.waitForFunction(()=>window.__ev);const ev=s=>p.evaluate(s=>window.__ev(s),s);
 const t=(n,ok,d)=>{R.push(!!ok);console.log(ok?'OK    ':'FALHOU',nm,n,ok?'':JSON.stringify(d))};
 const foto=async n=>{if(SH)await p.screenshot({path:`${SH}/${n}-${nm}.png`})};
 const i=await ev(`CLIENTES.findIndex(c=>c.cnpj!==MASTER)`),tipo=()=>ev(`ctrS(CLIENTES[${i}]).tipo`);
 await ev(`user={cons:true};ctrS(CLIENTES[${i}]).tipo='Mentoria';consSave();location.hash='clientes';route()`);await p.waitForTimeout(400);
 const antes=await ev(`(()=>{const k={...ctrS(CLIENTES[${i}])};delete k.tipo;return JSON.stringify(k)})()`);
 await ev(`abrirCli(${i})`);await p.waitForTimeout(500);
 t('botão aparece sem rolar',await p.evaluate(()=>{const r=document.querySelector('[data-tpset="Consultoria"]').getBoundingClientRect();return r.top>0&&r.bottom<innerHeight}));
 await p.click('#bEdit [data-tpset="Consultoria"]');await p.waitForTimeout(400);
 t('troca para consultoria e marca o botão',await tipo()==='Consultoria'&&await p.getAttribute('#bEdit [data-tpset="Consultoria"]','aria-pressed')==='true',await tipo());
 t('a lista de clientes acompanha',/Consultoria · etapa/.test(await p.evaluate(i=>document.querySelector(`#clL [data-cli="${i}"]`).innerText,i)));
 t('mensalidade e pagamentos não mudam',antes===await ev(`(()=>{const k={...ctrS(CLIENTES[${i}])};delete k.tipo;return JSON.stringify(k)})()`));
 await foto('1-cliente');
 await p.click('.undot button');await p.waitForTimeout(300);t('Desfazer volta para mentoria',await tipo()==='Mentoria',await tipo());
 await ev(`bClose();pedSave([{id:77,cnpj:'11222333000181',nome:'Restaurante Teste',cidade:'Recife',uf:'PE',dono:'Ana',whatsapp:'5581999990000',socios:'1',status:'pendente',criado_em:new Date().toISOString()}]);location.hash='pedidos';route()`);await p.waitForTimeout(500);await foto('2-pedido');
 await p.click('[data-pdok="77"][data-tp="Consultoria"]');await p.waitForTimeout(400);
 t('liberar como consultoria já grava o tipo',await ev(`ctrS(CLIENTES.find(c=>c.cnpj==='11222333000181')).tipo`)==='Consultoria');
 // lista "Clientes no portal", que só existe com a conta real
 await ev(`user={cons:true,real:true};pdReal=[];pdCli=[{cnpj:CLIENTES[${i}].cnpj,nome:CLIENTES[${i}].nome,cidade:'Recife',com_acesso:true,plano:'consultoria'}];pedidos()`);await foto('3-lista');
 await p.click('#pdB [data-tpset="Consultoria"]');await p.waitForTimeout(400);
 t('troca pela lista de Pedidos de acesso',await tipo()==='Consultoria'&&/Trocar para mentoria/.test(await p.innerText('#pdB')),await tipo());
 t('sem erro de JavaScript',!errs.length,errs);await ctx.close()}
console.log(R.filter(Boolean).length+' de '+R.length+' passaram.');await b.close();process.exit(R.every(Boolean)?0:1)})();
