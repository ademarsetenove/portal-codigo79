/* Painel de Direção (02/01/2027). Rodar: `python3 -m http.server 8079` e `node scripts/teste-painel-direcao.js` (prints na pasta SHOTS, se definida). O banco é de mentira, mas segue as travas do de verdade. */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html', SH = process.env.SHOTS;
const FAKE = `
const DB={painel_frentes:[],painel_itens:[],painel_foco:[{semana:'2020-01-06',texto:'Foco antigo'}],cal_itens:[]};let senha=false,falha=false;
window.__db=DB;window.__ctl={senha:v=>senha=v,falha:v=>falha=v};
const q=n=>{let F=[],up=null,P=['tema','frente'];const ver=r=>n==='painel_foco'||n==='cal_itens'||r.tema!=='pessoal'||senha;const o={select(){return o},eq(k,v){F.push(r=>r[k]===v);return o},neq(k,v){F.push(r=>r[k]!==v);return o},is(k){F.push(r=>r[k]==null);return o},order(){return o},limit(){return o},range(){return o},maybeSingle(){return Promise.resolve({data:null})},
 upsert(r){up=Array.isArray(r)?r:[r];return o},then(a,b){return new Promise(ok=>setTimeout(()=>{if(falha)return ok({error:{message:'Failed to fetch'}});if(up){for(const r of up){if(!ver(r))return ok({error:{code:'42501',message:'row-level security'}});const K=n==='painel_frentes'?['tema','frente']:n==='painel_foco'?['semana']:['id'];const x=(DB[n]||(DB[n]=[])).find(y=>K.every(k=>y[k]===r[k]));if(x)Object.assign(x,r);else DB[n].push({...r})}return ok({error:null})}ok({data:JSON.parse(JSON.stringify((DB[n]||[]).filter(r=>ver(r)&&F.every(f=>f(r))))),error:null})},15)).then(a,b)}};return o};
SB={from:q,rpc:()=>Promise.resolve({data:[],error:null}),functions:{invoke:()=>Promise.resolve({data:null,error:{}})},auth:{getSession:()=>Promise.resolve({data:{session:{user:{id:'u',email:'x@y'},expires_at:9e9}}}),refreshSession:()=>Promise.resolve({data:{session:{}}}),signOut:()=>Promise.resolve({}),signInWithPassword:({password})=>{if(password==='Certa1!x'){senha=true;return Promise.resolve({error:null})}return Promise.resolve({error:{message:'Invalid login credentials'}})}}};`;
(async()=>{const b=await chromium.launch(),R=[];
for(const [nm,W] of (process.env.SO?[[process.env.SO,+process.env.SO]]:[['360',360],['390',390],['1280',1280]])){
 const ctx=await b.newContext({viewport:{width:W,height:844},isMobile:W<800,hasTouch:W<800,deviceScaleFactor:SH?2:1});await ctx.route(/wa\.me|supabase\.co|instagram/,r=>r.abort());
 const p=await ctx.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.route(/index\.html/,async r=>{const res=await r.fetch();let t=await res.text();t=t.replace('<script>\n{\nconst $=','<script>\n{\nwindow.__ev=s=>eval(s);const $=').replace(/const SB=/,'let SB=');await r.fulfill({response:res,body:t})});
 await p.goto(URL+'#entrar');await p.waitForFunction(()=>window.__ev);const ev=s=>p.evaluate(s=>window.__ev(s),s),w=n=>p.waitForTimeout(n);
 const t=(n,ok,d)=>{R.push(!!ok);console.log(ok?'OK    ':'FALHOU',nm,n,ok?'':JSON.stringify(d))};
 const foto=async n=>{if(SH)await p.screenshot({path:`${SH}/${n}-${nm}.png`,fullPage:true})};
 const vai=async h=>{await ev(`location.hash='${h}'`);await w(200)},txt=()=>p.innerText('.view.on'),db=(n,f)=>p.evaluate(([n,f])=>window.__db[n].filter(r=>Object.entries(f).every(([k,v])=>r[k]===v)),[n,f]);
 const larg=async n=>t('nada sai da tela em '+n,await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&![...document.querySelectorAll('.view.on .pnw *')].some(e=>{const r=e.getBoundingClientRect();return r.width&&(r.right>innerWidth+1||r.left<-1)})));
 await ev(FAKE);await ev(`user={cons:true,real:true,lg:null,nm:'Ademar'};pdReal=[];location.hash='direcao';route()`);await w(300);
 t('abre no Painel com os seis temas',await p.locator('.view.on .pnct').count()===6);t('mostra o foco anterior',/Foco antigo/.test(await txt()));
 await p.fill('#pnFo','Fechar a data de João Pessoa');await p.locator('#pnFo').blur();await w(120);
 t('foco salvo na segunda-feira da semana',(await p.evaluate(()=>window.__db.painel_foco)).some(r=>r.texto==='Fechar a data de João Pessoa'&&new Date(r.semana+'T12:00').getDay()===1));
 await vai('d-c79');const inp=(k,c)=>p.locator(`.view.on [data-pnf="${k}"][data-c="${c}"]`);
 await inp('c79|silver','numero').fill('10');await inp('c79|silver','meta_2027').fill('20');await p.locator('.view.on [data-pnf="c79|silver"][data-v="atencao"]').click();await w(150);
 let r=(await db('painel_frentes',{tema:'c79',frente:'silver'}))[0]||{};t('número, meta e status salvos',r.numero===10&&r.meta_2027===20&&r.status==='atencao',r);
 await inp('c79|silver','numero').fill('abc');await inp('c79|silver','numero').blur();await w(80);t('texto no lugar do número não apaga o que havia',(await db('painel_frentes',{tema:'c79',frente:'silver'}))[0].numero===10);
 await ev('pnDraw(1)');await inp('c79|silver','anotacoes').fill('Turma nova <b>em março</b>');await w(1500);t('anotação salva enquanto escreve',/março/.test((await db('painel_frentes',{frente:'silver'}))[0].anotacoes||''));
 const nv=p.locator('.view.on [data-nivset="Silver"]').first(),k=await nv.getAttribute('data-k'),nome=await nv.getAttribute('data-n');await nv.click();await w(100);t('marca o mentorado como Silver',await ev(`consS().ctr['${k}'].niv`)==='Silver');
 await ev(`window.__t=consS().ctr['${k}'].valor`);t('aluno aparece na lista do Silver',(await p.locator('.view.on section[aria-label*="Silver"] .pnls').innerText()).includes(nome));await larg('Código 79');await foto('2-c79');
 await p.locator('.view.on section[aria-label*="Silver"] [data-pncli]').first().click();await w(500);t('tocar no aluno abre a ficha dele, com Silver marcado',await p.getAttribute('#bEdit [data-nivset="Silver"]','aria-pressed')==='true');await ev('bClose()');await w(200);
 await vai('d-sete9');t('botão da plataforma interna',await p.locator('.view.on a[href="https://www.sete9cozinhas.com.br"]').count()===1);
 await p.locator('.view.on [data-pnaj="sete9|burgueria"]').click();await inp('sete9|burgueria','nome_numero').fill('Faturamento do mês');await inp('sete9|burgueria','unidade').selectOption('r');await w(100);await inp('sete9|burgueria','numero').fill('80.000');await inp('sete9|burgueria','numero').blur();await w(120);
 r=(await db('painel_frentes',{frente:'burgueria'}))[0]||{};t('muda o que o número mede e mostra em reais',r.numero===80000&&r.unidade==='r'&&/R\$\s80\.000/.test(await inp('sete9|burgueria','numero').inputValue()),r);
 await p.locator('.view.on [data-pnla="sete9|dark"]').click();await p.fill('.view.on [data-pnlf] [name=u]','javascript:alert(1)');await p.click('.view.on [data-pnlf] [type=submit]');t('recusa link perigoso',/Confira o endereço/.test(await txt()));
 await p.fill('.view.on [data-pnlf] [name=u]','exemplo.com.br/painel');await p.fill('.view.on [data-pnlf] [name=t]','Painel da cozinha');await p.click('.view.on [data-pnlf] [type=submit]');await w(120);t('guarda link',((await db('painel_frentes',{frente:'dark'}))[0].links||[])[0]?.u==='https://exemplo.com.br/painel');
 await p.click('.view.on [aria-label="Tirar o link Painel da cozinha"]');await w(80);await p.click('.undot button');await w(120);t('tirar link tem Desfazer',(await db('painel_frentes',{frente:'dark'}))[0].links.length===1);await larg('Sete9');await foto('3-sete9');
 await vai('d-conteudos');await p.fill('.view.on [data-pnin] input','Planilha de CMV');await p.click('.view.on [data-pnin] button');await w(120);await p.locator('.view.on [data-pni][data-c="numero"]').fill('40');await p.locator('.view.on [data-pni][data-c="numero"]').blur();await w(120);
 t('produto com vendas salvo e somado',(await db('painel_itens',{nome:'Planilha de CMV'}))[0]?.numero===40&&/40 vendas/.test(await txt()));await larg('Conteúdos');await foto('4-conteudos');
 await ev(`kPut('pb1','ev',{t:'PBNSN Geral',cat:'eve',ad:true,d:kAdd(kHj(),30),d2:kAdd(kHj(),30)});kPut('ou1','ev',{t:'Palestra Sebrae',cat:'eve',ad:true,d:kAdd(kHj(),20),d2:kAdd(kHj(),20)})`);await vai('d-pbn');t('eventos vêm do Calendário, só os do Produto Bom',/PBNSN Geral/.test(await txt())&&!/Sebrae/.test(await txt()));await foto('5-pbn');
 await p.click('.view.on [data-pnen]');await w(300);t('marcar evento já abre com a categoria Produto Bom',await p.evaluate(()=>location.hash)==='#cal'&&await p.getAttribute('#klD [data-kfc=pbn]','aria-pressed')==='true');await ev('kFecha()');
 await vai('d-news');await larg('Newsletter');
 await vai('d-pessoal');t('Vida Pessoal pede a senha',await p.locator('#pnPw').count()===1&&!/Minhas metas/.test(await txt()));await p.fill('#pnSe','errada');await p.click('#pnPw button');await w(100);t('senha errada não abre',/Senha incorreta/.test(await txt()));
 await foto('6-senha');await p.fill('#pnSe','Certa1!x');await p.click('#pnPw button');await w(250);t('senha certa abre',/Minhas metas/.test(await txt()));
 await p.fill('.view.on [data-pnin] input','Correr 5 km');await p.click('.view.on [data-pnin] button');await w(120);await foto('7-pessoal');await larg('Vida Pessoal');
 await p.evaluate(()=>window.__ctl.senha(false));await p.locator('.view.on [data-pni][data-c="numero"]').fill('3');await p.locator('.view.on [data-pni][data-c="numero"]').blur();await w(200);t('passou 1 hora: pede a senha de novo sem perder o que escreveu',await p.locator('#pnPw').count()===1);
 await p.fill('#pnSe','Certa1!x');await p.click('#pnPw button');await w(300);t('o que faltava salvar foi salvo',(await db('painel_itens',{nome:'Correr 5 km'}))[0]?.numero===3);
 await vai('direcao');t('ao sair, tranca e limpa a memória',await ev(`!PN.pes&&!Object.values(PN.I).some(x=>x.tema==='pessoal')&&!document.querySelector('#v-d-pessoal .pnw')`));
 t('início soma, mostra status e o dinheiro',/10 de 20 alunos e clientes/.test(await txt())&&/Atenção/.test(await txt())&&/R\$\s80\.000/.test(await txt()),await txt());await larg('Início');await foto('1-inicio');
 await p.evaluate(()=>window.__ctl.falha(true));await vai('d-news');await inp('news|geral','numero').fill('900');await inp('news|geral','numero').blur();await w(150);t('sem internet avisa que não salvou',/Não foi possível salvar/.test(await p.innerText('#rtSt')));
 await p.evaluate(()=>window.__ctl.falha(false));await ev('pnFlush()');await w(150);t('e salva quando volta',(await db('painel_frentes',{tema:'news'}))[0]?.numero===900);
 t('nada do painel fica guardado no aparelho',await p.evaluate(()=>!Object.values(localStorage).some(v=>/Correr 5 km|João Pessoa"|Faturamento do mês/.test(v))));
 if(W<800){await p.click('#mnb');await w(350)}if(SH)await p.screenshot({path:`${SH}/8-menu-${nm}.png`});
 const M=(await p.evaluate(()=>[...document.querySelectorAll('#nav a')].filter(a=>a.getBoundingClientRect().width).map(a=>a.textContent.trim()))).join('|');t('menu',M==='Início do painel|Código 79|Calendário|Clientes|Pedidos de acesso|Uso do portal|Conteúdos Digitais|Sete9 Cozinhas|Produto Bom|Newsletter|Vida Pessoal',M);if(W<800){await p.keyboard.press('Escape');await w(250)}
 // quem não é o Ademar
 await ev(`user={cons:true,real:true,lg:'caly',nm:'Caly'};location.hash='direcao';route()`);await w(150);t('equipe do consultor não abre o Painel',await p.evaluate(()=>location.hash)==='#clientes'&&!/Vida Pessoal|Painel de Direção/.test(await p.evaluate(()=>document.querySelector('#nav').textContent)));
 for(const [q,u] of [['cliente',`{c:CLIENTES[0]}`],['funcionário',`{c:CLIENTES[0],ger:{id:1,nome:'Ana',perms:['estoque']}}`]]){let bad=[];for(const h of ['direcao','d-c79','d-pessoal']){await ev(`user=${u};location.hash='${h}';route()`);await w(80);const x=await p.evaluate(()=>location.hash);if(/direcao|d-/.test(x))bad.push(x)}t(q+' não abre o Painel',!bad.length,bad)}
 t('sem erro de JavaScript',!errs.length,errs);await ctx.close()}
console.log(R.filter(Boolean).length+' de '+R.length+' passaram.');await b.close();process.exit(R.every(Boolean)?0:1)})().catch(e=>{console.error(e);process.exit(1)});
