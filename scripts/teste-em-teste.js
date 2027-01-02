/* "Função em teste" (22/12): tudo aberto para os mentorados, com aviso no menu e no topo da página.
   Rodar: `python3 -m http.server 8079` na pasta do projeto e `node scripts/teste-em-teste.js` (prints na pasta SHOTS, se definida). */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html', SH = process.env.SHOTS;
const TUDO = ['caixa','estcmv','treino','financeiro','fichasifood','dia','pessoas','gerente','acessos','whats','equipe','eqlinks'];
(async()=>{const b=await chromium.launch(),R=[];
for(const [nm,W] of [['celular',390],['computador',1280]]){
 const ctx=await b.newContext({viewport:{width:W,height:844},isMobile:W<800,hasTouch:W<800,deviceScaleFactor:2});await ctx.route(/wa\.me|supabase|googleapis|instagram/,r=>r.abort());
 const p=await ctx.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.route(/index\.html/,async r=>{const res=await r.fetch();let t=await res.text();t=t.replace('<script>\n{\nconst $=','<script>\n{\nwindow.__ev=s=>eval(s);const $=');await r.fulfill({response:res,body:t})});
 await p.goto(URL+'#entrar');await p.waitForFunction(()=>window.__ev);const ev=s=>p.evaluate(s=>window.__ev(s),s);
 const t=(n,ok,d)=>{R.push(!!ok);console.log(ok?'OK    ':'FALHOU',nm,n,ok?'':JSON.stringify(d))};
 const foto=async n=>{if(SH){await p.waitForTimeout(900);await p.evaluate(()=>[...document.querySelectorAll('body>*')].filter(e=>/Mandaram os preços/.test(e.innerText||'')&&e.id!=='app').forEach(e=>e.remove()));await p.screenshot({path:`${SH}/${n}-${nm}.png`})}};
 const faixa=()=>p.evaluate(()=>{const e=document.querySelector('#tstAv');return !e.hidden&&e.getBoundingClientRect().height>0&&/Função em teste/.test(e.innerText)});
 const ir=async h=>{await ev(`location.hash='${h}';route()`);await p.waitForTimeout(350);return ev('location.hash')};
 const i=await ev(`CLIENTES.findIndex(c=>c.cnpj!==MASTER&&!c.novo)`);
 await ev(`invLock=()=>null;ABERTOS=${JSON.stringify(TUDO)};user={c:CLIENTES[${i}]};nav()`);
 for(const h of ['caixa','financeiro','dia','gerente','whats']){const x=await ir(h);t(`${h} abre com o aviso`,x==='#'+h&&await faixa(),x);await foto(h)}
 for(const h of ['inicio','estoque','pessoas','acessos','faturamento','empresa']){await ev(`esV='';psV='equipe'`);const x=await ir(h);t(`${h} abre sem o aviso`,x==='#'+h&&!(await faixa()),x)}
 await ir('estoque');await ev(`esV='cmv';estoque()`);t('CMV real com o aviso',await faixa()&&await ev(`esV`)==='cmv');await foto('estcmv');await ev(`esV='itens';estoque()`);t('Lista de itens sem o aviso',!(await faixa()));
 await ir('fichas');await p.evaluate(()=>document.querySelector('#fTabs [data-t="ifood"]').click());await p.waitForTimeout(300);t('Preço no iFood com o aviso',await faixa()&&!/Estamos deixando essa parte/.test(await p.innerText('#fichas')));await foto('ifood');
 await p.evaluate(()=>document.querySelector('#fTabs [data-t="pratos"]').click());await p.waitForTimeout(300);t('Produtos prontos sem o aviso',!(await faixa()));
 await ir('pessoas');await p.evaluate(()=>document.querySelector('[data-psv="treino"]').click());await p.waitForTimeout(300);t('Treinamento com o aviso',await faixa()&&!/Estamos terminando/.test(await p.innerText('#v-pessoas')));await foto('treino');
 await ev(`psV='equipe';location.hash='inicio';route()`);await p.waitForTimeout(400);
 const abre=k=>ev(`NVX={${k}:true};nav()`),mn={tst:[],eb:[]};
 for(const k of ['est','ven','fin','equ']){await abre(k);const m=await p.evaluate(()=>({tst:[...document.querySelectorAll('#nav .nvtst')].map(e=>{const a=e.closest('a,button');return a.getAttribute('href')||a.dataset.esnav||'dia:'+a.dataset.dianav}),eb:[...document.querySelectorAll('#nav [data-soon]')].map(e=>e.dataset.soon)}));mn.tst.push(...m.tst);mn.eb=[...new Set(mn.eb.concat(m.eb))]}
 t('menu: 8 etiquetas "Função em teste"',mn.tst.slice().sort().join()==='#caixa,#financeiro,#gerente,#gter,#whats,cmv,dia:proc,dia:rotina',mn);t('menu: só Trilha e CRM seguem Em breve',mn.eb.sort().join()==='crm,mentoria',mn);
 await ev(`navOp(true)`);await p.waitForTimeout(500);t('menu sem texto cortado',await p.evaluate(()=>[...document.querySelectorAll('#nav .nvtst')].every(e=>{const a=e.closest('a,button'),r=e.getBoundingClientRect(),q=a.getBoundingClientRect();return r.right<=q.right+1&&a.scrollWidth<=a.clientWidth+1})));
 await abre('fin');await p.evaluate(()=>document.querySelector('#nav a[href="#financeiro"]').scrollIntoView({block:'center'}));await foto('menu');
 await abre('equ');await p.evaluate(()=>document.querySelector('#nav a[href="#whats"]').scrollIntoView({block:'center'}));await foto('menu-fim');await ev(`navOp(false)`);
 t('login da equipe e links abertos',await ev(`eqOk(CLIENTES[${i}].cnpj)&&eqLinks()`));
 // equipe do cliente
 await ev(`user={c:CLIENTES[${i}],ger:{nome:'Ana Teste',cg:'gerente',perms:['caixa','financeiro','estoque','fichas'],pv:1,pk2:1,pk3:1,pk4:1}}`);let x=await ir('caixa');t('gerente do cliente vê o aviso no Caixa',x==='#caixa'&&await faixa()&&await p.evaluate(()=>!!document.querySelector('#nav a[href="#caixa"] .nvtst')),x);
 // quem não deve ver o aviso
 await ev(`user={c:CLIENTES.find(c=>c.cnpj===MASTER)}`);x=await ir('financeiro');t('Sete Nove sem aviso',x==='#financeiro'&&!(await faixa())&&!(await p.evaluate(()=>document.querySelector('#nav .nvtst'))),x);
 // desligado no Backstage volta a ser Em breve, sem aviso de teste
 await ev(`ABERTOS=['acessos'];user={c:CLIENTES[${i}]}`);x=await ir('financeiro');t('desligado no Backstage volta para Em breve',x==='#inicio'&&!(await faixa()),x);
 // sócio sem permissão não lê "em breve" numa parte já aberta
 await ev(`ABERTOS=${JSON.stringify(TUDO)}`);t('mensagem de sem acesso não diz "em breve"',!/em breve/i.test(await ev(`rtMsg('financeiro')`)));
 t('sem erro de JavaScript',!errs.length,errs);await ctx.close()}
console.log(R.filter(Boolean).length+' de '+R.length+' passaram.');await b.close();process.exit(R.every(Boolean)?0:1)})();
