/* Tito fora da plataforma (02/01/2027, pedido do Ademar). Nada mostra nem leva ao Tito (nem ao Tino da equipe), a escala e os currículos seguem funcionando e o que já foi escrito continua guardado.
   Rodar: `python3 -m http.server 8079` e `node scripts/teste-sem-tito.js` (prints na pasta SHOTS, se definida). */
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
  // texto e links de tudo o que está montado, menos as telas guardadas
  const sobra = () => p.evaluate(() => { const o = []; document.querySelectorAll('a[href="#assistente"],a[href="#gia"],[data-libk="assistente"],[data-socv$="|assistente"],.titob,.tino').forEach(a => { if (!a.closest('#v-assistente,#v-gia')) o.push(a.outerHTML.slice(0, 90)) }); const k = document.body.cloneNode(true); k.querySelectorAll('script,style,#v-assistente,#v-gia').forEach(e => e.remove()); k.querySelectorAll('[placeholder],[aria-label],[title]').forEach(e => k.append(' ' + ['placeholder', 'aria-label', 'title'].map(a => e.getAttribute(a) || '').join(' '))); const x = k.textContent, m = x.match(/\bTito\b|\bTino\b|com o assistente|do assistente|Pergunte ao/); if (m) o.push(x.slice(Math.max(0, m.index - 50), m.index + 60)); return o });
  const ir = async h => { await ev(`location.hash='${h}'`); await w(250); const s = await sobra(); t('tela ' + h, !s.length, s) };
  const foto = async n => { if (!SH) return; await p.evaluate(() => document.querySelectorAll('.toast,.mini').forEach(x => x.remove())); await p.screenshot({ path: `${SH}/${n}-${nm}.png` }) };
  await ir('entrar');
  const i = await ev(`CLIENTES.findIndex(c=>c.cnpj!==MASTER&&!c.novo)`);
  await ev(`invLock=()=>null;ABERTOS=Object.keys(EMBREVE).concat('equipe','eqlinks');user={c:CLIENTES[${i}]};st(user.c).chat=[['me','guardado']];st(user.c).form={dor:'CMV'};st(user.c).semana='';location.hash='inicio';route();nav()`); await w(400);
  for (const h of ['inicio', 'estoque', 'fichas', 'cotacao', 'financeiro', 'dia', 'empresa', 'config', 'contador', 'acessos', 'gerente', 'mentoria']) await ir(h);
  await ev(`goV='conv';gerente()`); t('Acompanhar a equipe: conversas', !(await sobra()).length, await sobra());
  await ev(`location.hash='assistente'`); await w(300); t('endereço antigo leva ao Início', await p.evaluate(() => location.hash) === '#inicio');
  // escala
  await ev(`eqS(gS(user.c)).length||gS(user.c).eq.push({id:'a',n:'Ana',f:'Chapeiro'},{id:'b',n:'Bia',f:'Atendente'});pesS(user.c).modo='52';psV='escala'`); await ir('pessoas');
  t('botão Montar a escala', /^Montar (a escala|de novo)$/.test(await p.textContent('[data-psgen]')), await p.textContent('[data-psgen]'));
  await p.evaluate(() => document.querySelector('[data-psgen]').click()); await w(300); t('escala montada', await ev(`Object.keys(diaS(user.c).esc[psWeek()]||{}).length>0`)); t('escala montada sem o nome', !(await sobra()).length, await sobra()); await foto('escala');
  await ev(`psV='equipe';pesS(user.c).modo='1236';psOpen=psTeam(user.c)[0].id;pessoas()`); t('equipe 12x36', !(await sobra()).length, await sobra());
  // currículos
  await ev(`const P=pesS(user.c);if(!P.vagas.length)P.vagas.push({id:'v1',t:'Chapeiro',on:true});psV='vagas';pessoas()`); await p.fill('#psTito', 'sem experiência que pode à noite'); await p.evaluate(() => document.querySelector('[data-pstito]').click()); await w(200);
  t('currículos separados', await ev(`psCandF(user.c).length>0&&psCandF(user.c).every(x=>!x.exp)`) && /Mostrando: sem experiência/.test(await p.textContent('.pstito')), await p.textContent('.pstito')); t('currículos sem o nome', !(await sobra()).length, await sobra());
  if (SH) { await p.evaluate(() => document.querySelector('.pstito').scrollIntoView({ block: 'center' })); await w(300); await foto('curriculos') }
  // sócio com escolha antiga que incluía o Tito: não conta e não vira "vê tudo"
  t('sócio: escolha antiga não libera mais nada', await ev(`(()=>{const v=SOCV.map(z=>z[0]).filter(k=>k!=='financeiro').concat('assistente');return socVk(v).length===SOCV.length-1&&!socVk(v).includes('financeiro')})()`));
  t('conversas guardadas', await ev(`st(user.c).chat[0][1]==='guardado'&&st(user.c).form.dor==='CMV'`));
  // equipe
  await ev(`user={c:CLIENTES[${i}],ger:{n:1,nome:'Carlos Lima',cg:'gerente',perms:PERMS.map(x=>x[0]),pv:1,pk2:1,pk3:1,pk4:1}};location.hash='ghoje';route()`); await w(300);
  for (const h of ['ghoje', 'gag', 'gfala', 'gdem', 'pessoas', 'gter']) await ir(h);
  await ev(`location.hash='gia'`); await w(400); t('endereço antigo da equipe leva ao Hoje', await p.evaluate(() => location.hash) === '#ghoje', await p.evaluate(() => location.hash));
  // consultor
  await ev(`user=null;location.hash='entrar'`); await w(200); await ev(`$('#asCons').onclick()`); await w(400); await ev(`abrirCli(${i});libOpen=true;cliDrw()`); await w(300); t('consultor: ficha do cliente', !(await sobra()).length, await sobra());
  await ev(`bClose()`); await ir('uso');
  t('sem erro de JavaScript', !errs.length, errs); await ctx.close() }
console.log(R.filter(Boolean).length + ' de ' + R.length + ' passaram.'); await b.close(); process.exit(R.every(Boolean) ? 0 : 1) })();
