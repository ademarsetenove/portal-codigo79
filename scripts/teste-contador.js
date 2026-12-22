/* Acesso do contador (22/12): o dono cria e escolhe o que aparece; o contador entra só para olhar e baixar.
   Rodar: `python3 -m http.server 8079` na pasta do projeto e `node scripts/teste-contador.js` (prints na pasta SHOTS, se definida). LARG=390 roda uma largura só. */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html', SH = process.env.SHOTS;
const TUDO = ['caixa','estcmv','treino','financeiro','fichasifood','dia','pessoas','gerente','acessos','whats','equipe','eqlinks'];
const LG = [['celular',390],['celular-pequeno',360],['computador',1280]].filter(x=>!process.env.LARG||+process.env.LARG===x[1]);
const cel = async(b,W)=>{const ctx=await b.newContext({viewport:{width:W,height:844},isMobile:W<800,hasTouch:W<800,deviceScaleFactor:2,acceptDownloads:true});await ctx.route(/wa\.me|supabase\.co|googleapis|instagram/,r=>r.abort());return ctx};
const abre = async(ctx,url,mock)=>{const p=await ctx.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message+' '+(e.stack||'').split('\n')[1]));
 await p.route(/index\.html/,async r=>{const res=await r.fetch();let t=await res.text();t=t.replace('<script>\n{\nconst $=','<script>\n{\nwindow.__ev=s=>eval(s);const $=');await r.fulfill({response:res,body:t})});
 if(mock)await p.route(/vendor\/supabase\.js/,r=>r.fulfill({contentType:'text/javascript',body:mock}));
 await p.goto(url);await p.waitForFunction(()=>window.__ev);return {p,errs,ev:s=>p.evaluate(s=>window.__ev(s),s)}};
