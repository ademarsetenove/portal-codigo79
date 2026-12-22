/* Teste da versão nova (22/12, pedido do Ademar: "deixar só após o clique do botão").
   Como rodar: na pasta do projeto, `python3 -m http.server 8079` e, em outro terminal, `node scripts/teste-versao-nova.js`.
   Prints opcionais: SHOTS=/pasta. Roda o portal real (?real=1) com o banco vazio e um version.json mais novo. */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html?real=1';
const SHOTS = process.env.SHOTS || '';
let ok = 0, falhou = 0;
const t = (nome, c) => { c ? ok++ : falhou++; console.log(c ? 'OK   ' : 'FALHA', nome) };

(async () => {
  const b = await chromium.launch();
  for (const [ap, w, h] of [['celular', 360, 780], ['computador', 1366, 850]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: SHOTS ? 2 : 1 });
    const p = await ctx.newPage(); let cargas = 0; const erros = [];
    p.on('domcontentloaded', () => cargas++);
    p.on('pageerror', e => erros.push(e.message));
    await ctx.route(/supabase\.co/, r => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
    await ctx.route(/version\.json/, r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"b":"99991231235959"}' }));
    await p.route(/index\.html/, async r => { const res = await r.fetch(); const x = (await res.text()).replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: x }) });
    const ev = s => p.evaluate(s => window.__ev(s), s);
    const bar = () => p.evaluate(() => (document.querySelector('.verbar') || {}).innerText || '');
    await p.goto(URL + '#entrar'); await p.waitForFunction(() => window.__ev); await p.waitForTimeout(3500);
    t(`${ap}: ao abrir, avisa e não recarrega sozinho`, cargas === 1 && /ersão nova/.test(await bar()));
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/1-aviso-${ap}.png` });
    const cabe = () => p.evaluate(() => { const B = document.querySelector('.verbar'), r = B.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && B.scrollWidth <= B.clientWidth + 1 && [...B.children].every((x, i, L) => { const q = x.getBoundingClientRect(), n = L[i + 1] && L[i + 1].getBoundingClientRect(); return x.scrollWidth <= x.clientWidth + 1 || getComputedStyle(x).display === 'inline' ? q.right <= r.right + 1 && (!n || n.top >= q.bottom - 1 || n.left >= q.right) : false }) });
    t(`${ap}: o aviso cabe na tela`, await cabe());

    /* sai do portal por mais de 15 s e volta (antes recarregava aqui) */
    await p.evaluate(() => { const D = Date.now; let h = true; Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); Date.now = () => D() + 60000; h = false; document.dispatchEvent(new Event('visibilitychange')); dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })) });
    await p.waitForTimeout(1500);
    t(`${ap}: ao voltar para o portal, também não recarrega`, cargas === 1);

    await p.click('[data-verdep]'); await ev('verCheck()'); await p.waitForTimeout(400);
    t(`${ap}: "Depois" esconde o aviso`, !(await bar()));
    await ev('verDep=0'); await ev('verCheck()'); await p.waitForTimeout(400);
    t(`${ap}: passada 1 hora o aviso volta`, /ersão nova/.test(await bar()));

    await p.fill('#cnpj', '123'); await p.type('#cnpj', '4'); await p.click('[data-verup]'); await p.waitForTimeout(500);
    t(`${ap}: com algo digitado, pergunta antes de recarregar`, cargas === 1 && /ainda não salvou/.test(await bar()));
    t(`${ap}: a pergunta cabe na tela`, await cabe());
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/2-pergunta-${ap}.png` });
    await ev(`cvFlush=async()=>{sessionStorage.setItem('tst-flush','1')}`);
    await p.click('[data-verup]'); await p.waitForTimeout(2500);
    t(`${ap}: no clique, envia o que faltava salvar e recarrega uma vez`, cargas === 2 && await p.evaluate(() => sessionStorage.getItem('tst-flush') === '1'));
    t(`${ap}: sem erro na tela`, !erros.length); if (erros.length) console.log(erros);
    await ctx.close();
  }
  await b.close(); console.log(`\n${ok} de ${ok + falhou} passaram.`); process.exit(falhou ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
