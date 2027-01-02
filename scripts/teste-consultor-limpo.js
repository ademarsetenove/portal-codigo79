/* Área do consultor enxuta (02/01/2027): só Clientes, Calendário, Pedidos de acesso e Uso do portal. Rodar: `python3 -m http.server 8079` e `node scripts/teste-consultor-limpo.js` (prints na pasta SHOTS, se definida). */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html', SH = process.env.SHOTS;
const FORA = ['painel','mapa','agendac','bsfin','materiais','paginas','viagens','parceiros','palestras','concorrentes'];
(async()=>{const b=await chromium.launch(),R=[];
for(const [nm,W] of [['celular',390],['computador',1280]]){
 const ctx=await b.newContext({viewport:{width:W,height:844},isMobile:W<800,hasTouch:W<800,deviceScaleFactor:2});await ctx.route(/wa\.me|supabase\.co|googleapis|instagram/,r=>r.abort());
 const p=await ctx.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.route(/index\.html/,async r=>{const res=await r.fetch();let t=await res.text();t=t.replace('<script>\n{\nconst $=','<script>\n{\nwindow.__ev=s=>eval(s);const $=');await r.fulfill({response:res,body:t})});
 await p.goto(URL+'#entrar');await p.waitForFunction(()=>window.__ev);const ev=s=>p.evaluate(s=>window.__ev(s),s),w=n=>p.waitForTimeout(n);
 const t=(n,ok,d)=>{R.push(!!ok);console.log(ok?'OK    ':'FALHOU',nm,n,ok?'':JSON.stringify(d))};
 const foto=async n=>{if(SH)await p.screenshot({path:`${SH}/${n}-${nm}.png`})};
 const tela=()=>p.evaluate(()=>location.hash+' '+[...document.querySelectorAll('.view.on')].map(v=>v.id).join());
 // links e botões visíveis que levariam a uma tela guardada
 const sobra=()=>p.evaluate(F=>[...document.querySelectorAll('a[href^="#"],[data-pgnav]')].filter(a=>a.getBoundingClientRect().width&&(a.dataset.pgnav||F.includes(a.getAttribute('href').slice(1)))).map(a=>a.outerHTML.slice(0,120)),FORA);
 await ev(`$('#asCons').onclick()`);await w(500);
 t('o Ademar cai no Painel de Direção',await tela()==='#direcao v-direcao',await tela());
 if(W<800){await p.click('#mnb');await w(400)}await foto('1-menu');
 const M=await p.evaluate(()=>[...document.querySelectorAll('#nav a,#nav button')].filter(a=>a.getBoundingClientRect().width).map(a=>a.textContent.trim()));
 t('menu do Painel de Direção',M.filter(x=>!/^Instalar o app$/.test(x)).join('|')==='Início do painel|Código 79|Calendário|Clientes|Pedidos de acesso|Uso do portal|Conteúdos Digitais|Sete9 Cozinhas|Produto Bom|Newsletter|Vida Pessoal',M);
 if(W<800){await p.keyboard.press('Escape');await w(300)}
 for(const h of ['clientes','cal','pedidos','uso']){await ev(`location.hash='${h}'`);await w(400);t(`${h} abre e não aponta para tela guardada`,await tela()===`#${h} v-${h}`&&!(await sobra()).length,[await tela(),await sobra()]);if(h!=='clientes')await foto('2-'+h)}
 for(const h of FORA){await ev(`location.hash='${h}'`);await w(120);const x=await tela();if(x!=='#direcao v-direcao')t('link antigo #'+h+' leva ao Painel',false,x)}
 t('links antigos levam ao Painel',await tela()==='#direcao v-direcao');await ev(`location.hash='clientes'`);await w(300);
 await ev(`abrirCli(0)`);await w(300);t('ficha do cliente abre sem apontar para tela guardada',await p.locator('#bEdit .bsblk').count()>=3&&!(await sobra()).length,await sobra());await foto('3-cliente');
 await p.click('#bEdit [data-bact="encedit"]');await ev(`$('#eDia').value=iso(addD(5));$('#eHora').value='10:00';$('#eModo [data-v="presencial"]').click()`);await p.click('#bEdit [data-bact="encsave"]');await w(300);
 t('marca encontro pela ficha, sem pergunta de viagem',await ev(`!!consS().enc[CLIENTES[0].cnpj]`)&&!/hosped/i.test(await p.innerText('#bEdit')));
 await ev(`bClose()`);
 t('dados das telas guardadas continuam',await ev(`typeof agendac==='function'&&typeof bsfin==='function'&&!!consS().ctr`));
 for(const h of ['#marca/abc','#palestra/abc','#entrada','#cadastro']){const e0=errs.length;await ev(`user=null;location.hash='${h}'`);await w(300);t('link público '+h+' segue abrindo',(await p.evaluate(()=>location.hash))===h&&errs.length===e0,errs)}
 t('sem erro de JavaScript',!errs.length,errs);await ctx.close()}
console.log(R.filter(Boolean).length+' de '+R.length+' passaram.');await b.close();process.exit(R.every(Boolean)?0:1)})();
