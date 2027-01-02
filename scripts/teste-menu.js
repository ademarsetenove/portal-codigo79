/* Menu em blocos (22/12, pedido do Ademar): o menu do dono caiu de 23 para 10 itens e nenhuma tela saiu.
   Rodar: `python3 -m http.server 8079` na pasta do projeto e `node scripts/teste-menu.js` (prints na pasta SHOTS, se definida). */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html', SH = process.env.SHOTS;
const ABERTOS = ['caixa','estcmv','treino','financeiro','fichasifood','dia','pessoas','gerente','acessos','whats','equipe','eqlinks'];
const TOPO = ['Início','Estoque','Compras da semana','Fichas técnicas','Vendas','Financeiro','Equipe','Configurações','Trilha e materiais'];
const DENTRO = { est: ['Visão geral','Lista de itens','Contagem','Desperdício'], sem: ['Preciso comprar','Cotação','Entrada de compras','Fornecedores'], ven: ['Faturamento','Entregas','Avaliações','Seu CRM'], fin: ['Financeiro e DRE','Caixa do dia','Contador'], equ: ['Minha equipe','Contratações','Processos','Checklist','Acompanhar a equipe','Acesso da equipe','WhatsApp da equipe'], cfg: ['Dados da empresa','Configurações','Integrações'] };
const TELAS = { desp: 'est', fornecedores: 'sem', cotacao: 'sem', compras: 'sem', faturamento: 'ven', entregas: 'ven', avaliacoes: 'ven', financeiro: 'fin', caixa: 'fin', contador: 'fin', pessoas: 'equ', dia: 'equ', gerente: 'equ', acessos: 'equ', whats: 'equ', empresa: 'cfg', config: 'cfg', integracoes: 'cfg' };
const SEL = k => k === 'est' ? '#nav [data-nvest]' : k === 'sem' ? '#nav .nvx>a.nvsem' : `#nav [data-nvbl="${k}"]`;
(async () => { const b = await chromium.launch(), R = [];
await Promise.all([['celular', 390], ['estreito', 360], ['computador', 1280]].map(async ([nm, W]) => {
  const ctx = await b.newContext({ viewport: { width: W, height: 844 }, isMobile: W < 800, hasTouch: W < 800, deviceScaleFactor: 2 }); await ctx.route(/wa\.me|supabase|googleapis|instagram/, r => r.abort());
  const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/index\.html/, async r => { const res = await r.fetch(); let t = await res.text(); t = t.replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: t }) });
  await p.goto(URL + '#entrar'); await p.waitForFunction(() => window.__ev); p.setDefaultTimeout(6000); await p.addStyleTag({ content: '.dcpo{display:none!important}' }); /* pop-ups de aviso cobrem o menu */
  const ev = s => p.evaluate(s => window.__ev(s), s);
  const t = (n, ok, d) => { R.push(!!ok); console.log(ok ? 'OK    ' : 'FALHOU', nm, n, ok ? '' : JSON.stringify(d)) };
  const lim = s => s.replace(/Função em teste|Em breve|\d+$/g, '').trim();
  const topo = async () => (await p.evaluate(() => [...document.querySelectorAll('#nav>a,#nav>button:not(.navapp):not(.navvm):not(.swb),#nav>.nvx>a')].map(e => e.textContent))).map(lim);
  const sub = async k => (await p.evaluate(s => { const h = document.querySelector(s), n = h && h.nextElementSibling; return n ? [...n.children].map(e => e.textContent) : [] }, SEL(k))).map(lim);
  const tira = () => p.evaluate(() => [...document.querySelectorAll('body>*')].filter(e => e.id !== 'app' && !/SCRIPT|STYLE|SVG/i.test(e.tagName) && getComputedStyle(e).position === 'fixed' && e.id !== 'mnbg').forEach(e => e.style.display = 'none'));
  const foto = async n => { if (SH) { await tira(); await p.waitForTimeout(500); await p.screenshot({ path: `${SH}/${n}-${nm}.png` }) } };
  const i = await ev(`CLIENTES.findIndex(c=>c.cnpj!==MASTER&&!c.novo)`);
  await ev(`invLock=()=>null;ABERTOS=${JSON.stringify(ABERTOS)};user={c:CLIENTES[${i}]};location.hash='inicio';route();nav()`); await p.waitForTimeout(500);
  t('9 itens no menu do dono', (await topo()).join() === TOPO.join(), await topo());
  await ev('navOp(true)'); await p.waitForTimeout(500); await foto('menu');
  for (const k in DENTRO) {
    await p.click(SEL(k)); await p.waitForTimeout(450); const L = await sub(k);
    t(`${k}: tem tudo`, DENTRO[k].every(x => L.includes(x)), L);
    t(`${k}: só ele fica aberto`, await p.evaluate(() => document.querySelectorAll('#nav .nvx.open').length) === 1);
    t(`${k}: nada cortado`, await p.evaluate(() => [...document.querySelectorAll('#nav a,#nav button')].every(e => e.scrollWidth <= e.clientWidth + 1)));
    t(`${k}: título do bloco na tela`, await p.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight }, SEL(k)));
    await foto('menu-' + k) }
  await p.click(SEL('cfg')); await p.waitForTimeout(200); t('tocar de novo fecha', await p.evaluate(() => document.querySelectorAll('#nav .nvx.open').length) === 0);
  for (const h in TELAS) { // pelo toque: abre o bloco, toca na tela, chega nela
    await ev(`location.hash='inicio';route()`); await p.waitForTimeout(150); await ev('navOp(true)'); await p.waitForTimeout(350);
    await p.click(SEL(TELAS[h])); await p.waitForTimeout(150);
    const S = { cotacao: '[data-pvnav="cot"]', compras: '[data-pvnav="ent"]', pessoas: '[data-psnav="eq"]', dia: '[data-dianav="rotina"]' }[h] || `a[href="#${h}"]`;
    await p.click('#nav .nvs ' + S); await p.waitForTimeout(350);
    const r = await p.evaluate(s => ({ h: location.hash, op: document.querySelector(s).getAttribute('aria-expanded'), n: document.querySelectorAll('#nav .nvs [aria-current=page]').length, men: document.body.classList.contains('navop') }), SEL(TELAS[h]));
    t(`${h}: chega na tela, menu fecha e o bloco fica marcado`, r.h === '#' + h && r.op === 'true' && r.n === 1 && !r.men, r) }
  await ev(`psV='equipe';location.hash='inicio';route()`); await p.waitForTimeout(150); await ev('navOp(true)'); await p.waitForTimeout(350); await p.click(SEL('equ')); await p.click('#nav [data-psnav="ct"]'); await p.waitForTimeout(350);
  t('Contratações abre Vagas', await ev(`location.hash==='#pessoas'&&psV==='vagas'`)); t('Contratações marcada', await p.evaluate(() => document.querySelector('#nav .nvs [aria-current=page]').textContent) === 'Contratações');
  // cliente com poucas partes liberadas: bloco de uma tela só vira item solto
  await ev(`user.c.lib={m:['estoque','faturamento','empresa']};location.hash='inicio';route();nav()`); await p.waitForTimeout(250); { const L = await topo(); t('cliente com menos partes: Financeiro e Equipe só com o que tem', L.includes('Equipe') && await p.evaluate(() => { const a = document.querySelector('#nav [data-nvbl="equipe"],#nav [data-nvbl="eqp"]') || [...document.querySelectorAll('#nav [data-nvbl]')].find(x => x.textContent.trim() === 'Equipe'); if (!a.parentNode.classList.contains('open')) a.click(); return [...document.querySelectorAll('#nav .nvx.open .nvs>*')].map(x => x.textContent.replace('Função em teste', '').trim()).join() === 'Território do gerente,Avaliar a equipe' }) && L.includes('Contador') && !L.includes('Financeiro'), L) } await ev(`delete user.c.lib`);
  // consultor vendo o cliente
  await ev(`user={cons:1,c:CLIENTES[${i}]};nav()`); { const L = await topo(); t('consultor vendo o cliente tem os blocos', ['Vendas', 'Financeiro', 'Equipe'].every(x => L.includes(x)), L) }
  t('sem erro de JavaScript', !errs.length, errs); await ctx.close() }));
console.log(R.filter(Boolean).length + ' de ' + R.length + ' passaram.'); await b.close(); process.exit(R.every(Boolean) ? 0 : 1) })();
