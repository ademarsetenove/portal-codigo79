/* Teste de 20/12 (teste completo): sessão que expira no meio do uso. Antes o portal dizia "Sem internet" e tentava salvar sem login para sempre.
   Como rodar: `python3 -m http.server 8079` e `node scripts/teste-sessao.js`. Usa o banco de mentira do teste-atualizar.js. */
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
  /* sessão cai no meio do uso (como em 19/12 às 18h16 no Mac) */
  await p.evaluate(() => { window.__DB.calls.length = 0; const A = window.supabase.createClient().auth; A.getSession = async () => ({ data: { session: null } }); A.refreshSession = async () => ({ data: { session: null }, error: { message: 'Invalid Refresh Token' } }); });
  await ev(`(()=>{const c=user.c,E=estS(c);E.it.find(x=>x.id==='a1').q=9;save(c);pushNow(c)})()`); await p.waitForTimeout(1500);
  const calls = await p.evaluate(() => window.__DB.calls.slice());
  t('sem sessão o portal não tenta gravar no banco sem login', !calls.some(x => /estado:(upsert|update)/.test(x)));
  const bar = await p.evaluate(() => document.querySelector('.pendbar')?.innerText || '');
  t('aparece "Sua sessão expirou" com o botão Entrar de novo (não "Sem internet")', /Sua sessão expirou/.test(bar) && /Entrar de novo/.test(bar) && !/Sem internet/.test(bar));
  t('o que foi feito fica guardado neste aparelho para ir depois do login', await ev(`pendHas(user.c.cnpj)`));
  await p.evaluate(() => document.querySelector('[data-pendlogin]').click()); await p.waitForTimeout(600);
  t('Entrar de novo leva para a tela de login', await ev(`!user&&location.hash==='#entrar'`));
  t('e o pendente continua guardado depois de sair', await ev(`pendHas('${CN}')`));
  t('sem erro no console', !erros.length);
  if (erros.length) console.log(erros.slice(0, 5));
  console.log(`\n${ok} de ${ok + falhou} passaram.`);
  await b.close(); process.exit(falhou ? 1 : 0);
})();