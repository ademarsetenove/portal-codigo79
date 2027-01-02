/* Login da equipe criado pelo dono, com senha provisória (02/01/2027).
   Roda a função equipe-login de verdade (o código de supabase/functions) contra um banco de mentira, ligada às telas do dono e da pessoa.
   Como rodar: `python3 -m http.server 8079` na pasta do projeto e `node scripts/teste-login-equipe.js`. Prints: SHOTS=/pasta. Precisa do Node 22.13 ou mais novo. */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), { stripTypeScriptTypes } = require('module');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html?real=1', SHOTS = process.env.SHOTS || '', CN = '59139633000128', esp = t => new Promise(r => setTimeout(r, t));
let ok = 0, falhou = 0; const t = (n, c, x) => { if (c) { ok++; console.log('OK   ', n) } else { falhou++; console.log('FALHA', n, x === undefined ? '' : JSON.stringify(x)) } };

/* ===== servidor de mentira ===== */
const em = n => `${CN}-g${n}@clientes.codigo79.app`, clone = x => JSON.parse(JSON.stringify(x));
const S = { users: [{ id: 'dono', email: `${CN}@clientes.codigo79.app`, pw: 'Dono#2026' }, { id: 'g1', email: em(1), pw: 'Davi#2026' }], convites: [{ id: 1, cnpj: CN, papel: 'gerente', socio: 2, usado_em: null }],
  perfis: [{ user_id: 'dono', cnpj: CN, papel: 'dono', socio: 1, nome: 'Ademar', ativo: true, senha_prov_em: null }, { user_id: 'g1', cnpj: CN, papel: 'gerente', socio: 1, nome: 'Davi Souza', ativo: true, senha_prov_em: null }],
  estado: { cnpj: CN, atualizado_em: '2027-01-02T12:00:00.000Z', dados: { zr: 1, compras: [], contas: [], pratos: [], chat: [], tasks: [], gers: [{ n: 1, nome: 'Davi Souza', code: 'G79-DAVI', rc: 1, senha: null, perms: ['estoque'], cg: 'estoquista', pv: 1, pk2: 1, pk3: 1, pk4: 1 }, { n: 2, nome: 'Rita Alves', code: 'G79-RITA', rc: 1, senha: null, perms: ['estoque'], cg: 'gerente', pv: 1, pk2: 1, pk3: 1, pk4: 1 }] } } };
const entra = (email, pw) => S.users.find(u => u.email === email && u.pw === pw);
function createClient() {
  const from = tb => { let L = S[tb], up = null; const f = []; const run = () => { const R = L.filter(r => f.every(g => g(r))); if (up) R.forEach(r => Object.assign(r, up)); return R };
    const b = { select: () => b, eq: (k, v) => (f.push(r => r[k] === v), b), neq: (k, v) => (f.push(r => r[k] !== v), b), is: (k, v) => (f.push(r => (r[k] ?? null) === v), b), update: v => (up = v, b), insert: v => { L.push({ ativo: true, ...v }); return b }, maybeSingle: async () => ({ data: run()[0] || null, error: null }), then: (a, z) => Promise.resolve({ data: run(), error: null }).then(a, z) }; return b };
  return { from, auth: { getUser: async tk => ({ data: { user: S.users.find(u => u.id === tk) || null } }), signInWithPassword: async ({ email, password }) => ({ data: { session: entra(email, password) ? {} : null } }), signOut: async () => ({}),
    admin: { createUser: async ({ email, password }) => { if (S.users.some(u => u.email === email)) return { data: {}, error: {} }; const u = { id: 'u' + S.users.length, email, pw: password }; S.users.push(u); return { data: { user: u } } }, updateUserById: async (id, { password }) => { S.users.find(u => u.id === id).pw = password; return {} }, deleteUser: async id => { S.users = S.users.filter(u => u.id !== id); return {} } } } } }
