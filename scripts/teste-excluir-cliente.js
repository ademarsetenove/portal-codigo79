/* Excluir cliente (22/12). Rodar: `python3 -m http.server 8079` na pasta do projeto e `node scripts/teste-excluir-cliente.js` (prints na pasta SHOTS, se definida). */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html', SH = process.env.SHOTS;
(async()=>{const b=await chromium.launch(),R=[];
for(const [nm,W] of [['celular',390],['computador',1280]]){
 const ctx=await b.newContext({viewport:{width:W,height:844},isMobile:W<800,hasTouch:W<800,deviceScaleFactor:2});await ctx.route(/wa\.me|supabase\.co|googleapis|instagram/,r=>r.abort());
 const p=await ctx.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.route(/index\.html/,async r=>{const res=await r.fetch();let t=await res.text();t=t.replace('<script>\n{\nconst $=','<script>\n{\nwindow.__ev=s=>eval(s);const $=').replace('const SB=REAL?','let SB=REAL?');await r.fulfill({response:res,body:t})});
 await p.goto(URL+'#entrar');await p.waitForFunction(()=>window.__ev);const ev=s=>p.evaluate(s=>window.__ev(s),s),w=n=>p.waitForTimeout(n);
 const t=(n,ok,d)=>{R.push(!!ok);console.log(ok?'OK    ':'FALHOU',nm,n,ok?'':JSON.stringify(d))};
 const foto=async n=>{if(SH)await p.screenshot({path:`${SH}/${n}-${nm}.png`})};
 // banco de mentira: guarda as chamadas e responde como o de verdade
 await ev(`window.__db={calls:[],falha:'',exc:[],cons:null,cli:CLIENTES.filter(c=>c.cnpj!==MASTER).slice(0,3).map(c=>({cnpj:c.cnpj,nome:c.nome,dono:c.dono,cidade:'Recife',uf:'PE',com_acesso:true,socios:1}))};
  SB={rpc:async(f,a)=>{const D=window.__db;D.calls.push([f,a]);if(D.falha===f)return {error:{message:'x'}};
    if(f==='consultor_cliente_excluir')D.exc.push(a.p_cnpj);if(f==='consultor_cliente_restaurar')D.exc=D.exc.filter(x=>x!==a.p_cnpj);
    if(f==='consultor_clientes')return {data:D.cli.filter(c=>!D.exc.includes(c.cnpj))};
    if(f==='consultor_clientes_excluidos')return {data:D.cli.filter(c=>D.exc.includes(c.cnpj)).map(c=>({cnpj:c.cnpj,nome:c.nome,excluido_em:new Date().toISOString()}))};return {data:[]}},
   from:n=>{const q={};['select','eq','in','order','limit','gte','update','is'].forEach(k=>q[k]=()=>q);q.upsert=async r=>{if(n==='consultor_dados'&&r.k==='cons')window.__db.cons=JSON.parse(JSON.stringify(r.dados));return {}};q.maybeSingle=async()=>({data:null});q.then=(ok,no)=>Promise.resolve({data:n==='consultor_dados'&&window.__db.cons?[{k:'cons',dados:JSON.parse(JSON.stringify(window.__db.cons))}]:[]}).then(ok,no);return q}}`);
 await ev(`user={cons:true,real:true};consLoadReal()`);
 const cn=await ev(`CLIENTES[0].cnpj`),nome=await ev(`CLIENTES[0].nome`),ord=await ev(`CLIENTES.map(c=>c.nome).join()`),key=await ev(`ymK(addD(0).getFullYear(),addD(0).getMonth())`);
 await ev(`Object.assign(ctrS(CLIENTES[0]),{valor:1500,ini:iso(addD(-90)),pg:{'${key}':iso(addD(0))}});location.hash='clientes';route()`);await w(400);
 const naLista=()=>ev(`$('#clL').innerText.includes(${JSON.stringify(nome)})`),dre=()=>ev(`gcRec('${key}').tot`),antes=await dre();
 const abre=async()=>{await ev(`abrirCli(CLIENTES.findIndex(c=>c.cnpj==='${cn}'))`);await w(300);await p.locator('#bEdit [data-exask]').scrollIntoViewIfNeeded();await w(150)};
 await abre();await foto('1-botao');await p.click('#bEdit [data-exask]');await w(300);await foto('2-confirmar');
 t('pergunta antes e não chama o banco',await ev(`!__db.calls.some(c=>c[0]==='consultor_cliente_excluir')`)&&/deixam de entrar/.test(await p.innerText('.excf')));
 t('confirmação cabe na tela',await p.evaluate(()=>{const r=document.querySelector('.excf').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight+1}));
 await p.click('[data-exno]');t('Cancelar volta o botão',await p.locator('#bEdit [data-exask]').count()===1);
 await ev(`__db.falha='consultor_cliente_excluir'`);await p.click('#bEdit [data-exask]');await p.click('[data-exok]');await w(200);
 t('sem internet: avisa e não tira da lista',/Não consegui excluir/.test(await p.innerText('.excf .err'))&&await naLista());
 await ev(`__db.falha=''`);await p.click('[data-exok]');await w(400);await foto('3-excluido');
 t('sai da lista e desliga no banco',!(await naLista())&&await ev(`__db.exc.join()`)===cn);
 t('não vira cliente "sem plataforma"',!(await ev(`Object.values(fcS()).some(f=>f.cnpj==='${cn}')`)));
 t('o que ele já pagou continua no DRE',await dre()===antes&&antes>=1500,[antes,await dre()]);
 await p.click('.undot button');await w(400);
 t('Desfazer devolve no mesmo lugar',await naLista()&&await ev(`CLIENTES.map(c=>c.nome).join()`)===ord&&await ev(`__db.exc.length`)===0);
 await abre();await p.click('#bEdit [data-exask]');await p.click('[data-exok]');await ev(`cdSched('cons')`);await w(1500);
 await ev(`consLoadReal().then(()=>{Object.keys(exMem).forEach(k=>delete exMem[k]);clientes()})`);await w(300); // como se tivesse aberto o portal outro dia
 t('continua excluído ao reabrir',!(await naLista()));
 await p.click('[data-clf="exc"]');await w(200);await ev(`document.querySelector('.undot')?.remove()`);await foto('4-excluidos');
 t('cadastrar o mesmo CNPJ aponta para Excluídos',/Excluídos/.test(await ev(`fcValida({nome:'Teste',cnpj:'${cn}'},false)`)));
 await p.click('[data-exback]');await w(600);
 t('Trazer de volta',await naLista()&&await ev(`CLIENTES.some(c=>c.cnpj==='${cn}')&&ctrS(CLIENTES.find(c=>c.cnpj==='${cn}')).valor`)===1500&&await ev(`!Object.keys(exS()).length`));
 // cliente sem plataforma
 await ev(`fcS().fx={id:'fx',nome:'Cantina Sem Portal',cnpj:'',s1:'Ana',wpp:'',end:{},freq:'',dow:1};consSave();clFil='todos';clientes();fcOpen('fx')`);await w(300);
 const n0=await ev(`__db.calls.filter(c=>/excluir$/.test(c[0])).length`);await p.click('#bEdit [data-exask]');await p.click('[data-exok]');await w(300);
 t('sem plataforma: exclui sem mexer em acesso',!(await ev(`!!fcS().fx`))&&await ev(`__db.calls.filter(c=>/excluir$/.test(c[0])).length`)===n0);
 await p.click('.undot button');await w(300);t('sem plataforma: Desfazer',await ev(`!!fcS().fx`));
 t('conta principal e equipe comercial não têm o botão',await ev(`exH(MASTER)===''&&(user.lg='caly',exH('${cn}')==='')`));
 t('sem erro de JavaScript',!errs.length,errs);await ctx.close()}
console.log(R.filter(Boolean).length+' de '+R.length+' passaram.');await b.close();process.exit(R.every(Boolean)?0:1)})();
