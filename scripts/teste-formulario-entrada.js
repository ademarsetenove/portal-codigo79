/* Teste do formulário de entrada (21/12, pedido do Ademar): o cliente responde pelo link #entrada, o cadastro entra em Pedidos de acesso e o consultor lê as respostas.
   Como rodar: `python3 -m http.server 8079` na pasta do projeto e `node scripts/teste-formulario-entrada.js`. Prints: SHOTS=/pasta. Todos os dados são inventados. */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html';
const SHOTS = process.env.SHOTS || '';
const R = []; const ok = (c, m) => R.push([!!c, m]);
(async () => {
  const b = await chromium.launch();
  for (const W of [360, 1280]) {
    const ctx = await b.newContext({ viewport: { width: W, height: W < 600 ? 800 : 860 }, deviceScaleFactor: SHOTS ? 2 : 1 });
    const p = await ctx.newPage(); const erros = []; p.on('pageerror', e => erros.push(e.message));
    await p.route(/viacep/, r => r.fulfill({ json: { logradouro: 'Rua Exemplo', bairro: 'Centro', localidade: 'Campina Grande', uf: 'PB' } }));
    await p.route(/index\.html/, async r => { const res = await r.fetch(); let t = await res.text(); t = t.replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: t }); });
    const ev = s => p.evaluate(s => window.__ev(s), s);
    const shot = async n => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${n}-${W < 600 ? 'celular' : 'computador'}.png` }); };
    const largo = async n => ok(await p.evaluate(() => { const v = document.querySelector('#feV') || document.documentElement; return v.scrollWidth <= v.clientWidth + 1 && [...document.querySelectorAll('#feV input,#feV button,#feV textarea,#feV select')].every(e => { const r = e.getBoundingClientRect(); return !r.width || (r.left >= 0 && r.right <= innerWidth + 1); }); }), `${W}: ${n} cabe na tela`);
    await p.goto(URL + '#entrada'); await p.waitForSelector('#feF');
    await p.waitForTimeout(300); await shot('1-inicio'); await largo('etapa 1');
    await p.click('#feF [type=submit]');
    ok(/CNPJ válido/.test(await p.innerText('#feE')), `${W}: pede o CNPJ antes de continuar`);
    await p.goto(URL + '#entrada/7'); await p.waitForTimeout(200);
    ok(/Etapa 1 de/.test(await p.innerText('.feb')), `${W}: não dá para pular etapa pelo endereço`);
    const cn = await ev(`mkCnpj('123456780001')`);
    for (const [id, v] of [['feCnpj', cn], ['feNome', 'Restaurante Exemplo'], ['feRaz', 'Exemplo Alimentos LTDA'], ['feIg', '@exemplo'], ['feSite', 'não tenho'], ['feCep', '58400000'], ['feNum', '10'], ['feDono', 'Pessoa Teste'], ['feWa', '83999990000']]) await p.fill('#' + id, v);
    await p.selectOption('#feSeg', 'Hamburgueria'); await p.waitForTimeout(300);
    ok(await p.inputValue('#feCid') === 'Campina Grande' && await p.inputValue('#feUf') === 'PB', `${W}: CEP preenche o endereço`);
    await p.click('#feF [type=submit]'); await p.waitForTimeout(150);
    ok(/Etapa 2 de/.test(await p.innerText('.feb')), `${W}: vai para a etapa 2`);
    await p.click('#feF [type=submit]');
    ok(/Faltam 7 respostas/.test(await p.innerText('#feE')), `${W}: avisa o que falta na etapa`);
    if (W < 600) { await p.reload(); await p.waitForSelector('#feF'); ok(/Etapa 2 de/.test(await p.innerText('.feb')) && await ev(`feDraft().b.nome`) === 'Restaurante Exemplo', `${W}: recarregar mantém a etapa e as respostas`); }
    const n = await ev('FEN');
    for (let i = 2; i <= n; i++) {
      await p.waitForFunction(i => document.querySelector('.feb').innerText.includes('Etapa ' + i + ' de'), i);
      const Q = await ev(`FEQ[${i - 1}][2].map(q=>({id:q[0],t:q[1],o:feOps(q),b:[].concat((q[3]||{}).b||[]),se:(q[3]||{}).se}))`);
      for (const q of Q) {
        const s = `[data-feq="${q.id}"]`; if (!(await p.$eval(s, e => e.offsetParent !== null))) continue;
        if (q.t === 't' || q.t === 'l') await p.fill(s + (q.t === 't' ? ' input' : ' textarea'), 'Resposta de teste ' + q.id);
        else await p.click(`${s} [data-feo="${q.id === 'est_sal' ? 'Sim, tenho salão' : q.id === 'etq_inv' || q.id === 'fin_sis' ? 'Não' : q.t === 'n' ? '2' : q.t === 'm' ? q.o[0] : q.b[0] || q.o[0]}"]`);
      }
      await largo('etapa ' + i);
      if (i === 3) ok(await p.isVisible('[data-feq="est_lug"]'), `${W}: com salão, pergunta os lugares`);
      if (i === 4) { ok(!(await p.isVisible('[data-feq="fin_sisq"]')), `${W}: sem sistema financeiro, não pergunta qual`); await p.click('[data-feq="fin_doc"] [data-feo="Nenhum destes"]'); ok(await ev(`feDraft().r.fin_doc.join()`) === 'Nenhum destes', `${W}: "Nenhum destes" desmarca o resto`); await p.$eval('#feV', e => e.scrollTop = 900); await shot('2-financeiro'); }
      if (i === 5) { await p.goBack(); await p.waitForTimeout(150); ok(/Etapa 4 de/.test(await p.innerText('.feb')), `${W}: Voltar do navegador volta uma etapa`); await p.goForward(); await p.waitForTimeout(150); }
      if (i === n) { await p.click('#feF [type=submit]'); ok(/autorização/.test(await p.innerText('#feE')), `${W}: pede a autorização`); await p.check('#feOk'); await shot('3-notas'); }
      await p.click('#feF [type=submit]');
    }
    await p.waitForSelector('.ivok'); await shot('4-enviado');
    ok(/Recebemos tudo/.test(await p.innerText('#feV')) && !(await ev(`LS.get('c79-entrada',null)`)), `${W}: envia e limpa o rascunho`);
    ok(await ev(`pedS().length===1&&pedS()[0].cnpj===digits(${JSON.stringify(cn)})&&pedS()[0].cidade==='Campina Grande'`), `${W}: o cadastro entrou em Pedidos de acesso`);
    ok(await ev(`!('fin_sisq' in LS.get('c79-ent',[])[0].r)`), `${W}: não guarda pergunta escondida`);
    // consultor
    await ev(`user={cons:true};location.hash='pedidos'`); await p.waitForSelector('#v-pedidos [data-feopen]');
    await p.click('#pdLink'); await p.waitForTimeout(100);
    ok(/#entrada$/.test(await p.inputValue('#pdSendL')) && await ev(`cadMsg('Ana').includes('#entrada')`), `${W}: a caixa manda o link do formulário`);
    await shot('5-mandar-link');
    await p.click('#pdSend [data-cdtp="cad"]'); ok(/#cadastro$/.test(await p.inputValue('#pdSendL')) && await ev(`cadMsg('').includes('#cadastro')`), `${W}: e também só o cadastro`);
    await p.click('#v-pedidos .pdc [data-feopen]'); await p.waitForSelector('.fev');
    const tx = await p.innerText('.fev');
    ok(/Pontos de atenção/.test(tx) && tx.includes('Não faz inventário') && !tx.includes('undefined'), `${W}: mostra as respostas e os pontos de atenção`);
    await p.waitForTimeout(400); await shot('6-respostas');
    const [pdf] = await Promise.all([ctx.waitForEvent('page'), p.click('[data-fepdf]')]); await pdf.waitForLoadState(); ok(/Todas|Seu restaurante/.test(await pdf.innerText('body')) && (await pdf.innerText('body')).includes('Resposta de teste obj_dor'), `${W}: PDF traz as respostas`); await pdf.close();
    await p.keyboard.press('Escape'); ok(!(await p.isVisible('.fev')), `${W}: Esc fecha as respostas`);
    await p.click('#v-pedidos .pdc [data-feopen]'); await p.waitForTimeout(450); await p.goBack(); await p.waitForTimeout(300);
    ok(!(await p.isVisible('.fev')) && await ev(`location.hash`) === '#pedidos', `${W}: Voltar fecha as respostas e fica na página`);
    await p.click('[data-pdok]'); await p.waitForTimeout(300); await ev(`location.hash='clientes'`); await p.waitForTimeout(400);
    ok(await ev(`(()=>{const f=fcOf(digits(${JSON.stringify(cn)}));return f&&f.end.rua==='Rua Exemplo'&&f.wpp==='83999990000'&&f.s1==='Pessoa Teste'})()`), `${W}: liberado, a ficha em Clientes já vem preenchida`);
    await ev(`abrirCli(CLIENTES.findIndex(c=>c.cnpj===digits(${JSON.stringify(cn)})))`); await p.waitForTimeout(200);
    ok(/Formulário de entrada\s*Respondido em/.test(await p.innerText('#bEdit')), `${W}: o cliente mostra que respondeu`);
    ok(!erros.length, `${W}: sem erros na página ${erros.join(' | ')}`);
    await ctx.close();
  }
  await b.close();
  R.forEach(([c, m]) => console.log((c ? 'OK  ' : 'FALHOU ') + m)); console.log(`${R.filter(r => r[0]).length}/${R.length}`); process.exit(R.every(r => r[0]) ? 0 : 1);
})();
