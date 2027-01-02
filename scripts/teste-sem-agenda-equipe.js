/* "Sua agenda" fora da área dos funcionários (02/01/2027, pedido do Ademar). Some do menu, do Início e das telas do dono; as contagens da pessoa continuam no Início e o que já foi marcado fica guardado.
   Rodar: `python3 -m http.server 8079` e `node scripts/teste-sem-agenda-equipe.js` (prints na pasta SHOTS, se definida). */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html', SH = process.env.SHOTS;
(async () => { const b = await chromium.launch(), R = [];
for (const [nm, W] of [['celular', 390], ['computador', 1280]]) {
  const ctx = await b.newContext({ viewport: { width: W, height: 844 }, isMobile: W < 800, hasTouch: W < 800, deviceScaleFactor: SH ? 2 : 1, timezoneId: 'America/Fortaleza', locale: 'pt-BR' }); await ctx.route(/wa\.me|supabase|googleapis|instagram/, r => r.abort());
  const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/index\.html/, async r => { const res = await r.fetch(); let t = await res.text(); t = t.replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: t }) });
  await p.goto(URL + '#entrar'); await p.waitForFunction(() => window.__ev); await p.addStyleTag({ content: '.dcpo{display:none!important}' });
  const ev = s => p.evaluate(s => window.__ev(s), s), w = n => p.waitForTimeout(n), hash = () => p.evaluate(() => location.hash);
  const t = (n, ok, d) => { R.push(!!ok); console.log(ok ? 'OK    ' : 'FALHOU', nm, n, ok ? '' : JSON.stringify(d)) };
  const i = await ev(`CLIENTES.findIndex(c=>c.cnpj!==MASTER&&!c.novo)`), P = `perms:PERMS.map(x=>x[0]),pv:1,pk2:1,pk3:1,pk4:1`;
  await ev(`invLock=()=>null;ABERTOS=Object.keys(EMBREVE).concat('equipe','eqlinks');window.__c=CLIENTES[${i}];user={c:window.__c};gS(window.__c).ag=[{id:'a1',d:iso(addD(0)),t:'Reunião guardada',tp:'own',ia:0,feito:null}];gS(window.__c).esc={[mesK(iso(addD(0)))]:allDays(mesK(iso(addD(0)))).slice(1)};const E=estS(window.__c);E.grp=[{id:'tg',n:'Hortifruti',it:E.it.slice(0,3).map(x=>x.id),resp:'Davi Souza',d:[0,1,2,3,4,5,6],freq:'dia',hr:'23:59'}];window.__s=JSON.stringify([gS(window.__c).ag,gS(window.__c).esc])`);
  const agenda = () => p.evaluate(() => /sua agenda|Ver agenda|Nada na agenda/i.test(document.querySelector('#nav').textContent + document.querySelector('.view.on').textContent) || !!document.querySelector('#nav a[href="#gag"],.view.on a[href="#gag"]'));
  const entra = async (n, cg) => { await ev(`user={c:window.__c,ger:{n:1,nome:'${n}',cg:'${cg}',${P}}};NVX={};location.hash='ghoje';route()`); await w(300) };
  for (const [n, cg] of [['Carlos Lima', 'gerente'], ['Davi Souza', 'estoquista']]) { await entra(n, cg); t(`${cg}: sem agenda no menu e no Início`, !await agenda());
    const cnt = await p.evaluate(() => [...document.querySelectorAll('#ghB h2')].some(h => h.textContent === 'Suas contagens')), esp = await ev(`!!cntHojeH(user.c)`); t(`${cg}: contagens só para o responsável`, cnt === esp && esp === (cg === 'estoquista'), [cnt, esp]);
    await ev(`location.hash='gag'`); await w(300); t(`${cg}: endereço antigo leva ao Hoje`, await hash() === '#ghoje', await hash());
    if (SH) { await w(1200); await p.screenshot({ path: `${SH}/inicio-${cg}-${nm}.png` }) } }
  await p.evaluate(() => { const x = document.querySelector('[data-ghcnt]'); if (x) x.click() }); await w(400); t('Contar agora abre a contagem', await hash() === '#estoque', await hash());
  await ev(`user={c:window.__c};ACC[user.c.cnpj]=ACC[user.c.cnpj]||{};ACC[user.c.cnpj].ger=[{n:1,nome:'Carlos Lima',cg:'gerente',senha:'x',${P}}];location.hash='acessos';route()`); await w(300); t('Acesso da equipe sem a agenda', !/Sua agenda/.test(await p.textContent('#tGer')) && /Pedidos do dono/.test(await p.textContent('#tGer')));
  await ev(`location.hash='gerente'`); await w(300); await ev(`goV='conv';goTab='ag';gerente()`); t('Acompanhar a equipe sem a aba Agenda', await ev(`goTab`) === 'dem' && !await p.evaluate(() => [...document.querySelectorAll('#v-gerente button')].some(b => /^Agenda/.test(b.textContent.trim()))));
  t('o que foi marcado continua guardado', await ev(`JSON.stringify([gS(window.__c).ag,gS(window.__c).esc])===window.__s`));
  t('sem erro de JavaScript', !errs.length, errs); await ctx.close() }
console.log(R.filter(Boolean).length + ' de ' + R.length + ' passaram.'); await b.close(); process.exit(R.every(Boolean) ? 0 : 1) })();
