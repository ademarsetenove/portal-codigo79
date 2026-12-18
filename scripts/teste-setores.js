/* Teste da contagem por setor (18/12, pedido do Ademar: Bebidas no Salão, no Delivery e na Câmara fria).
   Como rodar: na pasta do projeto, `python3 -m http.server 8079` e, em outro terminal, `node scripts/teste-setores.js`.
   Usa o protótipo (dados só no navegador, não toca no banco) e clica nos botões de verdade da tela.
   Prints opcionais: SHOTS=/pasta node scripts/teste-setores.js */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html';
const SHOTS = process.env.SHOTS || '';
const CNPJ = '59139633000128';

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: +(process.env.W || 390), height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: SHOTS ? 2 : 1 });
  const p = await ctx.newPage();
  const erros = [];
  p.on('pageerror', e => erros.push(e.message));
  await p.route(/index\.html/, async r => { const res = await r.fetch(); let t = await res.text(); t = t.replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: t }); });
  await p.goto(URL + '#entrar');
  await p.waitForFunction(() => window.__ev);
  await p.fill('#cnpj', CNPJ); await p.fill('#senha', 'Ademar'); await p.click('#fLogin button[type=submit]'); await p.waitForTimeout(1200);
  const ev = s => p.evaluate(s => window.__ev(s), s);
  const shot = async n => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: false }); };
  const click = async sel => { await p.evaluate(s => { const e = document.querySelector(s); if (!e) throw new Error('não achei ' + s); e.click() }, sel); await p.waitForTimeout(250); };
  const txt = () => p.evaluate(() => document.querySelector('#esB').innerText);
  const conta = async (sid, v) => {
    await click(`[data-spset="${sid}"]`);
    await p.evaluate(v => { const i = document.querySelector('[data-escq="tlata"]'); i.value = String(v); i.dispatchEvent(new Event('change', { bubbles: true })) }, v);
    await p.waitForTimeout(200);
    await click('[data-spsv]');
  };

  // restaurante de teste: 1 lata com 30 no sistema, grupo Bebidas contado por setor
  await ev(`(()=>{const c=user.c,E=estS(c);E.inv=E.inv||{};E.inv.since=Date.now();E.inv.last=Date.now();E.it=E.it.filter(x=>x.id!=='tlata');E.it.push({id:'tlata',n:'Lata de refrigerante 350 ml',cat:'Bebidas',u:'un',q:30,pr:4,pm:4,min:0});
    const S=eSet(E);E.grp=(E.grp||[]).filter(g=>g.id!=='gteste');E.grp.unshift({id:'gteste',n:'Bebidas por setor',fr:'dia',resp:'',it:['tlata'],ss:S.filter(s=>s.on).map(s=>s.id)});save(c);location.hash='estoque'})()`);
  await p.waitForTimeout(400);
  await click('#nav [data-esnav="cnt"]');
  const R = {};
  R.setores = await ev(`eSet(estS(user.c)).map(s=>s.n).join(', ')`);
  R.hubChips = await p.evaluate(() => [...document.querySelectorAll('#esB .gss span')].map(s => s.textContent).join(' | '));
  await p.evaluate(() => document.querySelector('#esB .gss')?.closest('.esgc')?.scrollIntoView({ block: 'center' }));
  await shot('1-contagem-setores-hub');

  await click('[data-spopen="gteste"]');
  await shot('2-escolher-setor');
  // tentar fechar sem nada
  await click('[data-spfc]');
  R.aviso0 = (await p.evaluate(() => (document.querySelector('#esB .spwarn') || {}).innerText || '')).replace(/\s+/g, ' ');

  await conta('s_salao', 15);           // primeira contagem do salão
  await conta('s_salao', 12);           // recontagem do salão: vale esta
  R.salaoRegistros = await ev(`(estS(user.c).sp||[]).filter(r=>r.g==='gteste'&&r.s==='s_salao').length`);
  await conta('s_deliv', 12);
  R.qAntes = await ev(`estS(user.c).it.find(x=>x.id==='tlata').q`);
  await click('[data-spfc]');            // falta a câmara fria
  R.aviso1 = (await p.evaluate(() => (document.querySelector('#esB .spwarn') || {}).innerText || '')).replace(/\s+/g, ' ');
  R.qDepoisAviso = await ev(`estS(user.c).it.find(x=>x.id==='tlata').q`);
  await shot('3-aviso-falta-setor');
  // a contagem da câmara fria pelo colaborador
  await p.evaluate(() => scrollTo(0, 0));
  await ev(`user.ger={nome:'Davi',perms:['estoque'],pv:1,cg:'estoquista'}`);
  await click('[data-spset="s_camara"]');
  await shot('4-contando-camara-fria');
  await p.evaluate(() => { const i = document.querySelector('[data-escq="tlata"]'); i.value = '12'; i.dispatchEvent(new Event('change', { bubbles: true })) });
  await p.waitForTimeout(200);
  await click('[data-spsv]');
  await ev(`delete user.ger`);
  await ev(`estoque()`);
  await shot('5-tres-setores-feitos');
  await click('[data-spfc]');
  await p.waitForTimeout(400);
  await shot('5b-fechada');
  await p.evaluate(() => { document.querySelectorAll('.toast,.mini,.miniok').forEach(e => e.remove()) });
  R.fim = await ev(`(()=>{const E=estS(user.c),x=E.it.find(y=>y.id==='tlata'),k=E.cont[E.cont.length-1],m=E.mov.filter(z=>z.id==='tlata'&&z.t==='cnt').pop();return {q:x.q,ss:x.ss&&x.ss.v,kss:k.ss&&k.ss.map(s=>s.n+': '+s.quem+' '+(s.at?'ok':'')),mss:m&&m.ss,cntTlata:E.mov.filter(z=>z.id==='tlata'&&z.t==='cnt'&&z.at===k.at).length,sp:(E.sp||[]).filter(r=>r.g==='gteste').length}})()`);

  // detalhe da contagem (dono)
  await p.evaluate(() => scrollTo(0, 0));
  await click('[data-escho]');
  await p.evaluate(() => { document.querySelectorAll('.toast').forEach(e => e.remove()) });
  R.detalhe = (await txt()).replace(/\s+/g, ' ');
  await shot('6-detalhe-por-setor');
  // tela do item
  await ev(`esCntOp=null;esV='item';esOpen='tlata';estoque()`);
  R.item = (await p.evaluate(() => (document.querySelector('#esB .esssp') || {}).innerText || '')).replace(/\s+/g, ' ');
  await p.evaluate(() => document.querySelector('#esB .esssp')?.scrollIntoView({ block: 'center' }));
  await shot('7-item-por-setor');

  // colaborador: só o setor dele, sem R$
  await ev(`(()=>{const E=estS(user.c);eSet(E).find(s=>s.id==='s_camara').resp='Davi';save(user.c);user.ger={nome:'Maria Clara',perms:['estoque'],pv:1,cg:'estoquista'};esV='cnt';esOpen=null;esSpG='gteste';estoque()})()`);
  R.colabSetores = await p.evaluate(() => [...document.querySelectorAll('#esB [data-spset]')].map(b => b.dataset.spset).join(','));
  R.colabTemReais = /R\$/.test(await txt());
  await shot('8-colaborador-so-o-setor-dele');
  await ev(`esSpG='';esCntOp=estS(user.c).cont[estS(user.c).cont.length-1].at;estoque()`);
  R.colabDetalheReais = /R\$/.test(await txt());
  await ev(`delete user.ger;esCntOp=null;esSpG='';estoque()`);

  // dono: setores da loja (criar, renomear, desativar)
  await click('[data-setop]');
  await p.fill('#setNw', 'bar'); await click('[data-setadd]');
  await p.evaluate(() => { const i = document.querySelector('[data-setn="s_deliv"]'); i.value = 'Delivery (balcão)'; i.dispatchEvent(new Event('change', { bubbles: true })) });
  await p.waitForTimeout(200);
  await click('[data-seton="s_camara"]');
  R.setoresDepois = await ev(`eSet(estS(user.c)).map(s=>s.n+(s.on?'':' (desativado)')).join(', ')`);
  await shot('9-setores-da-loja');
  R.historicoAindaTem = await ev(`(()=>{const E=estS(user.c),m=E.mov.filter(z=>z.id==='tlata'&&z.t==='cnt').pop();return Object.keys(m.ss).length})()`);

  console.log(JSON.stringify(R, null, 1));
  const ok = [], falhou = [];
  const t = (nome, cond) => (cond ? ok : falhou).push(nome);
  t('Setores padrão: Salão, Delivery, Câmara fria', R.setores === 'Salão, Delivery, Câmara fria');
  t('Tentar fechar sem nada: avisa os 3 setores que faltam', /Salão, Delivery, Câmara fria/.test(R.aviso0));
  t('Recontar o salão: guarda as duas, mas vale só a última', R.salaoRegistros === 2);
  t('Fechar faltando a Câmara fria: a tela avisa qual falta', /Falta contar: Câmara fria/.test(R.aviso1));
  t('Fechar faltando setor não mexe no estoque (continua 30)', R.qAntes === 30 && R.qDepoisAviso === 30);
  t('12 + 12 + 12 = 36 no estoque (e não 51 com a recontagem)', R.fim.q === 36);
  t('Detalhe por setor guardado no item: 12 / 12 / 12', JSON.stringify(R.fim.ss) === JSON.stringify({ s_salao: 12, s_deliv: 12, s_camara: 12 }));
  t('Lançou no estoque uma vez só (1 movimento de contagem)', R.fim.cntTlata === 1);
  t('Quem contou cada setor, dia e hora: Dono, Dono, Davi', R.fim.kss && R.fim.kss.join('|') === 'Salão: Dono ok|Delivery: Dono ok|Câmara fria: Davi ok');
  t('Rodada fechada limpa as contagens parciais', R.fim.sp === 0);
  t('Detalhe da contagem mostra a tabela por setor e a diferença contra o sistema (+6)', /Por setor/.test(R.detalhe) && /Câmara fria/.test(R.detalhe) && /\+6/.test(R.detalhe));
  t('Tela do item mostra Salão 12, Delivery 12, Câmara fria 12, Total 36', /Salão 12/.test(R.item) && /Delivery 12/.test(R.item) && /Câmara fria 12/.test(R.item) && /Total 36/.test(R.item));
  t('Colaborador vê só os setores dele (Câmara fria é do Davi)', R.colabSetores === 's_salao,s_deliv');
  t('Colaborador não vê R$ na tela de setores nem no detalhe', !R.colabTemReais && !R.colabDetalheReais);
  t('Dono cria, renomeia e desativa setor', R.setoresDepois === 'Salão, Delivery (balcão), Câmara fria (desativado), Bar');
  t('Desativar não apaga o histórico por setor', R.historicoAindaTem === 3);
  if (erros.length) falhou.push('erros na página: ' + erros.join(' | '));
  ok.forEach(n => console.log('OK   ' + n)); falhou.forEach(n => console.log('FALHOU ' + n));
  process.exitCode = falhou.length ? 1 : 0;
  await b.close();
})();
