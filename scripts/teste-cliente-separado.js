/* Teste de 21/12 (pedido do Ademar): "Abrir a plataforma deste cliente" abre outra aba, só com o cliente, sem somar com a área do consultor.
   Como rodar: `python3 -m http.server 8079` e `node scripts/teste-cliente-separado.js` (celular: CEL=1). Usa um banco de mentira; FOTOS=pasta salva as telas. */
const { chromium } = require('playwright');
const BASE = process.env.URL || 'http://127.0.0.1:8079/index.html?real=1';
const A = '11222333000181', B = '45997418000153';
const est = (n, x) => ({ zr: 1, compras: [], contas: [], pratos: [], chat: [], tasks: [], gers: [{ n: 1, nome: 'Davi ' + n, perms: ['estoque'], pv: 1, senha: true }], est: { it: [{ id: 'a1', n: 'Tomate ' + n, cat: 'Hortifruti', q: 2, u: 'kg', pr: 5, min: 1, f: '' }], mov: [], cont: [], cats: [], v2: 1, v3: 1, at: 1 }, ...x });
/* o banco fica no teste (window.__db), igual para todas as abas; a sessão fica no localStorage, como no Supabase */
const FAKE = `(()=>{const CB=[];
const S=()=>{try{return JSON.parse(localStorage.getItem('fake-ss')||'null')}catch(e){return null}};
addEventListener('storage',e=>{if(e.key==='fake-ss')CB.forEach(f=>f(S()?'SIGNED_IN':'SIGNED_OUT',S()))});
function Q(t,op){const o={t,op:op||'select',eq:{},single:false,val:null},b={};
 ['select','is','in','gte','lt','lte','gt','not','order','limit','range','neq','or','ilike','contains','match','filter'].forEach(k=>b[k]=()=>b);
 b.eq=(k,v)=>{o.eq[k]=v;return b};['update','upsert','insert','delete'].forEach(m=>b[m]=v=>{o.op=m;o.val=v;return b});
 b.maybeSingle=()=>{o.single=true;return b};b.single=b.maybeSingle;
 b.then=(r,j)=>{o.uid=(S()||{user:{}}).user.id;return window.__db(JSON.stringify(o)).then(x=>JSON.parse(x)).then(r,j)};b.catch=f=>b.then(null,f);return b}
const C={from:t=>Q(t),rpc:(f,a)=>{const q=Q('rpc:'+f);q.eq('arg',a);return q},
 auth:{signInWithPassword:async()=>({data:{},error:null}),getSession:async()=>({data:{session:S()}}),signOut:async()=>{localStorage.removeItem('fake-ss')},setSession:async()=>({}),refreshSession:async()=>({data:{session:S()}}),onAuthStateChange:f=>{CB.push(f);return {data:{subscription:{unsubscribe(){}}}}}},
 functions:{invoke:async n=>{window.__db(JSON.stringify({t:'fn:'+n,op:'invoke',eq:{}}));return {data:{ok:true},error:null}}},
 storage:{from:()=>({upload:async()=>{window.__db(JSON.stringify({t:'storage',op:'upload',eq:{}}));return {error:null}},createSignedUrl:async()=>({data:{signedUrl:''}}),getPublicUrl:()=>({data:{publicUrl:''}}),remove:async()=>({})})}};
window.supabase={createClient:()=>C}})();`;
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext(process.env.CEL ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1366, height: 850 }, deviceScaleFactor: process.env.FOTOS ? 2 : 1 });
  const cli = { [A]: { cnpj: A, nome: 'Cantina Alfa', dono: 'Bia Alfa', cidade: 'Patos', uf: 'PB', segmento: 'Massas', plano: 'consultoria', lib: null, com_acesso: true }, [B]: { cnpj: B, nome: 'Grill Beta', dono: 'Caio Beta', cidade: 'Natal', uf: 'RN', segmento: 'Carnes', plano: 'consultoria', lib: { m: ['estoque', 'fichas', 'cpf', 'caixa'] }, com_acesso: true } };
  const db = { estado: { [A]: { cnpj: A, atualizado_em: '2026-12-21T10:00:00Z', dados: est('Alfa') }, [B]: { cnpj: B, atualizado_em: '2026-12-21T10:00:00Z', dados: est('Beta', { cpfShare: true }) } } }, log = [];
  await ctx.exposeFunction('__db', s => { const o = JSON.parse(s), R = d => JSON.stringify({ data: d === undefined ? null : d, error: null }); log.push(o);
    if (o.t === 'perfis') return R(o.single ? (o.uid === 'cons' ? { papel: 'consultor', nome: null, login: null, ativo: true } : null) : []);
    if (o.t === 'rpc:consultor_clientes') return R(Object.values(cli)); if (o.t === 'rpc:consultor_planos') return R(Object.values(cli)); if (o.t === 'rpc:consultor_libs') return R(Object.values(cli));
    if (o.t === 'clientes') return R(o.single ? cli[o.eq.cnpj] : Object.values(cli));
    if (o.t === 'consultor_dados') return R(o.single ? { dados: [{ t: 'Só do Alfa', e: 0, cli: A, ty: 'PDF' }, { t: 'De todos', e: 0, ty: 'PDF' }, { t: 'Só do Beta', e: 0, cli: B, ty: 'PDF' }] } : []);
    if (o.t === 'estado') { if (o.op === 'select') return R(o.single ? db.estado[o.eq.cnpj] : Object.values(db.estado)); const cn = o.eq.cnpj || o.val.cnpj; db.estado[cn] = { ...db.estado[cn], ...o.val, cnpj: cn }; return R([{ cnpj: cn }]) }
    if (o.t === 'portal_cfg') return R({ dados: { abertos: ['acessos'] } });
    return R(o.single ? null : []) });
  await ctx.route(/supabase\.co|wa\.me|viacep/, r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await ctx.route(/vendor\/supabase\.js/, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: FAKE }));
  await ctx.route(/index\.html/, async r => { const res = await r.fetch(); let t = await res.text(); t = t.replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: t }); });
  const erros = []; ctx.on('page', p => { p.on('pageerror', e => erros.push(e.message)); p.on('dialog', d => d.dismiss()) });
  let ok = 0, ruim = 0; const t = (n, c, i) => { c ? ok++ : ruim++; console.log(c ? 'OK   ' : 'FALHA', n, c ? '' : JSON.stringify(i)) };
  const ev = (p, s) => p.evaluate(s => window.__ev(s), s), foto = (p, n) => process.env.FOTOS && p.screenshot({ path: process.env.FOTOS + '/' + n + '.png' });
  const p = await ctx.newPage(); await p.goto(BASE + '#entrar'); await p.evaluate(() => localStorage.setItem('fake-ss', JSON.stringify({ user: { id: 'cons', email: 'consultor@clientes.codigo79.app' }, access_token: 'x', refresh_token: 'y' })));
  await p.reload(); await p.waitForFunction(() => window.__ev && window.__ev('!!(user&&user.cons)')); await p.waitForTimeout(800);
  const abre = async cn => { await ev(p, `location.hash='clientes'`); await p.waitForTimeout(500); await ev(p, `(()=>{curCli=CLIENTES.findIndex(c=>c.cnpj==='${cn}');resOn=false;document.getElementById('bDrw').hidden=false;cliDrw()})()`); await p.waitForTimeout(200);
    const [q] = await Promise.all([ctx.waitForEvent('page'), p.click('[data-bact="abrir"]')]); await q.waitForFunction(() => window.__ev && window.__ev('!!(user&&user.cv)')); await q.waitForTimeout(1500); return q };
  log.length = 0;
  const q = await abre(A);
  await foto(q, 'cliente'); await foto(p, 'consultor');
  const menu = await q.evaluate(() => document.querySelector('#nav').textContent);
  t('abriu em outra aba, no Início do cliente', /cliente=11222333000181/.test(q.url()) && /#inicio/.test(q.url()), q.url());
  t('o menu do cliente não tem nada do Backstage', !/Backstage|Mapa dos clientes|Pedidos de acesso|Viagens/i.test(menu), menu);
  t('o menu mostra os "Em breve" como o dono vê', /Em breve/i.test(menu), menu);
  t('só este cliente é carregado na aba', await ev(q, `CLIENTES.length===1&&CLIENTES[0].cnpj==='${A}'`));
  t('materiais: só os dele e os de todos', await ev(q, `EXTRA_MATS.map(x=>x.t).join()`) === 'Só do Alfa,De todos');
  t('a aba do consultor continua no Backstage', await ev(p, `!!user.cons&&!user.c&&location.hash==='#clientes'`) && /Painel de Direção/i.test(await p.evaluate(() => document.querySelector('#nav').textContent)));
  t('Seu CPF não aparece sem o dono compartilhar', !/Seu CPF/.test(menu)); await ev(q, `location.hash='cpf'`); await q.waitForTimeout(400); t('nem pelo endereço', await ev(q, `location.hash==='#inicio'`));
  t('só entrar não grava nada', !log.some(o => o.op !== 'select' && !/^fn:|^consultor_dados/.test(o.t)), log.filter(o => o.op !== 'select'));
  t('nenhuma função do servidor roda sozinha na conta do dono', !log.some(o => /^fn:|uso_registrar|radar_publicar|convite_/.test(o.t)), log.filter(o => /^fn:|rpc:/.test(o.t)).map(o => o.t));
  /* mexe nos dados */
  await q.keyboard.press('Shift');
  await ev(q, `(()=>{const E=estS(user.c);E.it.find(x=>x.id==='a1').q=9;save(user.c)})()`); await q.waitForTimeout(2200);
  t('o que ele muda é salvo no cliente certo', db.estado[A].dados.est.it[0].q === 9 && db.estado[B].dados.est.it[0].q === 2);
  t('não conta presença do dono', !(db.estado[A].dados.dias || []).length, db.estado[A].dados.dias);
  await ev(q, `location.hash='acessos'`); await q.waitForTimeout(500); if (await q.$('#tGer .x')) await q.click('#tGer .x'); await q.waitForTimeout(400);
  t('tirar acesso da equipe é só do dono (nada muda)', await ev(q, `ACC[user.c.cnpj].ger.length===1`) && /só o dono/i.test(await q.evaluate(() => document.querySelector('.mini')?.innerText || '')));
  await q.reload(); await q.waitForFunction(() => window.__ev && window.__ev('!!(user&&user.cv)')); await q.waitForTimeout(800);
  t('F5 continua dentro do cliente, na mesma tela', await ev(q, `user.c.cnpj==='${A}'&&location.hash==='#acessos'`), q.url());
  /* segundo cliente ao mesmo tempo */
  const r = await abre(B); const mb = await r.evaluate(() => document.querySelector('#nav').textContent);
  t('outro cliente abre na aba dele, com o primeiro ainda aberto', await ev(r, `user.c.nome`) === 'Grill Beta' && await ev(q, `user.c.nome`) === 'Cantina Alfa');
  t('a escolha própria do cliente ({m:[...]}) vale no portal de verdade: Caixa do dia aberto só para ele', await ev(r, `!emBreve('caixa')&&can('caixa')`) && await ev(q, `emBreve('caixa')`) && await ev(p, `!!libObj(CLIENTES.find(c=>c.cnpj==='${B}'))`));
  t('respeita o que foi liberado para o cliente', !/Financeiro/.test(mb) && /Fichas/.test(mb), mb); t('Seu CPF não aparece mais (02/01/2027)', !/Seu CPF/.test(mb));
  await ev(r, `location.hash='cpf'`); await r.waitForTimeout(500); const antes = JSON.stringify(db.estado[B].dados.cpf || null); await r.evaluate(() => { const i = document.querySelector('#v-cpf #hab input'); if (i) i.click() }); await r.waitForTimeout(1800);
  t('Seu CPF é só para olhar', JSON.stringify(db.estado[B].dados.cpf || null) === antes);
  /* abre todas as telas */
  for (const h of ['inicio', 'estoque', 'fichas', 'cotacao', 'fornecedores', 'compras', 'financeiro', 'caixa', 'faturamento', 'avaliacoes', 'dia', 'pessoas', 'desp', 'gerente', 'acessos', 'whats', 'empresa', 'config', 'mentoria']) { await ev(q, `location.hash='${h}'`); await q.waitForTimeout(250) }
  t('todas as telas abrem sem erro', !erros.length, erros);
  /* fechar */
  await Promise.all([r.waitForEvent('close', { timeout: 4000 }).catch(() => {}), r.click('#sair').catch(() => {})]);
  t('"Fechar" fecha só a aba do cliente', r.isClosed()); t('sem sair da área do consultor', await p.evaluate(() => !!localStorage.getItem('fake-ss')) && await ev(p, `!!user.cons`));
  /* sai na outra aba */
  await p.evaluate(() => localStorage.removeItem('fake-ss')); await q.waitForTimeout(500);
  t('se sair do consultor, a aba do cliente para', /Você saiu da área do consultor/.test(await q.evaluate(() => document.querySelector('#cvO')?.innerText || '')));
  const x = await ctx.newPage(); await x.goto(BASE + '&cliente=' + A); await x.waitForTimeout(1500);
  t('sem login de consultor o endereço cai na entrada', await ev(x, `!user`) && !/cliente=/.test(x.url()), x.url());
  t('sem erro no console', !erros.length, erros);
  console.log(`\n${ok} de ${ok + ruim} passaram.`); await b.close(); process.exit(ruim ? 1 : 0);
})();
