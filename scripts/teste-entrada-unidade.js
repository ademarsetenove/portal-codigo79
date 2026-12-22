/* Teste da entrada manual em unidade ou em pacote (22/12, pedido do Ademar): Estoque > item > Registrar movimentação > Entrada (compra).
   Como rodar: na pasta do projeto, `python3 -m http.server 8079` e, em outro terminal, `node scripts/teste-entrada-unidade.js`.
   Usa o protótipo (dados só no navegador, não toca no banco). Prints opcionais: SHOTS=/pasta W=390 */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html', SHOTS = process.env.SHOTS || '', W = +(process.env.W || 390);
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: W, height: W > 700 ? 900 : 844 }, isMobile: W <= 700, hasTouch: W <= 700, deviceScaleFactor: SHOTS ? 2 : 1 });
  const p = await ctx.newPage(), erros = []; p.setDefaultTimeout(6000); let bad = 0;
  const t = (n, ok, x) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FALHA ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))) };
  p.on('pageerror', e => erros.push(e.message));
  await p.route(/index\.html/, async r => { const res = await r.fetch(); const x = (await res.text()).replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: x.replace('</head>', '<style>.dcpo{display:none!important}</style></head>') }) });
  await p.goto(URL + '#entrar'); await p.waitForFunction(() => window.__ev); await p.fill('#cnpj', '59139633000128'); await p.fill('#senha', 'Ademar'); await p.click('#fLogin button[type=submit]'); await p.waitForTimeout(1200);
  const ev = s => p.evaluate(s => window.__ev(s), s), toca = s => W <= 700 ? p.tap(s) : p.click(s);
  const id = await ev(`estS(user.c).it.find(y=>y.cat==='Bebidas').id`), X = `estS(user.c).it.find(y=>y.id==='${id}')`;
  const abre = async (o, k = 'in') => { await ev(`(()=>{const x=${X};['uc','cf','emb','pm'].forEach(k=>delete x[k]);Object.assign(x,{u:'un',q:0,min:24,pr:1.325},${JSON.stringify(o)});save(user.c);location.hash='estoque';esMvGo(x,'${k}')})()`); await p.waitForTimeout(400); await p.evaluate(() => [...document.querySelectorAll('button')].filter(b => /^Agora não$/.test(b.textContent.trim()) && b.offsetParent).forEach(b => b.click())) };
  const it = () => ev(`(()=>{const x=${X},m=estS(user.c).mov.filter(m=>m.id===x.id).pop();return {q:x.q,pr:+(+x.pr).toFixed(4),pm:x.pm&&+x.pm.toFixed(4),cf:x.cf,mq:m&&m.q,mp:m&&m.p,em:m&&m.em}})()`);
  const op = () => p.locator('[data-esmvk]').allInnerTexts(), txt = () => p.locator('.esmvp').innerText(), salva = async () => { await toca('.esmvp [data-esmv]'); await p.waitForTimeout(250) };
  const conta = async () => (await p.locator('#esMc').innerText()).replace(/\u00a0/g, ' ');

  await abre({ uc: 'pacote', cf: 12 });
  t('mostra as duas opções', JSON.stringify(await op()) === '["Pacote com 12 unidades","Unidade"]', await op());
  t('começa em pacote, com quantidade e preço por pacote', /Quantidade \(pacote\)/.test(await txt()) && /Preço pago por pacote/.test(await txt()) && await p.getAttribute('#esMp', 'placeholder') === '15,9', await txt());
  await p.fill('#esMq', '3'); await p.fill('#esMp', '18');
  t('a conta aparece antes de salvar', /3 pacotes = 36 unidades no estoque · total R\$ 54,00 · R\$ 1,50 por unidade/.test(await conta()), await conta());
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/1-pacote-${W}.png` });
  await salva(); let r = await it();
  t('3 pacotes a R$ 18 viram 36 unidades a R$ 1,50', r.q === 36 && r.pr === 1.5 && r.pm === 1.5 && r.mq === 36 && r.mp === 1.5 && r.em === '3 pacotes', r);
  t('o histórico diz como entrou', await ev(`/36 UND \\(3 pacotes\\)/.test(estMovRow(estS(user.c).mov.filter(m=>m.id==='${id}').pop(),${X}))`));

  await abre({ uc: 'pacote', cf: 12, q: 10 }); await p.fill('#esMq', '5'); await p.fill('#esMp', '18'); await p.fill('#esMo', 'feira');
  await toca('[data-esmvk="1"]'); await p.waitForTimeout(200);
  t('em unidade: troca os nomes, guarda quantidade e observação, limpa o preço', /Quantidade \(unidade\)/.test(await txt()) && await p.inputValue('#esMq') === '5' && await p.inputValue('#esMo') === 'feira' && await p.inputValue('#esMp') === '' && await p.getAttribute('#esMp', 'placeholder') === '1,325');
  await p.fill('#esMp', '1,40'); if (SHOTS) await p.screenshot({ path: `${SHOTS}/2-unidade-${W}.png` });
  await salva(); r = await it();
  t('5 unidades somam 5, sem conversão', r.q === 15 && r.pr === 1.4 && r.mq === 5 && !r.em, r);

  await abre({ uc: 'pacote', cf: 12 }); await p.fill('#esMq', '1'); await salva(); r = await it();
  t('sem preço, mantém o último', r.q === 12 && r.pr === 1.325, r);

  await abre({ uc: 'pacote' });
  t('pacote sem quantidade cadastrada: pergunta quantas vêm', /Quantas unidades vêm em 1 pacote\?/.test(await txt()), await txt());
  await p.fill('#esMq', '2'); await salva(); t('não salva sem essa resposta', (await it()).q === 0 && await p.locator('#esMf').isVisible());
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/3-falta-${W}.png` });
  await p.fill('#esMf', '6'); await salva(); r = await it(); t('salva, converte e guarda no cadastro', r.q === 12 && r.cf === 6, r);

  await abre({ u: 'pacote', uc: 'un', cf: 1 / 50, pr: 10 });
  t('conta em pacote e compra em unidade', JSON.stringify(await op()) === '["Unidade","Pacote com 50 unidades"]', await op());
  await p.fill('#esMq', '100'); await p.fill('#esMp', '0,30'); await salva(); r = await it(); t('100 unidades a R$ 0,30 viram 2 pacotes a R$ 15', r.q === 2 && r.pr === 15, r);

  await abre({ u: 'g', uc: 'kg', cf: 1000, pr: .09 }); t('kg e g', JSON.stringify(await op()) === '["kg","g"]', await op());
  await p.fill('#esMq', '1,5'); await salva(); t('1,5 kg vira 1.500 g', (await it()).q === 1500, await it());

  await abre({ uc: 'pacote', cf: 12, emb: [{ n: 'Fardo com 24', f: 24 }] }); await toca('[data-esmvk="2"]'); await p.waitForTimeout(150); await p.fill('#esMq', '2'); await salva(); r = await it();
  t('outra embalagem cadastrada também entra', r.q === 48 && r.em === '2 × Fardo com 24', r);

  await abre({}); t('compra e conta igual: só a unidade e o botão de outra embalagem', JSON.stringify(await op()) === '["Unidade"]' && await p.locator('[data-embout]').count() === 1 && /Quantidade \(unidade\)/.test(await txt()));
  await abre({ uc: 'pacote', cf: 12, q: 10 }, 'out'); t('saída continua na unidade de contagem', (await op()).length === 0 && /Quantidade \(unidade\)/.test(await txt()));
  await p.fill('#esMq', '4'); await salva(); t('saída de 4 tira 4', (await it()).q === 6, await it());
  t('sem rolagem lateral', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  t('sem erro de JavaScript', !erros.length, erros);
  await b.close(); console.log(bad ? bad + ' falha(s)' : 'TUDO OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
