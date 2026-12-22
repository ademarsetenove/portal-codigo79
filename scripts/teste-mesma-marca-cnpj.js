/* Teste da opção "Mesma marca, outro CNPJ" em Dados da empresa (22/12).
   Como rodar: na pasta do projeto, `python3 -m http.server 8079` e, em outro terminal, `node scripts/teste-mesma-marca-cnpj.js`.
   Usa o protótipo (dados só no navegador, não toca no banco). Prints opcionais: SHOTS=/pasta W=390 */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html', SHOTS = process.env.SHOTS || '', W = +(process.env.W || 390);
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: W, height: W > 700 ? 900 : 844 }, isMobile: W <= 700, hasTouch: W <= 700, deviceScaleFactor: SHOTS ? 2 : 1 });
  const p = await ctx.newPage(), erros = []; p.setDefaultTimeout(8000); let bad = 0;
  const t = (n, ok, x) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FALHA ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))) };
  p.on('pageerror', e => erros.push(e.message));
  await p.route(/index\.html/, async r => { const res = await r.fetch(); const x = (await res.text()).replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: x.replace('</head>', '<style>.dcpo{display:none!important}</style></head>') }) });
  await p.goto(URL + '#entrar'); await p.waitForFunction(() => window.__ev); await p.fill('#cnpj', '59139633000128'); await p.fill('#senha', 'Ademar'); await p.click('#fLogin button[type=submit]'); await p.waitForTimeout(1200);
  const ev = s => p.evaluate(s => window.__ev(s), s), L = () => ev('st(user.c).lojas.L'), err = () => p.locator('#ljErr').innerText();
  await ev(`(()=>{const s=st(user.c);s.lojas={q:'sim',L:[]};save(user.c);location.hash='empresa'})()`); await p.waitForTimeout(700);
  await p.evaluate(() => [...document.querySelectorAll('button')].filter(b => /^Agora não$/.test(b.textContent.trim()) && b.offsetParent).forEach(b => b.click()));
  t('a opção aparece ao adicionar', (await p.locator('#ljTp option').allInnerTexts()).includes('Mesma marca, outro CNPJ'));
  t('esta conta não oferece a opção', await p.locator('[data-ljt=p] option[value=cnpj]').count() === 0);
  t('o campo CNPJ só aparece com a opção', !await p.locator('#ljCnpj').isVisible());
  await p.selectOption('#ljTp', 'cnpj'); t('escolheu: pede o CNPJ', await p.locator('#ljCnpj').isVisible());
  await p.click('#ljAdd'); t('sem CNPJ não adiciona', /14 números/.test(await err()) && (await L()).length === 1);
  await p.fill('#ljCnpj', '59.139.633/0001-28'); await p.click('#ljAdd'); t('CNPJ desta conta não serve', /desta conta/.test(await err()));
  await p.fill('#ljCnpj', '59.139.633/0002-09');
  if (SHOTS) { await p.locator('#ljAdd').scrollIntoViewIfNeeded(); await p.locator('#ljB').screenshot({ path: `${SHOTS}/1-adicionar-${W}.png` }) }
  await p.click('#ljAdd'); await p.waitForTimeout(200); let l = await L();
  t('adiciona com o nome da conta e o final do CNPJ', l.length === 2 && l[1].tp === 'cnpj' && l[1].cnpj === '59139633000209' && l[1].n === l[0].n + ' · CNPJ 0002-09', l);
  if (SHOTS) await p.locator('#ljB').screenshot({ path: `${SHOTS}/2-lista-${W}.png` });
  await p.selectOption('#ljTp', 'cnpj'); await p.fill('#ljCnpj', '59139633000209'); await p.click('#ljAdd'); t('o mesmo CNPJ não entra duas vezes', /já está na lista/.test(await err()) && (await L()).length === 2);
  const c = p.locator(`[data-ljc=${l[1].id}]`);
  await c.fill('59139633000390'); await c.dispatchEvent('change'); l = await L(); t('trocar o CNPJ troca o final no nome', l[1].cnpj === '59139633000390' && l[1].n.endsWith('0003-90'), l);
  await p.locator(`[data-ljc=${l[1].id}]`).fill(''); await p.locator(`[data-ljc=${l[1].id}]`).dispatchEvent('change'); t('não deixa apagar o CNPJ', (await L())[1].cnpj === '59139633000390' && /14 números/.test(await err()));
  await p.selectOption('#ljTp', 'marca'); await p.fill('#ljNm', 'Smash da Vila'); await p.click('#ljAdd'); l = await L(); t('outra marca continua como antes', l.length === 3 && l[2].tp === 'marca' && l[2].cnpj === '', l);
  t('não abre Transferências (é a mesma cozinha)', await ev('ljTr(user.c)') === false);
  const h = await ev(`(()=>{const c=user.c,F=fzS(c),k='2026-12',L=st(c).lojas.L;F.fatL={[k]:{p:'1000',[L[1].id]:'500',[L[2].id]:'200'}};return ljFatH(c,k)+ljFatIn(c,k)})()`);
  t('faturamento separado por CNPJ e somado', /59\.139\.633\/0003-90<b>R\$\s*500/.test(h) && /\(este\)<b>R\$\s*1\.200/.test(h) && /1\.700/.test(h) && /Mesma marca · outro CNPJ/.test(h) && !/undefined/.test(h), h.slice(0, 1500));
  t('sem rolagem lateral', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  t('sem erro de JavaScript', !erros.length, erros);
  await b.close(); console.log(bad ? bad + ' falha(s)' : 'TUDO OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