let handler; new Function('createClient', 'Deno', stripTypeScriptTypes(fs.readFileSync(path.join(__dirname, '../supabase/functions/equipe-login/index.ts'), 'utf8').replace(/^import .*$/m, '')))(createClient, { serve: h => handler = h, env: { get: () => 'x' } });
const chama = async (uid, body) => { const r = await handler(new Request('http://x', { method: 'POST', headers: uid ? { Authorization: 'Bearer ' + uid } : {}, body: JSON.stringify(body) })); return { s: r.status, b: await r.json() } };
const membro = uid => S.perfis.some(p => p.user_id === uid && p.ativo && (p.papel === 'dono' || !p.senha_prov_em)); // a mesma regra de cnpj_membro()
/* o que a página pede ao "banco" */
async function ponte({ k, uid, a }) {
  if (k === 'login') { const u = entra(a.email, a.password); return u ? { uid: u.id, email: u.email } : null }
  if (k === 'fn') return a.nome === 'equipe-login' ? chama(uid, a.body) : { s: 200, b: { ok: true } };
  if (k === 'rpc') { if (a.nome === 'gerentes_n') return Math.max(0, ...S.perfis.filter(p => p.papel === 'gerente').map(p => p.socio)); if (a.nome === 'equipe_liberada') return true; if (a.nome === 'gerentes_situacao' && uid === 'dono') return S.perfis.filter(p => p.papel === 'gerente').map(p => ({ n: p.socio, ativo: p.ativo, prov: !!p.senha_prov_em, cod: S.convites.some(c => c.socio === p.socio && !c.usado_em) })); if (a.nome === 'convite_gerente') { S.convites.push({ id: 9, cnpj: CN, papel: 'gerente', socio: a.args.p_n, usado_em: null }); return { codigo: 'G79-NOVO', n: a.args.p_n } } return null }
  if (k === 'tb') { if (a.t === 'perfis') return clone(S.perfis.filter(p => p.user_id === uid)); if (!membro(uid)) return []; if (a.t === 'clientes') return [{ cnpj: CN, nome: 'Casa Teste', dono: 'Ademar', cidade: 'Campina Grande', uf: 'PB', segmento: 'Hamburgueria', plano: 'consultoria' }]; if (a.t === 'estado') { if (a.op !== 'select') { S.estado = { ...S.estado, ...clone(a.val) }; return [{ cnpj: CN }] } return [clone(S.estado)] } return [] } }
const FAKE = `(()=>{const ses=()=>JSON.parse(sessionStorage.getItem('fk')||'null'),P=(k,a)=>window.__ponte({k,uid:(ses()||{}).uid,a});
function B(t){const o={t,op:'select',val:null};let one=false;const b={};['select','eq','is','in','gte','lt','lte','gt','not','order','limit','range','neq','or','ilike','contains','match','filter'].forEach(k=>b[k]=()=>b);['update','upsert','insert'].forEach(k=>b[k]=v=>{o.op=k;o.val=v;return b});b.delete=()=>{o.op='delete';return b};b.maybeSingle=b.single=()=>{one=true;return b};b.then=(r,j)=>P('tb',JSON.parse(JSON.stringify(o))).then(d=>({data:one?d[0]||null:d,error:null})).then(r,j);b.catch=f=>b.then(null,f);return b}
const C={from:B,rpc:(nome,args)=>{const b={range:()=>b,then:(r,j)=>P('rpc',{nome,args:args||{}}).then(d=>({data:d,error:null})).then(r,j),catch:f=>b.then(null,f)};return b},
auth:{signInWithPassword:async a=>{const u=await P('login',a);if(!u)return {data:{},error:{message:'Invalid login credentials'}};sessionStorage.setItem('fk',JSON.stringify(u));return {data:{},error:null}},getSession:async()=>({data:{session:ses()?{user:{id:ses().uid,email:ses().email},access_token:'x'}:null}}),signOut:async()=>{sessionStorage.removeItem('fk');return {}},setSession:async()=>({}),refreshSession:async()=>({}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
functions:{invoke:async(nome,x)=>{const r=await P('fn',{nome,body:(x||{}).body||{}});return r.s===200?{data:r.b,error:null}:{data:null,error:{context:{json:async()=>r.b}}}}},storage:{from:()=>({upload:async()=>({}),getPublicUrl:()=>({data:{publicUrl:''}}),createSignedUrl:async()=>({data:{}}),remove:async()=>({})})}};window.supabase={createClient:()=>C}})();`;

