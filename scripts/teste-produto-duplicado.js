/* Teste do produto que duplicava ao editar (26/12, queixa do Ademar: "mudando a categoria dele, às vezes ele tá duplicando o produto").
   Como rodar: na pasta do projeto, `python3 -m http.server 8079` e, em outro terminal, `node scripts/teste-produto-duplicado.js`.
   Roda o portal de verdade (?real=1) com um banco de mentira que devolve os campos em outra ordem, como o Postgres faz. W=390 para celular. */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html?real=1', W = +(process.env.W || 1280);
const CN = '59139633000128';

const FAKE = `(()=>{
const DB=window.__DB={estado:null,inv:[],wa:[{id:1,nome:'Davi',tel:'5583999990000',tipos:['recado'],aceite_em:null,recusa_em:null,criado_em:'2026-12-19T10:00:00Z'}],waDelay:5000,calls:[]};
DB.n=0;/* como o Postgres guarda (jsonb): chaves mais curtas primeiro, depois em ordem alfabética */
const pg=v=>Array.isArray(v)?v.map(pg):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort((a,b)=>a.length-b.length||(a<b?-1:1)).map(k=>[k,pg(v[k])])):v;window.__pg=pg;
const now=()=>new Date().toISOString();
function rows(t,o){DB.calls.push(t+':'+o.op);
  if(t==='perfis')return o.single?{cnpj:'${CN}',papel:'dono',nome:'Ademar',socio:1,ativo:true}:[];
  if(t==='clientes')return o.single?{cnpj:'${CN}',nome:'Casa Teste',dono:'Ademar',cidade:'Campina Grande',uf:'PB',segmento:'Hamburgueria',plano:'consultoria'}:[];
  if(t==='estado'){if(o.op==='upsert'||o.op==='update'){DB.n++;DB.estado=Object.assign({},DB.estado,JSON.parse(JSON.stringify(o.val)));DB.estado.dados=pg(DB.estado.dados);DB.estado.atualizado_em=String(DB.estado.atualizado_em).replace('Z','+00:00');return [{cnpj:'${CN}'}]}return o.single?DB.estado:(DB.estado?[DB.estado]:[])}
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
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: W, height: W > 700 ? 900 : 844 }, isMobile: W <= 700, hasTouch: W <= 700 });
  await ctx.route(/supabase\.co|wa\.me/, r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await ctx.route(/vendor\/supabase\.js/, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: FAKE }));
  const p = await ctx.newPage(), erros = []; p.setDefaultTimeout(8000); let bad = 0;
  const t = (n, ok, x) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FALHA ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))) };
  p.on('pageerror', e => erros.push(e.message));
  await p.route(/index\.html/, async r => { const res = await r.fetch(); const x = (await res.text()).replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: x.replace('</head>', '<style>.dcpo{display:none!important}</style></head>') }) });
  await p.goto(URL + '#entrar'); await p.waitForFunction(() => window.__ev && window.__DB);
  await p.evaluate(cn => { window.__DB.estado = { cnpj: cn, atualizado_em: '2026-12-26T12:00:00.000+00:00', dados: window.__pg({ zr: 1, compras: [], contas: [], chat: [], tasks: [], pcats: ['Burgers', 'Entradas', 'Lanches'],
    pratos: [{ n: 'Intenso', p: 57, cn: 'salao', ing: [['Pão', 'un', 2, 2]] }, { n: 'Cheese', p: 34, cn: 'salao', ing: [['Pão', 'un', 1, 2]] }, { n: 'Reino', p: 48, cn: 'salao', ing: [['Pão', 'un', 1, 2]] }],
    prod: [{ n: 'Barbecue', rq: 3, ru: 'kg', ing: [['Goiabada', 'kg', 1, 15]] }], combos: [], est: { it: [], mov: [], cont: [], cats: [], v2: 1, v3: 1, at: 1 } }) } }, CN);
  const ev = s => p.evaluate(s => window.__ev(s), s);
  await p.waitForTimeout(1500);
  if (!(await ev('!!user'))) { await p.fill('#cnpj', CN); await p.fill('#senha', 'Teste1234!'); await p.click('#fLogin button[type=submit]') }
  await p.waitForTimeout(2500); await ev(`fTab='pratos';location.hash='#fichas'`); await p.waitForTimeout(800);
  await p.evaluate(() => [...document.querySelectorAll('button')].filter(b => /^Agora não$/.test(b.textContent.trim()) && b.offsetParent).forEach(b => b.click()));
  const grava = async () => { const n = await p.evaluate(() => window.__DB.n); await p.waitForFunction(n => window.__DB.n > n, n, { timeout: 6000 }).catch(() => {}); await p.waitForTimeout(300) };
  const banco = (k = 'pratos') => p.evaluate(k => window.__DB.estado.dados[k], k), nomes = L => L.map(x => x.n).join();

  /* o caso do Ademar: abre o produto e troca a categoria mais de uma vez, na própria tela */
  const l = p.locator('#fichas .insr:has-text("Intenso")').first(); await (W <= 700 ? l.tap() : l.click()); await p.waitForTimeout(400);
  if (!await p.locator('#fPcS').isVisible()) await p.click('#fEdit .fxed summary');
  for (const k of ['Entradas', 'Lanches', 'Burgers']) { await p.selectOption('#fPcS', k); await grava() }
  let L = await banco(); t('trocar a categoria 3 vezes não duplica no banco', L.length === 3, nomes(L)); t('fica a última categoria', L.find(x => x.n === 'Intenso').cat === 'Burgers', L);
  t('nem na tela', (await ev('st(user.c).pratos.length')) === 3, await ev('st(user.c).pratos.map(x=>x.n).join()')); t('a ficha aberta continua a mesma', (await ev('curRec(user.c).n')) === 'Intenso');
  /* digitar o modo de preparo aos poucos (era o caso do Barbecue da Casa) */
  for (const x of ['Coloca', 'Coloca 1 kg', 'Coloca 1 kg de goiabada']) { await ev(`prodS(user.c)[0].mp=${JSON.stringify(x)};save(user.c)`); await grava() }
  L = await banco('prod'); t('produção própria digitada aos poucos não duplica', L.length === 1 && L[0].mp === 'Coloca 1 kg de goiabada', L);

  /* duas pessoas no mesmo produto */
  const m = (b, l, r, k = 'pratos') => p.evaluate(([b, l, r, k]) => window.__ev('m3')(b, l, window.__pg(r), k), [b, l, r, k]);
  const A = { n: 'A', p: 10, cat: 'x' }, B = { n: 'B', p: 20 }, C = { n: 'C', p: 30 };
  L = await m([A, B], [{ ...A, cat: 'y' }, B], [{ ...A, p: 12 }, B]); t('um muda a categoria e outro o preço: um produto só, com as duas mudanças', L.length === 2 && L[0].cat === 'y' && L[0].p === 12, L);
  L = await m([A, B], [{ ...A, cat: 'y' }, B], [{ ...A, cat: 'z' }, B]); t('os dois mudam a categoria: fica um só', L.length === 2 && L[0].cat === 'y', L);
  L = await m([A, B], [{ ...A, n: 'A2' }, B], [{ ...A, p: 12 }, B]); t('um muda o nome e outro o preço', nomes(L) === 'A2,B' && L[0].p === 12, L);
  L = await m([A, B], [{ ...A, p: 12 }, B], [{ ...A, n: 'A2' }, B]); t('o contrário também', nomes(L) === 'A2,B' && L[0].p === 12, L);
  L = await m([A, B], [A, B, C], [{ ...A, p: 12 }, B, { n: 'D', p: 1 }]); t('produtos novos dos dois lados entram', nomes(L) === 'A,B,C,D' && L[0].p === 12, L);
  L = await m([A, B, C], [A, C], [{ ...A, p: 12 }, B, C]); t('excluir continua excluindo', nomes(L) === 'A,C' && L[0].p === 12, L);
  L = await m([A, B, C], [{ ...A, p: 11 }, B, C], [A, C]); t('o que o outro excluiu não volta', nomes(L) === 'A,C' && L[0].p === 11, L);
  L = await m([A, A, B], [A, B], [A, A, { ...B, p: 9 }]); t('apagar uma de duas repetidas tira só uma', nomes(L) === 'A,B' && L[1].p === 9, L);
  const N = { n: 'Novo combo', p: 1, it: [] }; L = await m([], [{ ...N, p: 5 }], [{ ...N, p: 7 }], 'combos'); t('dois combos novos ainda sem nome não viram um só', L.length === 2, L);
  const G = { n: 2, nome: 'Davi' }; L = await m([G], [{ ...G, tel: '1' }], [{ ...G, visto: 5 }], 'gers'); t('o mesmo gerente mudado nos dois lados não duplica', L.length === 1 && L[0].tel === '1' && L[0].visto === 5, L);
  const M = [{ id: 'a', t: 'in', q: 2, at: 1 }, { id: 'a', t: 'in', q: 2, at: 2 }]; L = await m(M, [...M, { id: 'a', t: 'out', q: 1, at: 3 }], [...M, { id: 'a', t: 'out', q: 1, at: 4 }], 'mov'); t('movimentos do estoque: os dois entram, nenhum repete', L.length === 4, L);
  t('sem erro de JavaScript', !erros.length, erros);
  await b.close(); console.log(bad ? bad + ' falha(s)' : 'TUDO OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
