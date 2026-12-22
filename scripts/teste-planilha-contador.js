/* Planilha do mês para o contador (22/12): Excel com impostos, DRE, gastos, vendas, compras, CMV, estoque e fichas.
   Rodar: `python3 -m http.server 8079` na pasta do projeto e `node scripts/teste-planilha-contador.js` (SHOTS=pasta guarda prints e a planilha). */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), vm = require('vm');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html', SH = process.env.SHOTS;
const ctxV = {}; vm.createContext(ctxV); vm.runInContext(fs.readFileSync(path.join(__dirname, '../vendor/xlsx.mini.min.js'), 'utf8') + ';this.XLSX=XLSX', ctxV);
const le = f => { const w = ctxV.XLSX.read(fs.readFileSync(f).toString('base64'), { type: 'base64' }), o = {}; w.SheetNames.forEach(n => o[n] = ctxV.XLSX.utils.sheet_to_json(w.Sheets[n], { header: 1, raw: true, defval: '' })); return o };
const TUDO = ['caixa','estcmv','treino','financeiro','fichasifood','dia','pessoas','gerente','acessos','whats','equipe','eqlinks'];
(async()=>{const b=await chromium.launch();let R=[];
await Promise.all([['celular',390],['celular-pequeno',360],['computador',1280]].filter(x=>!process.env.LARG||+process.env.LARG===x[1]).map(async([nm,W])=>{
 const t=(n,ok,d)=>{R.push(!!ok);console.log(ok?'OK    ':'FALHOU',nm,n,ok?'':JSON.stringify(d))};
 const ctx=await b.newContext({viewport:{width:W,height:844},isMobile:W<800,hasTouch:W<800,deviceScaleFactor:2,acceptDownloads:true});await ctx.route(/wa\.me|supabase\.co|googleapis|instagram/,r=>r.abort());
 const p=await ctx.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/ERR_FAILED|Failed to load/.test(m.text()))errs.push(m.text())});
 await p.route(/index\.html/,async r=>{const q=await r.fetch();let x=await q.text();x=x.replace('<script>\n{\nconst $=','<script>\n{\nwindow.__ev=s=>eval(s);const $=');await r.fulfill({response:q,body:x})});
 await p.goto(URL+'#entrar');await p.waitForFunction(()=>window.__ev);const ev=s=>p.evaluate(s=>window.__ev(s),s);
 await p.evaluate(()=>{new MutationObserver(()=>document.querySelectorAll('body>.dcpo').forEach(x=>x.remove())).observe(document.body,{childList:true})});
 const ir=async h=>{await ev(`location.hash='${h}';route()`);await p.waitForTimeout(350)},foto=async n=>{if(SH){await p.waitForTimeout(700);await p.screenshot({path:`${SH}/${n}-${nm}.png`})}};
 const baixa=async()=>{const d=p.waitForEvent('download',{timeout:8000}).catch(()=>null);await p.evaluate(()=>document.querySelector('[data-pcgo]').click());const x=await d;if(!x)return {erro:await p.evaluate(()=>document.querySelector('#pcE')?.textContent)};const f=await x.path();if(SH)fs.copyFileSync(f,`${SH}/${nm}-${Object.keys(le(f)).length}-${x.suggestedFilename()}`);return {nome:x.suggestedFilename(),S:le(f)}};
 const cn=await ev(`CLIENTES.find(c=>c.cnpj!==MASTER&&!c.novo&&!c.demo).cnpj`);
 await ev(`invLock=()=>null;ABERTOS=${JSON.stringify(TUDO)};user={c:CLIENTES.find(c=>c.cnpj==='${cn}')}`);
 /* mês passado com vendas do Cardápio Web, DAS, gastos, compra e caixa */
 await ev(`(()=>{const c=user.c,k=fzKey(-1),d=n=>k+'-'+String(n).padStart(2,'0'),R=[],F=fzS(c),E=estS(c);
  for(let i=1;i<=20;i++){R.push({criado_em:d(i)+'T19:00:00',status:'closed',tipo:'delivery',canal:'ifood',total:90,desc_ifood:10,desc_loja:5,loja:null,pagamentos:null});R.push({criado_em:d(i)+'T20:00:00',status:'closed',tipo:'delivery',canal:'site',total:100,loja:null,pagamentos:[{m:'pix',v:60},{m:'credit_card',v:40}]});R.push({criado_em:d(i)+'T21:00:00',status:'canceled',tipo:'delivery',canal:'site',total:999,loja:null})}
  c.vrows=R;vendasApply(c,R);const T=taxS(c);T.imp=6;T.ok=1;
  F.gas=[{id:'g1',d:d(20),v:250.5,cat:'Simples Nacional (DAS)',desc:'DAS & <teste>',cp:k,pg:true,ok:true,o:'man',at:1},{id:'g2',d:d(5),v:1200,cat:'Aluguel',desc:'=1+1',pg:false,ok:true,o:'ext',at:2},{id:'g3',d:d(6),v:77,cat:'',desc:'Sem conferir',pg:true,ok:false,o:'ext',at:3}];
  E.mov.push({id:E.it[0].id,t:'in',q:5,p:10,at:fromIso(d(10)).getTime(),o:'NF 123',f:'Fornecedor Teste'});st(c).fornC=[{n:'Fornecedor Teste',cnpj:'11222333000181'}];
  cxdS(c).s.push({id:'x1',tp:'out',v:33,ds:'gelo',d:d(7),at:fromIso(d(7)).getTime(),st:'a',cat:'Outros',quem:'Davi'});eqS(gS(c))[0].n='Pessoa Secreta';eqS(gS(c))[0].sal=1800;st(c).chat=[{t:'conversa secreta'}];save(c)})()`);
 await ir('contador');t('aba Contador tem a planilha',await p.evaluate(()=>/Planilha do mês/.test(document.querySelector('#v-contador .pcc')?.innerText||'')));await foto('1-contador');const antes=await ev(`JSON.stringify(st(user.c))`);
 await p.evaluate(()=>document.querySelector('#v-contador [data-pcab]').click());await p.waitForTimeout(300);
 t('começa no mês passado',await p.inputValue('#pcK')===await ev('fzKey(-1)'));t('equipe começa desmarcada',await p.evaluate(()=>[...document.querySelectorAll('.pcmod input')].filter(x=>!x.checked).map(x=>x.value).join())==='pessoas');await foto('2-janela');
 t('janela sem aperto',!(await p.evaluate(()=>{const o=[],B=document.querySelector('.pcmod .cvbox');if(B.scrollWidth>B.clientWidth+1)o.push('rola');if(B.getBoundingClientRect().height>innerHeight)o.push('alta');B.querySelectorAll('button,label,select').forEach(e=>{const r=e.getBoundingClientRect();if(r.right>innerWidth||r.width<30)o.push(e.innerText)});return o.join()})));
 const A=await baixa();t('baixa o Excel',!!A.S,A.erro);if(!A.S)return;const S=A.S,L=(a,x)=>(S[a]||[]).find(r=>r[0]===x)||[],tx=JSON.stringify(S);
 t('abas na ordem',Object.keys(S).join()==='Resumo,Impostos,DRE,Gastos,A pagar,Caixa,Vendas,Compras,CMV,Estoque,Fichas,Fichas - insumos',Object.keys(S));
 t('faturamento 4.000 com cupom do iFood, cancelado fora',L('Impostos','Faturamento')[1]===4000&&L('Vendas','Total')[4]===4000&&L('Vendas','Total')[7]===40,[L('Impostos','Faturamento'),L('Vendas','Total')]);
 t('DAS lançado vence a estimativa',L('Impostos','Imposto na DRE')[1]===250.5&&L('Impostos','Simples Nacional (DAS)')[2]==='DAS & <teste>',L('Impostos','Imposto na DRE'));
 t('formas de pagamento fecham com o faturamento',S.Impostos.filter(r=>r[0]==='Total').some(r=>r[1]===4000)&&L('Impostos','Pedidos do iFood')[1]===2000);
 t('gasto com = vira texto, sem fórmula',S.Gastos.some(r=>r[4]==='=1+1'));t('gasto sem conferir marcado',S.Gastos.some(r=>r[4]==='Sem conferir'&&r[8]==='Não'));
 t('compra com CNPJ e nota',S.Compras.some(r=>r[1]==='Fornecedor Teste'&&r[2]==='11.222.333/0001-81'&&/123/.test(r[3])&&r[9]===50),S.Compras.slice(3,6));
 t('contas a pagar e caixa',S['A pagar'].some(r=>r[3]===1200)&&S.Caixa.some(r=>r[4]===33));
 t('sem equipe: nada de pessoa nem conversa',!/Pessoa Secreta|conversa secreta/.test(tx));t('avisa que a folha ficou de fora',/Equipe e salários/.test(JSON.stringify(S.Resumo)));
 t('sem undefined, NaN ou HTML',!/undefined|NaN|<b>|\[object/.test(tx),(tx.match(/.{30}(undefined|NaN|<b>|\[object).{30}/)||[])[0]);
 {const X=JSON.parse(antes),Y=JSON.parse(await ev(`JSON.stringify(st(user.c))`)),df=Object.keys({...X,...Y}).filter(k=>JSON.stringify(X[k])!==JSON.stringify(Y[k]));t('dados do dono não mudaram',!df.length&&await ev('!user.ct'),df)}
 /* com a equipe: os mesmos números da tela */
 await ir('financeiro');t('Financeiro tem o botão',await p.evaluate(()=>!!document.querySelector('#fzB [data-pcab]')&&document.documentElement.scrollWidth<=innerWidth+1));await foto('3-financeiro');
 await ev(`fzO=-1;financeiro()`);await p.evaluate(()=>document.querySelector('#fzB [data-pcab]').click());t('abre no mês da tela',await p.inputValue('#pcK')===await ev('fzKey(-1)'));
 await p.evaluate(()=>document.querySelector('.pcmod input[value=pessoas]').click());const B=await baixa();const tela=await ev(`(()=>{const D=fzDre(user.c,fzKey(-1));return [D.fat,D.imp,D.tax,D.cmv,D.fixo,D.vari,D.luc].map(v=>+v.toFixed(2))})()`);
 const lin=n=>(B.S.Resumo.find(r=>String(r[0]).startsWith(n))||[])[1],arq=['Faturamento','Imposto','Taxas de venda','CMV','Custo fixo','Custo variável','Lucro'].map(lin);t('mesmos números da tela DRE',JSON.stringify(arq)===JSON.stringify(tela),[arq,tela]);
 t('com equipe: salário e FGTS',B.S.Equipe&&B.S.Equipe.some(r=>r[0]==='Pessoa Secreta'&&r[2]===1800)&&/eSocial/.test(JSON.stringify(B.S.Equipe)));
 /* mês atual e estoque igual à tela */
 await p.evaluate(()=>document.querySelector('#fzB [data-pcab]').click());await p.selectOption('#pcK',await ev('fzKey(0)'));const C=await baixa(),est=await ev(`+estS(user.c).it.reduce((t,x)=>t+eV(x),0).toFixed(2)`);t('mês atual baixa e o estoque é o da tela',C.S&&Math.abs(C.S.Estoque.find(r=>r[0]==='Total')[7]-est)<.02,[est]);
 await p.evaluate(()=>document.querySelector('#fzB [data-pcab]').click());await p.evaluate(()=>document.querySelectorAll('.pcmod input').forEach(x=>{if(x.checked)x.click()}));await p.evaluate(()=>document.querySelector('[data-pcgo]').click());t('nada marcado: avisa',/Marque/.test(await p.innerText('#pcE')));
 await p.evaluate(()=>document.querySelector('.pcmod input[value=fichas]').click());const G=await baixa();t('só o marcado sai',G.S&&Object.keys(G.S).join()==='Resumo,Fichas,Fichas - insumos'&&!/Aluguel|DAS/.test(JSON.stringify(G.S)),G.S&&Object.keys(G.S));
 /* contador: só o que o dono liberou */
 await ev(`ctVer({n:1,nome:'Carla Nunes',ver:['financeiro','fichas']})`);await p.waitForTimeout(500);await foto('4-inicio-contador');await p.evaluate(()=>document.querySelector('#ctIni [data-pcab]').click());await p.waitForTimeout(200);
 t('contador só vê as partes liberadas',await p.evaluate(()=>[...document.querySelectorAll('.pcmod input')].map(x=>x.value).join())==='financeiro,fichas');t('botão de baixar aparece para o contador',await p.evaluate(()=>document.querySelector('[data-pcgo]').getBoundingClientRect().height>0));
 const H=await baixa();t('planilha do contador sem estoque, vendas, compras e equipe',H.S&&!H.S.Estoque&&!H.S.Vendas&&!H.S.Compras&&!H.S.Equipe&&!!H.S.DRE,H.erro||Object.keys(H.S||{}));
 await ev('vaStop()');await ev(`user={c:user.c,ger:{nome:'Ana',cg:'gerente',perms:['estoque','financeiro'],pv:1,pk2:1,pk3:1,pk4:1}}`);await ir('financeiro');t('gerente não tem o botão',await p.evaluate(()=>!document.querySelector('.view.on [data-pcab]')));
 t('sem erro de JavaScript',!errs.length,errs.slice(0,4));await ctx.close()}));
console.log(R.filter(Boolean).length+' de '+R.length+' passaram.');await b.close();process.exit(R.every(Boolean)?0:1)})();
