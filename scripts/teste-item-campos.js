/* Teste dos campos da tela do item do estoque (22/12): tocar num campo dentro de "Mais detalhes" não pode redesenhar a tela
   nem tirar o cursor. Antes, não dava para editar "Quantas unidades vêm em 1 pacote?".
   Como rodar: na pasta do projeto, `python3 -m http.server 8079` e, em outro terminal, `node scripts/teste-item-campos.js`.
   Usa o protótipo (dados só no navegador, não toca no banco). Prints opcionais: SHOTS=/pasta W=390 */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html', SHOTS = process.env.SHOTS || '', W = +(process.env.W || 390);
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: W, height: W > 700 ? 900 : 844 }, isMobile: W <= 700, hasTouch: W <= 700, deviceScaleFactor: SHOTS ? 2 : 1 });
  const p = await ctx.newPage(), erros = []; p.setDefaultTimeout(6000); let bad = 0;
  const t = (n, ok, x) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FALHA ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))) };
  p.on('pageerror', e => erros.push(e.message));
  await p.route(/index\.html/, async r => { const res = await r.fetch(); const x = (await res.text()).replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: x.replace('</head>', '<style>.dcpo{display:none!important}</style></head>') }) });
  const login = async () => { await p.goto(URL + '#entrar'); await p.waitForFunction(() => window.__ev); await p.fill('#cnpj', '59139633000128'); await p.fill('#senha', 'Ademar'); await p.click('#fLogin button[type=submit]'); await p.waitForTimeout(1200) };
  await login();
  const ev = s => p.evaluate(s => window.__ev(s), s), item = k => ev(`estS(user.c).it.find(y=>y.id===esOpen).${k}`);
  const toca = s => W <= 700 ? p.tap(s) : p.click(s);
  await ev(`(()=>{const c=user.c,E=estS(c),x=E.it.find(y=>y.cat==='Bebidas');x.u='un';x.uc='pacote';x.cf=1;x.nf=1;save(c);esV='item';esOpen=x.id;location.hash='estoque';estoque()})()`);
  await p.waitForTimeout(500); await p.evaluate(() => [...document.querySelectorAll('button')].filter(b => /^Agora não$/.test(b.textContent.trim()) && b.offsetParent).forEach(b => b.click()));
  await toca('.esmore>summary'); await p.waitForTimeout(300);
  t('"Mais detalhes" abre com um toque', await p.evaluate(() => document.querySelector('.esmore').open));
  for (const f of ['cf', 'q', 'min', 'ideal', 'pr']) {
    const s = `.esmore [data-esf2="${f}"]`; await toca(s); await p.waitForTimeout(150);
    t(`o cursor fica no campo ${f}`, await p.evaluate(s => document.activeElement === document.querySelector(s), s));
  }
  const cf = '.esmore [data-esf2="cf"]';
  await toca(cf); await p.keyboard.press('Control+a'); await p.keyboard.type('12', { delay: 60 }); await p.keyboard.press('Tab'); await p.waitForTimeout(300);
  t('1 pacote = 12 fica salvo', await item('cf') === 12, await item('cf'));
  await toca(cf); await p.keyboard.press('Control+a'); await p.keyboard.type('6', { delay: 60 }); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  t('mudar de novo, com Enter, também salva', await item('cf') === 6 && await p.inputValue(cf) === '6', await item('cf'));
  if (SHOTS) { await p.evaluate(s => scrollTo(0, document.querySelector(s).getBoundingClientRect().top + scrollY - 300), cf); await p.waitForTimeout(400); await p.screenshot({ path: `${SHOTS}/item-pacote-${W}.png` }) }
  await toca('.esmore [data-esnf="0"]'); await p.waitForTimeout(200);
  t('"Entra na ficha? Sim" funciona e a caixa continua aberta', !await item('nf') && await p.evaluate(() => document.querySelector('.esmore').open));
  await p.waitForTimeout(1500); await p.reload(); await p.waitForFunction(() => window.__ev); await p.waitForTimeout(1000);
  if (!await ev('!!(user&&user.c)')) await login();
  t('continua salvo depois de recarregar', await ev(`!!(user&&user.c)&&estS(user.c).it.some(x=>x.cat==='Bebidas'&&x.uc==='pacote'&&x.cf===6)`));
  await ev(`esV='itens';esOpen=null;esCat='';location.hash='estoque';estoque()`); await p.waitForTimeout(400);
  const vm = '#v-estoque button[data-esmore]', n = await ev('esN'); if (await p.locator(vm).count()) { await p.locator(vm).click(); await p.waitForTimeout(200); t('"Ver mais itens" da lista continua funcionando', await ev('esN') === n + 40) } else console.log('--   lista sem "Ver mais" para testar');
  t('sem erro de JavaScript', !erros.length, erros);
  await b.close(); console.log(bad ? bad + ' falha(s)' : 'TUDO OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
