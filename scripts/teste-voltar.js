/* Teste do Voltar (18/12, pedido do Ademar: "clicou em voltar e voltou para o Início").
   Como rodar: na pasta do projeto, `python3 -m http.server 8079` e, em outro terminal, `node scripts/teste-voltar.js` (celular) ou `PC=1 node scripts/teste-voltar.js` (computador).
   Usa o protótipo (dados só no navegador). Prova que o Voltar do portal e o do navegador/celular voltam para a tela de antes,
   também dentro da mesma página (item do estoque, abas de Pessoas), e que o "Voltar" de dentro da tela não empilha passos. */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html';
const CNPJ = '59139633000128';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...(process.env.PC ? { viewport: { width: 1366, height: 850 } } : { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }) });
  await ctx.route(/wa\.me|whatsapp/, r => r.abort());
  const erros = [];
  const p = await ctx.newPage();
  p.on('pageerror', e => erros.push(e.message));
  p.on('dialog', d => d.dismiss());
  await p.route(/index\.html/, async r => { const res = await r.fetch(); let t = await res.text(); t = t.replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: t }); });
  await p.goto(URL + '#entrar');
  await p.waitForFunction(() => window.__ev);
  await p.fill('#cnpj', CNPJ); await p.fill('#senha', 'Ademar'); await p.click('#fLogin button[type=submit]'); await p.waitForTimeout(1200);
  const ev = s => p.evaluate(s => window.__ev(s), s);
  const click = async sel => { await p.evaluate(s => { const e = document.querySelector(s); if (!e) throw new Error('não achei ' + s); e.scrollIntoView({ block: 'center' }); e.click() }, sel); await p.waitForTimeout(500); };
  const onde = () => ev(`location.hash+'|'+esV+'|'+psV`);
  const ok = [], falhou = [];
  const t = (nome, cond, info) => (cond ? ok : falhou).push(nome + (cond ? '' : '  → ' + JSON.stringify(info)));
  await ev(`(()=>{const E=estS(user.c);E.inv=E.inv||{};E.inv.since=Date.now();E.inv.last=Date.now();save(user.c);document.documentElement.classList.remove('invlock');location.hash='inicio'})()`);
  await p.waitForTimeout(600);

  // Início → Estoque (lista de itens) → item → Voltar do portal = lista de itens, não o Início
  await ev(`esV='itens';location.hash='estoque'`); await p.waitForTimeout(600);
  const id = await ev(`(document.querySelector('[data-esop]')||{}).dataset?.esop||''`);
  t('tem item para abrir', !!id, id);
  await click(`[data-esop="${id}"]`);
  t('abriu o item', (await onde()).startsWith('#estoque|item'), await onde());
  await click('#vtb');
  t('Voltar do portal volta para a lista de itens', (await onde()).startsWith('#estoque|itens'), await onde());
  // de novo no item e o voltar do navegador/celular
  await click(`[data-esop="${id}"]`);
  await p.goBack(); await p.waitForTimeout(500);
  t('Voltar do navegador volta para a lista de itens', (await onde()).startsWith('#estoque|itens'), await onde());
  await p.goForward(); await p.waitForTimeout(500);
  t('Avançar do navegador reabre o item', (await onde()).startsWith('#estoque|item|'), await onde());
  // botão "Voltar" de dentro da tela (esBack) não empilha: depois dele, o Voltar do portal vai para o Início
  const bk = await ev(`!!document.querySelector('.esbk[data-esv]')`);
  if (bk) {
    await click('.esbk[data-esv]');
    t('voltar de dentro da tela leva à lista', (await onde()).startsWith('#estoque|itens'), await onde());
    await click('#vtb');
    t('depois, o Voltar do portal vai para o Início (sem passo repetido)', (await onde()).startsWith('#inicio'), await onde());
  } else t('item tem o botão de voltar de dentro', false, 'sem .esbk');

  // Pessoas: troca de aba e volta
  await ev(`psV='equipe';location.hash='pessoas'`); await p.waitForTimeout(600);
  const abas = await ev(`[...document.querySelectorAll('[data-psv]')].map(x=>x.dataset.psv)`);
  const outra = abas.find(a => a !== 'equipe');
  if (outra) {
    await click(`[data-psv="${outra}"]`);
    t('Pessoas trocou de aba', (await onde()).endsWith('|' + outra), await onde());
    await click('#vtb');
    t('Voltar em Pessoas volta para a aba de antes', (await onde()).endsWith('|equipe') && (await onde()).startsWith('#pessoas'), await onde());
  } else t('Pessoas tem abas', false, abas);

  // Entre páginas continua igual: Pessoas → Fichas → Voltar = Pessoas
  await ev(`location.hash='fichas'`); await p.waitForTimeout(500);
  await click('#vtb');
  t('Voltar entre páginas continua funcionando', (await onde()).startsWith('#pessoas'), await onde());

  t('sem erro no console', !erros.length, erros);
  console.log('OK ' + ok.length + '\n  ' + ok.join('\n  '));
  if (falhou.length) console.log('FALHOU ' + falhou.length + '\n  ' + falhou.join('\n  '));
  await b.close(); process.exit(falhou.length ? 1 : 0);
})();