/* texto espremido ou tela que rola para o lado */
const aperto = p=>p.evaluate(()=>{const o=[];if(document.documentElement.scrollWidth>innerWidth+1)o.push('rola para o lado '+document.documentElement.scrollWidth);document.querySelectorAll('.view.on b,.view.on small,.view.on button,.view.on a').forEach(e=>{const r=e.getBoundingClientRect();if(!r.width||!r.height)return;if(!e.closest('.scroll,.fztabs,#fTabs,table')&&(r.right>innerWidth+1))o.push('sai da tela: '+e.textContent.trim().slice(0,40));if(e.textContent.trim().length>8&&r.width<34)o.push('espremido: '+e.textContent.trim().slice(0,40))});return o});
(async()=>{const b=await chromium.launch();
const roda=async([nm,W])=>{const R=[],t=(n,ok,d)=>{R.push(!!ok);console.log(ok?'OK    ':'FALHOU',nm,n,ok?'':JSON.stringify(d))};
 /* ===== protótipo ===== */
 {const ctx=await cel(b,W),{p,errs,ev}=await abre(ctx,URL+'#entrar');
 const foto=async n=>{if(SH){await p.waitForTimeout(1000);await p.screenshot({path:`${SH}/${n}-${nm}.png`,fullPage:false})}};
 const ir=async h=>{await ev(`location.hash='${h}';route()`);await p.waitForTimeout(300);return ev('location.hash')};
 await p.evaluate(()=>{new MutationObserver(()=>document.querySelectorAll('body>.dcpo').forEach(x=>x.remove())).observe(document.body,{childList:true})});
 const mini=()=>p.evaluate(()=>{const m=document.querySelector('.mini');const x=m?m.innerText:'';if(m)m.remove();return x});
 const cn=await ev(`CLIENTES.find(c=>c.cnpj!==MASTER&&!c.novo&&!c.demo).cnpj`);
 const dono=`invLock=()=>null;ABERTOS=${JSON.stringify(TUDO)};document.querySelectorAll('.dcpo').forEach(x=>x.remove());user={c:CLIENTES.find(c=>c.cnpj==='${cn}')}`;
 await ev(dono);await ev(`(()=>{const E=estS(user.c);E.mov.push({id:E.it[0].id,t:'in',q:5,v:50,pr:10,at:Date.now()-864e5,o:'nf',f:'Fornecedor Teste'});save(user.c)})()`);await ir('inicio');await p.waitForTimeout(400);
 t('Início do dono tem o cartão Contador',await p.evaluate(()=>/Contador/.test(document.querySelector('#iCt').innerText)));
 await p.evaluate(()=>{document.querySelectorAll('.dcpo').forEach(x=>x.remove());document.querySelector('#iCt').scrollIntoView({block:'center'})});await foto('1-inicio-dono');
 await p.evaluate(()=>document.querySelector('#iCt a').click());await p.waitForTimeout(400);
 t('abre a aba Contador',await ev('location.hash')==='#contador'&&await p.evaluate(()=>!!document.querySelector('#fCt')));
 t('menu do dono mostra Contador (dentro do Financeiro)',await p.evaluate(()=>{const f=document.querySelector('#nav [data-nvbl="fin"][aria-expanded="false"]');if(f)f.click();return !!document.querySelector('#nav a[href="#contador"]')}));
 t('Equipe e salários começa desmarcado',await p.evaluate(()=>[...document.querySelectorAll('#fCt .ctck input')].filter(x=>!x.checked).map(x=>x.value).join())==='pessoas');
 await foto('2-aba-contador');let a=await aperto(p);t('aba Contador sem aperto',!a.length,a);
 await p.evaluate(()=>document.querySelector('#fCt button[type=submit]').click());t('pede o nome',/nome/.test(await p.innerText('#ctEr')));
 await p.fill('#ctNome','Carla Nunes');await p.fill('#ctTel','83988887777');await p.fill('#ctEsc','Nunes Contabilidade');
 await p.evaluate(()=>{const x=document.querySelector('#fCt input[value=caixa]');x.checked=false;document.querySelector('#fCt button[type=submit]').click()});await p.waitForTimeout(400);
 const cod=await p.innerText('#v-contador .gok .code');t('gera o código K79',/^K79-[A-Z2-9]{8}$/.test(cod),cod);
 const wa=decodeURIComponent(await p.getAttribute('#v-contador .gokb a','href'));t('mensagem calorosa com o link',/Oi Carla, tudo bem\?/.test(wa)&&/por favor/i.test(wa)&&/Muito obrigado/.test(wa)&&wa.includes(`?ct=${cn}.${cod}#entrar`),wa);
 await foto('3-codigo');a=await aperto(p);t('código sem aperto',!a.length,a);
 /* liga e desliga uma parte */
 await p.evaluate(()=>document.querySelector('[data-ctv$=":faturamento"]').click());t('tira uma parte',await ev(`!st(user.c).ctd[0].ver.includes('faturamento')`));
 /* ver como */
 await p.evaluate(()=>document.querySelector('[data-ctve]').click());await p.waitForTimeout(500);
 t('dono vê como o contador vê',await p.evaluate(()=>document.querySelectorAll('#ctIni .ctc').length===4&&!!document.querySelector('.vabar')),await p.evaluate(()=>document.querySelector('#ctIni')?.innerText));
 await p.evaluate(()=>document.querySelector('[data-vax]').click());await p.waitForTimeout(400);t('volta para a visão do dono',await ev(`!user.ct&&location.hash==='#contador'&&Array.isArray(st(user.c).ctd)`));
 /* remover e desfazer */
 await p.evaluate(()=>document.querySelector('[data-ctx]').click());await p.waitForTimeout(200);const s0=await ev(`st(user.c).ctd.length`);await p.evaluate(()=>[...document.querySelectorAll('.undot button')].find(x=>/desfazer/i.test(x.textContent)).click());t('remover tem Desfazer',s0===0&&await ev(`st(user.c).ctd.length`)===1);
 /* entrada pelo link */
 const guard=await ev(`JSON.stringify(st(user.c))`);await ev(`user=null;location.hash='entrar';route()`);await p.waitForTimeout(200);
 await p.evaluate(()=>document.querySelector('#rlC').click());await foto('4-entrada');a=await p.evaluate(()=>[...document.querySelectorAll('.roles button')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.innerText));t('entrada: três perfis sem aperto',!a.length,a);
 await p.goto(URL+`?ct=${cn}.${cod}#entrar`);await p.waitForFunction(()=>window.__ev);await p.waitForTimeout(1500);
 t('link abre preenchido',await p.evaluate(()=>document.querySelector('#rlC').getAttribute('aria-checked')==='true'&&!document.querySelector('#paneP').hidden)&&await p.inputValue('#pCod')===cod,await p.inputValue('#pCod'));
 await ev(`ABERTOS=${JSON.stringify(TUDO)}`);await p.fill('#pS1','Conta@2026');await p.fill('#pS2','Conta@2026');await p.evaluate(()=>document.querySelector('#fPrim button[type=submit]').click());await p.waitForTimeout(500);
 t('contador entra na tela dele',await ev(`!!user&&!!user.ct`)&&await p.evaluate(()=>/Carla/.test(document.querySelector('#ctIni h1').innerText)&&getComputedStyle(document.querySelector('#v-inicio .hero')).display==='none'));
 t('começa no topo',await p.evaluate(()=>scrollY)===0,await p.evaluate(()=>scrollY));await foto('5-inicio-contador');a=await aperto(p);t('início do contador sem aperto',!a.length,a);
 t('avisa que Financeiro está em teste',/em teste/.test(await p.innerText('#ctIni')));
 t('menu só com o liberado',await p.evaluate(()=>[...document.querySelectorAll('#nav a')].map(x=>x.getAttribute('href')).join())==='#inicio,#financeiro,#compras,#estoque,#fichas',await p.evaluate(()=>document.querySelector('#nav').innerText));
 for(const h of ['caixa','faturamento','pessoas','cpf','acessos','contador','gerente','empresa','config','cotacao','dia','whats','integracoes','assistente','mentoria','painel','clientes','ghoje','desp','entregas','avaliacoes','fornecedores']){const x=await ir(h);if(x!=='#inicio')t(`${h} fica fechado`,false,x)}t('o que não foi liberado fica fechado',true);
 t('dados fechados nem chegam na tela',!(await ev(`(()=>{const s=st(user.c);return ['ctd','cpf','socios','gers','cpfX'].filter(k=>s[k]).concat(s.chat.length?'chat':[],s.gx.eq.length?'eq':[]).join()})()`)),await ev(`JSON.stringify([st(user.c).chat,st(user.c).gx.eq,Object.keys(st(user.c)).filter(k=>/cpf|ger|soc|ctd/.test(k))])`));
 /* só olhar: nenhum botão de mexer, e o que mexer volta */
 for(const [h,pre] of [['financeiro',"fzV='res'"],['financeiro',"fzV='lan'"],['financeiro',"fzV='dre'"],['financeiro',"fzV='caixa'"],['financeiro',"fzV='moto'"],['financeiro',"fzV='mkt'"],['financeiro',"fzV='cat'"],['compras','0'],['estoque',"esV=''"],['estoque',"esV='itens'"],['estoque',"esV='cmv'"],['estoque',"esV='mov'"],['estoque',"esV='vendas'"],['fichas',"fTab='insumos'"],['fichas',"fTab='pratos'"],['fichas',"fTab='eng'"]]){
  await ev(pre);await ir(h);await p.waitForTimeout(250);const nomeT=h+' '+pre;const B=await p.evaluate(()=>[...document.querySelectorAll('.view.on button,.view.on a.btn,.view.on input[type=file]')].filter(e=>e.getBoundingClientRect().height>0).map(e=>(e.innerText||e.getAttribute('aria-label')||e.type).trim().replace(/\s+/g,' ').slice(0,30)));
  if(process.env.VER)console.log('   ',nomeT,JSON.stringify([...new Set(B)]));const ruim=B.filter(x=>/^\+|^(salvar|excluir|apagar|lançar|adicionar|editar|importar|nova? |dar entrada|cadastrar)/i.test(x));t(nomeT+': sem botão de editar',!ruim.length,ruim);
  a=await aperto(p);if(a.length)t(nomeT+': sem aperto',false,a);
  if(['financeiro fzV=\'res\'','financeiro fzV=\'dre\'','estoque esV=\'\'','compras 0','fichas fTab=\'pratos\''].includes(nomeT))await foto('6-'+h+'-'+pre.replace(/\W/g,''));
  /* clica em tudo que sobrou e confere que nada muda */
  const j0=await ev(`JSON.stringify(st(user.c),(k,v)=>['esI','esF','cmvP','cmvEI','cmvEF','abc','ua'].includes(k)?undefined:v)`);const n=Math.min(40,await p.evaluate(()=>[...document.querySelectorAll('.view.on button,.view.on select,.view.on input')].filter(e=>e.getBoundingClientRect().height>0).length));
  for(let i=0;i<n;i++){await p.evaluate(i=>{const e=[...document.querySelectorAll('.view.on button,.view.on select,.view.on input')].filter(e=>e.getBoundingClientRect().height>0)[i];if(!e||/exportar|baixar|pdf|imprimir/i.test(e.innerText||''))return;if(e.tagName==='SELECT'){e.selectedIndex=e.options.length-1;e.dispatchEvent(new Event('change',{bubbles:true}))}else if(e.tagName==='INPUT'&&!/checkbox|radio/.test(e.type)){if(e.type==='file')return;try{e.value=e.type==='date'?'2026-01-01':'7'}catch(x){}e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}else e.click()},i);if(await ev('location.hash')!=='#'+h)await ir(h)}
  await p.waitForTimeout(120);await p.evaluate(()=>document.querySelectorAll('dialog[open]').forEach(d=>d.close()));
  const j1=await ev(`JSON.stringify(st(user.c),(k,v)=>['esI','esF','cmvP','cmvEI','cmvEF','abc','ua'].includes(k)?undefined:v)`);if(j1!==j0){const df=await p.evaluate(([x,y])=>{const X=JSON.parse(x),Y=JSON.parse(y);return Object.keys({...X,...Y}).filter(k=>JSON.stringify(X[k])!==JSON.stringify(Y[k])).map(k=>{const a=X[k],b=Y[k];return k+':'+(a&&b&&typeof a==='object'?Object.keys({...a,...b}).filter(q=>JSON.stringify(a[q])!==JSON.stringify(b[q])).map(q=>{const i=Array.isArray(b[q])&&Array.isArray(a[q])?b[q].findIndex((z,i)=>JSON.stringify(z)!==JSON.stringify(a[q][i])):-1;return q+(i>=0?' '+JSON.stringify(a[q][i]).slice(0,200)+' => '+JSON.stringify(b[q][i]).slice(0,200):'')}).join('/'):'novo')})},[j0,j1]);t(nomeT+': nada muda ao mexer',false,df)}}
 await mini();
 /* mexer à força num gasto volta atrás e avisa */
 await ev(`fzV='res'`);await ir('financeiro');await p.evaluate(()=>{const b=document.createElement('button');b.id='xx';b.textContent='Teste';document.querySelector('#v-financeiro').appendChild(b)});await ev(`$('#xx').onclick=()=>{fzS(user.c).alvo=99}`);await p.evaluate(()=>document.querySelector('#xx').click());await p.waitForTimeout(150);
 t('mudança volta atrás com aviso',await ev(`fzS(user.c).alvo`)!==99&&/só para olhar/.test(await mini()));
 /* exportar */
 for(const [h,pre,sel] of [['financeiro',"fzV='dre'",'[data-fzdexp]'],['financeiro',"fzV='lan'",'[data-fzexp]'],['compras','0','[data-cpexp]'],['estoque',"esV=''",'[data-esexp]']]){await ev(pre);await ir(h);const vis=await p.evaluate(s=>{const e=document.querySelector('.view.on '+s);return !!e&&e.getBoundingClientRect().height>0},sel);if(!vis){t('exporta '+h+' '+pre,false,'sem botão');continue}const d=p.waitForEvent('download',{timeout:4000}).catch(()=>null);await p.evaluate(s=>document.querySelector('.view.on '+s).click(),sel);const x=await d;t('exporta '+h+' '+pre,!!x,'não baixou')}
 /* sair e entrar de novo */
 await p.evaluate(()=>document.querySelector('#sair').click());await p.waitForTimeout(300);t('sair volta para a entrada',await ev(`!user&&location.hash==='#entrar'`));
 {const g=JSON.parse(guard),d=await ev(`JSON.stringify(st(CLIENTES.find(c=>c.cnpj==='${cn}')))`),D=JSON.parse(d);const q=Object.keys(g).filter(k=>k!=='ctd'&&JSON.stringify(g[k])!==JSON.stringify(D[k]));t('os dados do dono continuam iguais',!q.length,q)}
 await p.evaluate(()=>{document.querySelector('#rlC').click();document.querySelector('#tbE').click()});await p.fill('#cnpj',cn);await p.fill('#senha','errada');await p.evaluate(()=>document.querySelector('#fLogin button[type=submit]').click());t('senha errada não entra',await ev('!user'));
 await p.fill('#senha','Conta@2026');await p.evaluate(()=>document.querySelector('#fLogin button[type=submit]').click());await p.waitForTimeout(300);t('entra com CNPJ e senha',await ev('!!user&&!!user.ct'));
 await p.evaluate(()=>document.querySelector('#sair').click());
 /* equipe, caixa e faturamento, na visão "Ver como" */
 await ev(dono);await ev(`(()=>{const x=st(user.c).ctd[0];x.ver=CTA.map(y=>y[0]);eqS(gS(user.c))[0].sal=1800;ctVer(x)})()`);await p.waitForTimeout(400);
 for(const [h,pre,sel] of [['pessoas',"psV='custo'"],['pessoas',"psV='equipe'"],['pessoas',"psV='ponto'"],['pessoas',"psV='esoc'",'[data-esexp]'],['pessoas',"psV='escala'"],['caixa','0','[data-cxexp]'],['faturamento','0','[data-ftcsv]']]){await ev(pre);const x=await ir(h);await p.waitForTimeout(250);const n=h+' '+pre;if(x!=='#'+h){t(n+' abre',false,x);continue}
  const B=await p.evaluate(()=>[...document.querySelectorAll('.view.on button,.view.on a.btn,.view.on input[type=file]')].filter(e=>e.getBoundingClientRect().height>0).map(e=>(e.innerText||e.getAttribute('aria-label')||e.type).trim().replace(/\s+/g,' ').slice(0,30)));if(process.env.VER)console.log('   ',n,JSON.stringify([...new Set(B)]),await ev('psV'));
  const ruim=B.filter(x=>/^\+|^(salvar|excluir|apagar|lançar|adicionar|editar|importar|nova? |cadastrar|aprovar|recusar|convidar|conectar|ligar)/i.test(x));t(n+': sem botão de editar',!ruim.length,ruim);a=await aperto(p);if(a.length)t(n+': sem aperto',false,a);await foto('7-'+h+'-'+pre.replace(/\W/g,''));if(sel&&h!=='faturamento')t(n+': Exportar à vista',await p.evaluate(s=>{const e=document.querySelector('.view.on '+s);return !!e&&e.getBoundingClientRect().height>0},sel))}
 await ev('vaStop()');await p.waitForTimeout(200);
 /* a parte que o Backstage fechou some para o contador também; gerente e consultor não veem a aba */
 await ev(dono);await ev(`ABERTOS=['acessos'];route()`);await ir('contador');t('parte Em breve não é oferecida',await p.evaluate(()=>!document.querySelector('[data-ctv$=":financeiro"]')&&!!document.querySelector('[data-ctv$=":estoque"]')));
 await ev(`user={c:user.c,ger:{nome:'Ana',cg:'gerente',perms:['estoque','financeiro'],pv:1,pk2:1,pk3:1,pk4:1}}`);t('gerente não abre a aba',await ir('contador')!=='#contador'&&!(await ev(`PERMS.some(x=>x[0]==='contador')`)));
 t('sem erro de JavaScript',!errs.length,errs.slice(0,4));await ctx.close()}
 /* ===== portal de verdade, com o banco imitado ===== */
 {const ctx=await cel(b,W),CN='11222333000181',hoje=new Date().toISOString().slice(0,10);
 const mock=`window.__log=[];window.__off=false;(()=>{const Q=r=>{const p=new Proxy(function(){},{get:(t,k)=>k==='then'?(f,g)=>Promise.resolve(r).then(f,g):(k==='catch'||k==='finally')?f=>Promise.resolve(r)[k](f):()=>p});return p};
 let S=null;const V=[];for(let i=0;i<4300;i++)V.push({criado_em:'${hoje}T12:00:00-03:00',status:'closed',tipo:'delivery',canal:'site',total:10,desc_ifood:0,desc_loja:0,loja:null,pagamentos:null,motivo:null,origem:null});
 const D=()=>({r:'ok',n:2,nome:'Carla Nunes',esc:'',ver:['financeiro','faturamento','compras'],em:'x',rh:true,dados:{zr:1,fz:{cats:[],gas:[],apr:{},meta:{},fat:{},alvo:35},est:{it:[{id:'1',n:'Arroz',cat:'Secos',q:2,u:'kg',pr:5,pm:5,min:1}],mov:[],cont:[]},gx:{dem:[],dif:[],ide:[],perg:[],hum:{},seen:0,av:{},eq:[]}},cli:{cnpj:'${CN}',nome:'Casa Teste',cidade:'Patos',uf:'PB',segmento:'Pizzaria',plano:'consultoria',razao_social:'Casa Teste LTDA',lib:null}});
 window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:S}}),refreshSession:async()=>({}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:async()=>{__log.push('signOut');S=null;return {}},signInWithPassword:async o=>{__log.push('login '+o.email);if(o.email==='${CN}-c2@clientes.codigo79.app'&&o.password==='Conta@2026'){S={user:{id:'u',email:o.email},access_token:'x'};return {data:{session:S}}}return {error:{message:'Invalid login credentials'}}}},
 rpc:(n,a)=>{__log.push('rpc '+n+(a&&a.p_fn?' '+a.p_fn+' '+a.p_off:''));if(n==='contadores_n')return Q({data:3});if(n==='contador_dados')return Q({data:__off?{r:'auth'}:D()});if(n==='contador_consulta'){const f=a.p_fn;return Q({data:f==='vendas'?V.slice(a.p_off,a.p_off+4000):f==='lojas'?{sync:{ultima_em:'${hoje}T12:00:00Z',ok:true},lojas:[]}:f==='agz'?{conta:null,rows:[]}:[]})}return Q({data:null})},
 from:t=>{const w=m=>()=>{__log.push('GRAVOU '+m+' '+t);return Q({data:null})};const q=Q({data:t==='portal_cfg'?{dados:{abertos:${JSON.stringify(TUDO)}}}:null});__log.push('from '+t);return new Proxy({},{get:(o,k)=>['insert','update','upsert','delete'].includes(k)?(o[k]||w(k)):q[k],set:(o,k,v)=>{o[k]=v;return true}})},
 storage:{from:()=>({upload:async()=>{__log.push('GRAVOU storage')},createSignedUrl:async()=>({data:null})})},functions:{invoke:async(n,o)=>{__log.push('fn '+n);return {data:{ok:true,email:'${CN}-c2@clientes.codigo79.app',n:2}}}},channel:()=>({on(){return this},subscribe(){return this}})})}})();`;
 const {p,errs,ev}=await abre(ctx,URL+'?real=1#entrar',mock);await p.waitForTimeout(500);
 await p.evaluate(()=>document.querySelector('#rlC').click());await p.fill('#cnpj',CN);await p.fill('#senha','Conta@2026');await p.evaluate(()=>document.querySelector('#fLogin button[type=submit]').click());await p.waitForTimeout(1500);
 t('REAL: entra',await ev(`!!user&&!!user.ct&&user.real`),await p.innerText('#lErr'));
 t('REAL: vendas em páginas, sem ler vendas nem estado direto',await ev(`user.c.vrows.length`)===4300&&await p.evaluate(()=>!__log.some(x=>/^from (vendas|estado|perfis|clientes|integracao_sync|cw_lojas)/.test(x))),await p.evaluate(()=>__log));
 for(const h of ['faturamento','financeiro','compras','inicio']){await ev(`fzV='dre';location.hash='${h}';route()`);await p.waitForTimeout(400);if(await ev('location.hash')!=='#'+h)t('REAL abre '+h,false,await ev('location.hash'))}
 await ev(`location.hash='faturamento';route()`);await p.waitForTimeout(300);t('REAL: faturamento soma as vendas',/43\.000/.test(await p.innerText('#v-faturamento')),(await p.innerText('#v-faturamento')).slice(0,300));
 await ev(`fzV='dre';location.hash='financeiro';route()`);await p.waitForTimeout(300);t('REAL: DRE avisa da folha que não foi liberada',/folha do RH/.test(await p.innerText('#v-financeiro')));
 await ev(`location.hash='inicio';route()`);await p.waitForTimeout(300);await p.evaluate(()=>document.querySelector('#ctIni [data-pcab]').click());{const d=p.waitForEvent('download',{timeout:8000}).catch(()=>null);await p.evaluate(()=>document.querySelector('[data-pcgo]').click());const x=await d;t('REAL: contador baixa a planilha do mês',!!x&&/^contador-casa-teste-\d{4}-\d\d\.xlsx$/.test(x.suggestedFilename()),await p.evaluate(()=>document.querySelector('#pcE')?.textContent))}
 await p.evaluate(()=>document.querySelector('[data-ref]').click());await p.waitForTimeout(900);t('REAL: Atualizar funciona',await ev(`!!user.ct&&user.c.vrows.length`)===4300);
 t('REAL: nada foi gravado',await p.evaluate(()=>!__log.some(x=>/GRAVOU|uso_registrar|radar_publicar|contador_salvar/.test(x))),await p.evaluate(()=>__log.filter(x=>/GRAVOU|uso_|radar/.test(x))));
 t('REAL: dados não ficam no aparelho',await p.evaluate(cn=>!localStorage.getItem('c79-'+cn),CN));
 await p.evaluate(()=>{__off=true});await p.evaluate(()=>document.querySelector('[data-ref]').click());await p.waitForTimeout(900);t('REAL: acesso removido sai na hora',await ev(`!user`)&&/desligado/.test(await p.innerText('#lErr')),await p.innerText('#lErr'));
 t('REAL: sem erro de JavaScript',!errs.length,errs.slice(0,4));await ctx.close()}
 return R};
const T=(await Promise.all(LG.map(roda))).flat();console.log(T.filter(Boolean).length+' de '+T.length+' passaram.');await b.close();process.exit(T.every(Boolean)?0:1)})();