(async () => {
  /* ===== regras do servidor ===== */
  const P = 'Queijo-Tomate-4827'; let r;
  t('sem login: recusa', (await chama('', { acao: 'criar', n: 3, nome: 'X', senha: P })).s === 401);
  t('pessoa da equipe não cria login', (await chama('g1', { acao: 'criar', n: 3, nome: 'X', senha: P })).s === 403);
  t('senha fraca: recusa', (await chama('dono', { acao: 'criar', n: 3, nome: 'X', senha: '123' })).s === 400);
  t('senha igual à de outra pessoa: recusa', (await chama('dono', { acao: 'criar', n: 3, nome: 'X', senha: 'Davi#2026' })).s === 400 && S.users.length === 2);
  t('quem já tem senha própria não troca por aqui', (await chama('g1', { acao: 'trocar', atual: 'Davi#2026', senha: P })).s === 400);

  const b = await chromium.launch(), erros = [];
  const abre = async (W, url) => { const ctx = await b.newContext({ viewport: { width: W, height: 844 }, isMobile: W < 800, hasTouch: W < 800, deviceScaleFactor: SHOTS ? 2 : 1, timezoneId: 'America/Fortaleza', locale: 'pt-BR' });
    await ctx.route(/supabase\.co|wa\.me|googleapis/, r => r.abort()); await ctx.route(/vendor\/supabase\.js/, r => r.fulfill({ contentType: 'text/javascript', body: FAKE }));
    await ctx.route(/index\.html/, async r => { const res = await r.fetch(); let x = await res.text(); x = x.replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: x }) });
    const p = await ctx.newPage(); p.on('pageerror', e => erros.push(e.message)); await p.exposeFunction('__ponte', ponte); await p.goto(url); await p.waitForFunction(() => window.__ev); await esp(1200);
    const foto = async (n, s) => { if (!SHOTS) return; await p.evaluate(s => { document.querySelectorAll('.dcpo,.undot,.mini').forEach(x => x.remove()); if (s) document.querySelector(s).scrollIntoView({ block: 'center' }) }, s); await esp(1200); await p.screenshot({ path: `${SHOTS}/${n}.png` }) };
    const larg = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1); return { p, foto, larg, ev: s => p.evaluate(s => window.__ev(s), s), limpa: () => p.evaluate(() => document.querySelectorAll('.dcpo').forEach(x => x.remove())) } };
  const entrar = async (o, papel, pw) => { await o.p.click(papel); await o.p.fill('#cnpj', CN); await o.p.fill('#senha', pw); await o.p.click('#fLogin button[type=submit]'); await esp(1500) };

  /* ===== dono, no celular ===== */
  const D = await abre(390, URL + '#entrar'); await entrar(D, '#rlP', 'Dono#2026'); await D.ev(`invLock=()=>null;location.hash='acessos';route()`); await esp(800); await D.limpa();
  const card = n => D.p.evaluate(n => [...document.querySelectorAll('#tGer .gc')].find(x => x.textContent.includes(n))?.querySelector('.gch').innerText || '', n);
  t('dono vê "Acesso ativo" de quem já entrou', /Acesso ativo/.test(await card('Davi')), await card('Davi'));
  t('quem tem código esperando continua "Aguardando"', /Aguardando/.test(await card('Rita')));
  const prov = await D.p.inputValue('#gPw'); t('senha provisória já vem pronta e forte', /^[A-Z][a-z]+-[A-Z][a-z]+-\d{4}$/.test(prov), prov);
  await D.p.click('[data-gpwn=gPw]'); t('Gerar outra muda a senha', await D.p.inputValue('#gPw') !== prov);
  await D.p.click('#gBtL'); t('pede o nome', /nome/.test(await D.p.innerText('#gErr')));
  await D.p.fill('#gNome', 'Rangel Lima'); await D.p.fill('#gWa', '83999998888'); await D.p.fill('#gPw', 'Davi#2026'); await D.p.click('#gBtL'); await esp(400);
  t('erro do servidor aparece e o formulário não se perde', /Escolha outra/.test(await D.p.innerText('#gErr')) && await D.p.inputValue('#gNome') === 'Rangel Lima' && !(await card('Rangel')));
  await D.p.fill('#gPw', P); await D.foto('1-criar-login-celular', '#gPw'); await D.p.click('#gBtL'); await esp(800);
  t('login criado e a senha aparece', (await D.p.innerText('#gOk')).includes(P)); t('cabe no celular', await D.larg());
  const wa = decodeURIComponent(await D.p.getAttribute('#gOk a', 'href')); t('mensagem com link, CNPJ e senha', wa.includes('5583999998888') && /Oi Rangel, tudo bem\?/.test(wa) && /Por favor/.test(wa) && wa.includes(`?eql=${CN}#entrar`) && wa.includes(P), wa);
  await D.foto('2-login-criado-celular', '#gOk'); t('cartão: falta trocar', /Falta trocar a senha provisória/.test(await card('Rangel')));
  await esp(2500); t('a senha não fica gravada no registro do restaurante', JSON.stringify(S.estado).includes('Rangel') && !JSON.stringify(S.estado).includes(P) && !(await D.p.evaluate(() => JSON.stringify(localStorage))).includes(P));
  /* quem tinha código passa para login */
  await D.p.evaluate(() => [...document.querySelectorAll('#tGer .gc')].find(x => x.textContent.includes('Rita')).querySelector('[data-glog]').click()); await D.p.fill('#lgPw', 'Milho-Caldo-1122'); await D.foto('3-criar-para-quem-ja-esta-na-lista'); await D.p.click('.cgd [type=submit]'); await esp(600);
  t('Criar login para quem já estava na lista, e o código antigo morre', (await D.p.innerText('#gOk')).includes('Milho-Caldo-1122') && S.convites.every(c => c.usado_em) && /Falta trocar/.test(await card('Rita')));

  /* ===== Rangel, na primeira entrada ===== */
  const uR = S.perfis.find(x => x.nome === 'Rangel Lima').user_id; t('com a provisória o banco não libera nada', !membro(uR));
  const G = await abre(390, URL + '&eql=' + CN + '#entrar'); t('link abre Colaborador com o CNPJ preenchido', await G.p.getAttribute('#rlG', 'aria-checked') === 'true' && (await G.p.inputValue('#cnpj')).replace(/\D/g, '') === CN);
  await G.p.fill('#senha', P); await G.p.click('#fLogin button[type=submit]'); await esp(1200);
  t('pede para criar a própria senha, sem entrar', await G.p.isVisible('#paneT') && !(await G.p.isVisible('#paneE')) && await G.ev('!user')); t('cabe no celular', await G.larg()); await G.foto('4-criar-a-propria-senha-celular', '#paneT');
  await G.p.fill('#tS1', P); await G.p.fill('#tS2', P); await G.p.click('#fTroca [type=submit]'); t('não aceita repetir a provisória', /diferente/.test(await G.p.innerText('#tErr')));
  t('o servidor também não aceita', (await chama(uR, { acao: 'trocar', atual: P, senha: P })).s === 400 && (await chama(uR, { acao: 'trocar', atual: 'Errada#123', senha: 'Nova#12345' })).s === 400);
  await G.p.reload(); await G.p.waitForFunction(() => window.__ev); await esp(1500); t('recarregar no meio pede a provisória de novo', await G.ev('!user') && /senha provisória/.test(await G.p.innerText('#lErr')), await G.p.innerText('#lErr'));
  await entrar(G, '#rlG', P); await G.p.fill('#tS1', 'Rangel@2027'); await G.p.fill('#tS2', 'Rangel@2027'); await G.p.click('#fTroca [type=submit]'); await esp(1800);
  t('criou a senha e entrou', await G.ev(`!!(user&&user.ger&&user.ger.nome==='Rangel Lima')`) && membro(uR)); t('a provisória não entra mais', !entra(em(3), P) && !!entra(em(3), 'Rangel@2027'));
  t('segunda vez não pede de novo', await (async () => { const H = await abre(1280, URL + '#entrar'); await entrar(H, '#rlG', 'Rangel@2027'); return H.ev('!!(user&&user.ger)') })());
  /* vencida */
  const pr = S.perfis.find(x => x.nome === 'Rita Alves'); pr.senha_prov_em = new Date(Date.now() - 8 * 864e5).toISOString(); const V = await abre(1280, URL + '#entrar'); await entrar(V, '#rlG', 'Milho-Caldo-1122'); t('provisória vencida: avisa', /venceu/.test(await V.p.innerText('#lErr')) && (await chama(pr.user_id, { acao: 'trocar', atual: 'Milho-Caldo-1122', senha: 'Nova#12345' })).s === 400);

  /* ===== dono, no computador ===== */
  const E = await abre(1280, URL + '#entrar'); await entrar(E, '#rlP', 'Dono#2026'); await E.ev(`invLock=()=>null;location.hash='acessos';route()`); await esp(800); await E.limpa();
  t('dono vê que o Rangel já trocou', await E.p.evaluate(() => /Acesso ativo/.test([...document.querySelectorAll('#tGer .gc')].find(x => x.textContent.includes('Rangel')).innerText))); t('cabe no computador', await E.larg());
  const abreNova = () => E.p.evaluate(() => [...document.querySelectorAll('#tGer .gc')].find(x => x.textContent.includes('Rangel')).querySelector('[data-glog]').click());
  await abreNova(); await E.foto('5-nova-senha-computador'); await E.p.fill('#lgPw', 'Caju-Forno-3344'); await E.p.click('.cgd [type=submit]'); await esp(600); t('Nova senha troca e trava até criar outra', !!entra(em(3), 'Caju-Forno-3344') && !membro(uR));
  await abreNova(); await E.p.click('[data-lgcod]'); await esp(600); t('o caminho do código continua funcionando', /G79-NOVO/.test(await E.p.innerText('#gOk')));
  await E.p.fill('#gNome', 'Ana Reis'); await E.p.click('#gBtC'); await esp(600); t('cadastro novo por código também', /Código de Ana/.test(await E.p.innerText('#gOk')) && !S.perfis.some(x => x.nome === 'Ana Reis'));
  t('nenhum erro na página', !erros.length, erros);
  await b.close(); console.log(`${ok} de ${ok + falhou} passaram.`); process.exit(falhou ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
