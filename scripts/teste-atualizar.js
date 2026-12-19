/* Teste da varredura de 19/12 (pedido do Ademar: "muitos problemas de atualizações e links").
   Como rodar: na pasta do projeto, `python3 -m http.server 8079` e, em outro terminal, `node scripts/teste-atualizar.js`.
   Roda o portal de verdade (?real=1) com um banco de mentira dentro do navegador, para provar:
   1. em Fichas técnicas o portal não acha mais que a pessoa está digitando e traz o que outra pessoa salvou;
   2. um aviso aberto (Lembrete do inventário) não segura mais a atualização, mas um campo digitado segura;
   3. o botão Atualizar traz na hora o inventário que a equipe mandou pelo link;
   4. a tela WhatsApp da equipe mostra a equipe antes de a Meta responder;
   5. a tela Pessoas se redesenha sozinha. */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html?real=1';
const CN = '59139633000128'; /* Sete Nove: vê todos os menus (os "Em breve" ficam fechados só para os outros clientes) */

const FAKE = `(()=>{
const DB=window.__DB={estado:null,inv:[],wa:[{id:1,nome:'Davi',tel:'5583999990000',tipos:['recado'],aceite_em:null,recusa_em:null,criado_em:'2026-12-19T10:00:00Z'}],waDelay:5000,calls:[]};
const now=()=>new Date().toISOString();
function rows(t,o){DB.calls.push(t+':'+o.op);
  if(t==='perfis')return o.single?{cnpj:'${CN}',papel:'dono',nome:'Ademar',socio:1,ativo:true}:[];
  if(t==='clientes')return o.single?{cnpj:'${CN}',nome:'Casa Teste',dono:'Ademar',cidade:'Campina Grande',uf:'PB',segmento:'Hamburgueria',plano:'consultoria'}:[];
  if(t==='estado'){if(o.op==='upsert'||o.op==='update'){DB.estado=JSON.parse(JSON.stringify(o.val));return [{cnpj:'${CN}'}]}return o.single?DB.estado:(DB.estado?[DB.estado]:[])}
  if(t==='inv_envios'){if(o.op==='update'){const L=DB.inv.filter(r=>!r.aplicado_em);L.forEach(r=>r.aplicado_em=now());return L.map(r=>({id:r.id,nome:r.nome,q:r.q,n:r.n,at:r.at}))}return []}
  if(t==='wa_contatos')return DB.wa;
  if(t.startsWith('rpc:'))return t==='rpc:meu_lib'?null:[];
  return o.single?null:[]}
function B(t,op){const o={op:op||'select',single:false,val:null};const b={};
  ['select','eq','is','in','gte','lt','lte','gt','not','order','limit','range','neq','or','ilike','contains','match','filter'].forEach(k=>b[k]=function(){return b});
  b.update=v=>{o.op='update';o.val=v;return b};b.upsert=v=>{o.op='upsert';o.val=v;return b};b.insert=v=>{o.op='insert';o.val=v;return b};b.delete=()=>{o.op='delete';return b};
  b.maybeSingle=()=>{o.single=true;return b};b.single=()=>{o.single=true;return b};
  b.then=(res,rej)=>Promise.resolve({data:rows(t,o),error:null}).then(res,rej);b.catch=f=>b.then(null,f);return b}
const C={from:t=>B(t),rpc:(f)=>{const b=B('rpc:'+f);return b},
  auth:{signInWithPassword:async()=>({data:{},error:null}),getSession:async()=>({data:{session:{user:{id:'u1'},access_token:'x'}}}),signOut:async()=>({}),setSession:async()=>({}),refreshSession:async()=>({}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
  functions:{invoke:(n)=>new Promise(r=>setTimeout(()=>r({data:n==='whatsapp'?{configurado:true,modelos:[{name:'recado',status:'APPROVED'}]}:{ok:true},error:null}),n==='whatsapp'?DB.waDelay:50))},
  storage:{from:()=>({upload:async()=>({error:null}),getPublicUrl:()=>({data:{publicUrl:''}}),createSignedUrl:async()=>({data:{signedUrl:''}}),remove:async()=>({})})}};
window.supabase={createClient:()=>C};})();`;

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1366, height: 850 } });
  await ctx.route(/supabase\.co|wa\.me/, r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await ctx.route(/vendor\/supabase\.js/, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: FAKE }));
  const erros = [];
  const p = await ctx.newPage();
  p.on('pageerror', e => { erros.push(e.message); if (process.env.DBG) console.log(e.stack.split('\n').slice(0,4).join(' | ').slice(0,400)) });
  p.on('dialog', d => d.dismiss());
  await p.route(/index\.html/, async r => { const res = await r.fetch(); let t = await res.text(); t = t.replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: t }); });
  await p.addInitScript(() => { localStorage.clear(); });
  await p.goto(URL + '#entrar');
  await p.waitForFunction(() => window.__ev && window.__DB);
  const ev = s => p.evaluate(s => window.__ev(s), s);
  await p.evaluate(cn => { window.__DB.estado = { cnpj: cn, atualizado_em: '2026-12-19T12:00:00.000Z', dados: { zr: 1, compras: [], contas: [], pratos: [], chat: [], tasks: [], est: { it: [{ id: 'a1', n: 'Tomate', cat: 'Hortifruti', q: 2, u: 'kg', pr: 5, min: 1, f: '' }], mov: [], cont: [], cats: [], v2: 1, v3: 1, at: 1 } } }; }, CN);
  await p.waitForTimeout(1500);
  if (!(await ev('!!user'))) { await p.fill('#cnpj', CN); await p.fill('#senha', 'Teste1234!'); await p.click('#fLogin button[type=submit]'); }
  await p.waitForTimeout(2500);
  let ok = 0, falhou = 0;
  const t = (nome, cond) => { if (cond) { ok++; console.log('OK   ', nome) } else { falhou++; console.log('FALHA', nome) } };
  t('entrou como dono no portal de verdade', await ev(`!!(user&&user.real&&user.c&&user.c.cnpj==='${CN}')`));
  await ev(`document.querySelectorAll('.dcpo').forEach(x=>x.remove())`);

  /* 1. Fichas técnicas */
  await ev(`fTab='pratos';location.hash='#fichas'`); await p.waitForTimeout(800);
  await ev(`document.querySelectorAll('.dcpo').forEach(x=>x.remove())`);
  t('1. em Fichas técnicas o portal não acha que a pessoa está digitando', await ev(`!syMexendo()`));
  await p.waitForTimeout(2500); /* espera o próprio salvamento da tela terminar */
  await p.evaluate(() => { window.__DB.calls.length = 0; const D = window.__DB.estado; D.dados = JSON.parse(JSON.stringify(D.dados)); D.dados.est.it.push({ id: 'a2', n: 'Cebola roxa', cat: 'Hortifruti', q: 3, u: 'kg', pr: 4, min: 1, f: '' }); D.atualizado_em = new Date().toISOString(); });
  await ev(`rtSync(true)`); await p.waitForTimeout(800);
  t('1. a atualização automática roda com a pessoa parada em Fichas técnicas', await p.evaluate(() => window.__DB.calls.filter(x => x === 'estado:select').length >= 1));
  t('1. o que o gerente salvou chega na tela de quem está em Fichas técnicas', await ev(`estS(user.c).it.some(x=>x.id==='a2')`));

  /* 2. aviso aberto e campo digitado */
  await ev(`(()=>{const o=document.createElement('div');o.className='dcpo cpop';o.setAttribute('role','dialog');o.setAttribute('aria-modal','true');o.innerHTML='<div class="dcbx"><p>Lembrete</p></div>';document.body.appendChild(o)})()`);
  t('2. aviso aberto (Lembrete do inventário) não segura mais a atualização', await ev(`!syMexendo()`));
  await ev(`document.querySelectorAll('.dcpo').forEach(x=>x.remove())`);
  await ev(`esV='itens';location.hash='#estoque'`); await p.waitForTimeout(800);
  await ev(`document.querySelectorAll('.dcpo').forEach(x=>x.remove())`);
  await ev(`document.querySelector('.view.on').insertAdjacentHTML('beforeend','<input id="tstCampo">')`);
  t('2. campo vazio não segura a atualização', await ev(`!syMexendo()`));
  await p.type('#tstCampo', '12'); await ev(`document.activeElement&&document.activeElement.blur()`);
  t('2. campo em que a pessoa digitou segura a atualização (não perde o que ela digitou)', await ev(`syMexendo()`));
  await ev(`$('#tstCampo').remove()`);
  await ev(`location.hash='#inicio'`); await p.waitForTimeout(600);

  /* 3. Atualizar traz o inventário do link na hora */
  await ev(`envSyncAll(user.c)`); await p.waitForTimeout(300);
  await p.evaluate(() => window.__DB.inv.push({ id: 9, nome: 'Davi', q: { a1: 7 }, n: 1, at: new Date().toISOString(), aplicado_em: null }));
  await ev(`document.querySelectorAll('.dcpo').forEach(x=>x.remove())`);
  await p.click('#who [data-ref]'); await p.waitForTimeout(1500);
  t('3. Atualizar trouxe na hora o inventário que o Davi mandou pelo link (Tomate 7 kg)', await ev(`+estS(user.c).it.find(x=>x.id==='a1').q===7`));
  await ev(`document.querySelectorAll('.dcpo').forEach(x=>x.remove())`);

  /* 4. WhatsApp abre sem esperar a Meta */
  await ev(`location.hash='#whats'`); await p.waitForTimeout(1200);
  const txt = await ev(`$('#waB').innerText`);
  t('4. WhatsApp da equipe mostra a equipe antes de a Meta responder', /Davi/.test(txt) && /Conferindo/.test(txt));
  await p.waitForTimeout(5000);
  const txt2 = await ev(`$('#waB').innerText`);
  t('4. depois a situação da Meta aparece sozinha', /ligado/.test(txt2) && !/Conferindo/.test(txt2));
  await p.evaluate(() => { window.__DB.wa[0].aceite_em = new Date().toISOString(); window.__DB.waDelay = 50; });
  await p.click('#who [data-ref]'); await p.waitForTimeout(1500);
  t('4. Atualizar na tela WhatsApp traz o aceite novo', /Aceitou/.test(await ev(`$('#waB').innerText`)));

  /* 5. Pessoas se redesenha sozinha */
  t('5. Pessoas está na lista de telas que se redesenham', await ev(`typeof viewFn==='function'&&typeof viewFn('pessoas')==='function'`));

  t('sem erro no console', !erros.length);
  if (erros.length) console.log(erros.slice(0, 5));
  console.log(`\n${ok} de ${ok + falhou} passaram.`);
  await b.close(); process.exit(falhou ? 1 : 0);
})();
