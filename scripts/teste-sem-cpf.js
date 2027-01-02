/* Seu CPF fora da plataforma (02/01/2027, pedido do Ademar). Nada mostra nem leva ao Seu CPF, e o que já foi respondido continua guardado.
   Rodar: `python3 -m http.server 8079` e `node scripts/teste-sem-cpf.js` (prints na pasta SHOTS, se definida). */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html', SH = process.env.SHOTS;
(async () => { const b = await chromium.launch(), R = [];
for (const [nm, W] of [['celular', 390], ['computador', 1280]]) {
  const ctx = await b.newContext({ viewport: { width: W, height: 844 }, isMobile: W < 800, hasTouch: W < 800, deviceScaleFactor: 2 }); await ctx.route(/wa\.me|supabase|googleapis|instagram/, r => r.abort());
  const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/index\.html/, async r => { const res = await r.fetch(); let t = await res.text(); t = t.replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: t }) });
  await p.goto(URL + '#entrar'); await p.waitForFunction(() => window.__ev); await p.addStyleTag({ content: '.dcpo{display:none!important}' });
  const ev = s => p.evaluate(s => window.__ev(s), s), w = n => p.waitForTimeout(n);
  const t = (n, ok, d) => { R.push(!!ok); console.log(ok ? 'OK    ' : 'FALHOU', nm, n, ok ? '' : JSON.stringify(d)) };
  const RX = `/[Ss]eu CPF|do CPF\\b|Como você está esta semana|[Cc]heck-in da semana sem/`;
  // texto de tudo o que está montado na página, menos a tela guardada
  const sobra = () => p.evaluate(rx => { const r = eval(rx), o = []; document.querySelectorAll('a[href="#cpf"],[data-libk="cpf"]').forEach(a => o.push(a.outerHTML.slice(0, 90))); const k = document.body.cloneNode(true); k.querySelectorAll('script,style,#v-cpf').forEach(e => e.remove()); const m = k.textContent.match(r); if (m) o.push(k.textContent.slice(m.index - 40, m.index + 60)); return o }, RX);
  t('página de entrada', !(await sobra()).length, await sobra());
  const i = await ev(`CLIENTES.findIndex(c=>c.cnpj!==MASTER&&!c.novo)`);
  await ev(`invLock=()=>null;user={c:CLIENTES[${i}]};st(user.c).cpf={hist:[{w:'2026-12-21',score:70}],cur:null,hab:{},pl:5000,lemb:1};st(user.c).cpfShare=true;location.hash='inicio';route();nav()`); await w(500);
  for (const h of ['inicio', 'empresa', 'config', 'contador', 'acessos', 'gerente', 'assistente', 'mentoria']) { await ev(`location.hash='${h}'`); await w(250); const s = await sobra(); if (s.length || h === 'inicio') t('dono: ' + h, !s.length, s); if (h === 'inicio' && SH) { await p.screenshot({ path: `${SH}/inicio-${nm}.png` }); await ev('navOp(true)'); await w(500); await p.screenshot({ path: `${SH}/menu-${nm}.png` }); await ev('navOp(false)') } }
  await ev(`location.hash='cpf'`); await w(300); t('endereço antigo leva ao Início', await p.evaluate(() => location.hash) === '#inicio');
  t('nível de dono chega a 100 sem o check-in', await ev(`nivel(user.c).R.every(r=>r[4]!=='cpf')&&nivel(user.c).sc<=100`));
  t('escolha antiga com Seu CPF segue valendo', await ev(`(()=>{user.c.lib={m:['cpf','estoque','fichas']};const r=libOk('estoque')&&!libOk('financeiro')&&rtDest('cpf')==='inicio';delete user.c.lib;return r})()`));
  t('respostas guardadas', await ev(`st(user.c).cpf.pl===5000&&st(user.c).cpf.hist.length===1`));
  await ev(`user=null;location.hash='entrar'`); await w(200); await ev(`$('#asCons').onclick()`); await w(400); await ev(`abrirCli(${i});libOpen=true;cliDrw()`); await w(300); t('consultor: ficha do cliente', !(await sobra()).length, await sobra());
  await ev(`bClose();location.hash='uso'`); await w(400); t('consultor: uso do portal', !(await sobra()).length, await sobra());
  t('sem erro de JavaScript', !errs.length, errs); await ctx.close() }
console.log(R.filter(Boolean).length + ' de ' + R.length + ' passaram.'); await b.close(); process.exit(R.every(Boolean) ? 0 : 1) })();
