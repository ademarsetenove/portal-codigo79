/* Calendário do consultor (01/01/2027). Como rodar: `python3 -m http.server 8079` na pasta do projeto e, em outro terminal, `node scripts/teste-calendario.js` (PARTE=pc, 390 ou 360 roda só um pedaço).
   Relógio fixo em seg, 04/01/2027, 10h20. SHOTS=pasta grava as telas. */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html', SH = process.env.SHOTS;
const R = []; const t = (n, ok, d) => { R.push(!!ok); console.log(ok ? 'OK    ' : 'FALHOU', n, ok ? '' : JSON.stringify(d || '').slice(0, 400)) };
const abrir = async (b, W, H) => {
  const mob = W < 800, ctx = await b.newContext({ viewport: { width: W, height: H }, isMobile: mob, hasTouch: mob, deviceScaleFactor: SH ? 2 : 1, timezoneId: 'America/Fortaleza', locale: 'pt-BR' });
  await ctx.route(/wa\.me|supabase\.co|googleapis|instagram/, r => r.abort());
  const p = await ctx.newPage(); p.setDefaultTimeout(5000); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.clock.install({ time: new Date('2027-01-04T10:20:00-03:00') });
  await p.route(/index\.html/, async r => { const res = await r.fetch(); let x = await res.text(); x = x.replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: x }) });
  await p.goto(URL + '#entrar'); await p.waitForFunction(() => window.__ev); p.ev = s => p.evaluate(s => window.__ev(s), s);
  await p.click('#asCons'); await p.ev(`location.hash='cal';route()`); await p.waitForSelector('#klQ'); return p };
const SEED = `(()=>{const P=(id,o)=>kPut(id,'ev',kLimpa(o));kTx(()=>{
P('a',{t:'Viagem para São Paulo',cat:'via',ad:true,d:'2027-01-06',d2:'2027-01-08',via:{de:'Campina Grande',para:'São Paulo',tr:'Avião',hi:'06:10',hv:'19:40',hot:'Hotel Paulista'}});
P('b',{t:'Reunião com Davi',cat:'reu',d:'2027-01-04',h:'11:00',h2:'12:00',loc:'Loja'});P('c',{t:'Gravar aula',cat:'tra',d:'2027-01-04',h:'14:00',h2:'16:30'});P('d',{t:'Café com fornecedor',cat:'reu',d:'2027-01-04',h:'14:30',h2:'15:30'});
P('e',{t:'Mentoria em grupo',cat:'cli',d:'2026-12-22',h:'19:00',h2:'20:30',rep:{f:'w'}});P('f',{t:'Palestra na Abrasel',cat:'eve',d:'2027-01-07',h:'10:00',h2:'11:30'});P('g',{t:'Aniversário da Ana',cat:'pes',ad:true,d:'2027-01-06',rep:{f:'y'}});
P('h',{t:'Planejar conteúdo',cat:'tra',d:'2027-01-05',h:'09:00',h2:'10:30'});P('i',{t:'Academia',cat:'pes',d:'2027-01-04',h:'07:00',h2:'08:00',rep:{f:'u'}});
kPut('t1','tf',{t:'Enviar proposta do food park',d:'2027-01-05',at:1});kPut('t2','tf',{t:'Escolher fotos do evento',d:'',at:2});kPut('t3','tf',{t:'Renovar o seguro do carro',d:'2027-01-02',at:3})})})()`;
(async () => {
  const PT = process.env.PARTE || 'pc,390,360'; const b = await chromium.launch(); const shot = async (p, n) => { if (SH) { await p.clock.runFor(600); await p.evaluate(() => document.querySelectorAll('.mini,.undot').forEach(x => x.remove())); await p.screenshot({ path: `${SH}/${n}.png` }) } };
  if (PT.includes('pc')) {
  const p = await abrir(b, 1440, 900), ev = p.ev;
  /* frases */
  const F = [['Reunião com Davi amanhã 15h', { t: 'Reunião com Davi', d: '2027-01-05', h: '15:00', h2: '16:00', cat: 'reu' }], ['Viagem para São Paulo de 10 a 13 de janeiro', { t: 'Viagem para São Paulo', d: '2027-01-10', d2: '2027-01-13', ad: true, cat: 'via' }], ['Médico sexta 9h30', { t: 'Médico', d: '2027-01-08', h: '09:30', cat: 'pes' }], ['Palestra em Recife 20/3 das 19h às 21h', { t: 'Palestra em Recife', d: '2027-03-20', h: '19:00', h2: '21:00', cat: 'eve' }], ['Toda terça 19h mentoria em grupo', { t: 'Mentoria em grupo', d: '2027-01-05', h: '19:00', rep: { f: 'w' } }], ['Comprar 2 cadeiras', { t: 'Comprar 2 cadeiras', tf: 1 }], ['Gravar vídeo hoje às 14h por 2 horas', { t: 'Gravar vídeo', d: '2027-01-04', h: '14:00', h2: '16:00' }], ['Almoço com João dia 15 meio-dia', { t: 'Almoço com João', d: '2027-01-15', h: '12:00' }], ['Call 9h', { t: 'Call', d: '2027-01-05', h: '09:00' }], ['Férias 1/2 a 10/2', { t: 'Férias', d: '2027-02-01', d2: '2027-02-10', ad: true }], ['Voo para Natal 28/12', { d: '2027-12-28', cat: 'via' }], ['Evento 3 de janeiro', { d: '2028-01-03' }], ['Jantar sábado 23h', { h: '23:00', h2: '00:00', d: '2027-01-09', d2: '2027-01-10' }], ['Visita segunda-feira 8:30', { t: 'Visita', d: '2027-01-11', h: '08:30' }]];
  for (const [s, x] of F) { const r = await ev(`kLe(${JSON.stringify(s)})`); t('frase: ' + s, Object.keys(x).every(k => JSON.stringify(r[k]) === JSON.stringify(x[k])), r) }
  await p.fill('#klQ', 'Reunião com Davi amanhã 15h'); await shot(p, 'frase'); await p.press('#klQ', 'Enter'); t('marcar pela frase', await p.locator('.klev:has-text("Reunião com Davi")').count() === 1);
  await p.click('.undot button'); t('desfazer tira o compromisso', await p.locator('.klev').count() === 0);
  await ev(SEED); await shot(p, 'semana');
  t('semana: viagem de 3 dias numa barra', await p.locator('.klga .klbr:has-text("São Paulo")').count() === 1); t('semana: repetidos', await p.locator('.klev:has-text("Academia")').count() === 5 && await p.locator('.klev:has-text("Mentoria em grupo")').count() === 1);
  const A = await p.locator('.klev:has-text("Gravar aula")').boundingBox(), B = await p.locator('.klev:has-text("Café com")').boundingBox(); t('horários que batem ficam lado a lado', A.x + A.width <= B.x + 1, [A, B]);
  /* arrastar */
  const mv = async (x, y, X, Y) => { await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move((x + X) / 2, (y + Y) / 2, { steps: 4 }); await p.mouse.move(X, Y, { steps: 4 }); await p.mouse.up(); await p.clock.runFor(400) };
  const col = d => p.locator(`[data-kcol="${d}"]`).boundingBox();
  let C5 = await col('2027-01-05'), E = await p.locator('.klev:has-text("Reunião com Davi")').boundingBox(); await mv(E.x + 20, E.y + 10, C5.x + 30, E.y + 10 + 104);
  t('arrastar muda dia e hora', await ev(`JSON.stringify([KL.L.b.dados.d,KL.L.b.dados.h,KL.L.b.dados.h2])`) === '["2027-01-05","13:00","14:00"]', await ev('KL.L.b')); t('arrastar não abre a janela', await p.locator('#klD').count() === 0);
  E = await p.locator('.klev:has-text("Reunião com Davi")').boundingBox(); await mv(E.x + 20, E.y + E.height - 3, E.x + 20, E.y + E.height - 3 + 52); t('puxar embaixo aumenta', await ev('KL.L.b.dados.h2') === '15:00', await ev('KL.L.b'));
  E = await p.locator('.klev:has-text("Academia")').nth(1).boundingBox(); await mv(E.x + 20, E.y + 8, E.x + 20, E.y + 8 + 52); t('mexer em repetido pergunta quais', await p.locator('#klD:has-text("Só este dia")').count() === 1); await p.click('[data-kon=um]');
  t('só este dia', await ev(`KL.L.i.dados.ex.join()==='2027-01-05'&&kOcc('2027-01-04','2027-01-08').filter(o=>o.e.t==='Academia').map(o=>o.a/60).join()==='7,8,7,7,7'`), await ev(`[KL.L.i.dados,kOcc('2027-01-04','2027-01-08').filter(o=>o.e.t==='Academia').map(o=>o.d+o.a)]`)); 
  const TK = await p.locator('[data-kt=t2]').boundingBox(), C6 = await col('2027-01-05'); const SC = await p.locator('.klsc').boundingBox(); await mv(TK.x + 90, TK.y + 14, C6.x + 30, SC.y + 400); t('tarefa arrastada vira compromisso', await ev(`!KL.L.t2&&Object.values(KL.L).some(r=>r.tipo==='ev'&&r.dados.t==='Escolher fotos do evento')`), await ev(`[KL.f&&KL.f.e,KL.dr]`)); await p.click('.undot button'); t('desfazer devolve a tarefa', await ev(`!!KL.L.t2&&!Object.values(KL.L).some(r=>r.tipo==='ev'&&r.dados.t==='Escolher fotos do evento')`));
  const C9 = await col('2027-01-09'); await mv(C9.x + 20, SC.y + 200, C9.x + 20, SC.y + 278); t('arrastar no vazio cria com a duração', await ev(`KL.f&&KL.f.e.d==='2027-01-09'&&kM(KL.f.e.h2)-kM(KL.f.e.h)===90`), await ev('KL.f&&KL.f.e')); await p.keyboard.press('Escape');
  /* formulário */
  await p.click('[data-knew].klnw2'); await p.click('[data-ksv]'); t('sem título avisa', /Escreva um título/.test(await p.innerText('#kfE'))); await p.click('[data-kfc=via]'); await p.fill('#kfPa', 'Recife'); await p.fill('#kfD', '2027-01-12'); await p.dispatchEvent('#kfD', 'change'); t('mudar a ida leva a volta', await p.inputValue('#kfD2') === '2027-01-12', await p.inputValue('#kfD2')); await p.fill('#kfD2', '2027-01-14'); await p.dispatchEvent('#kfD2', 'change'); await shot(p, 'viagem'); await p.click('[data-ksv]');
  t('viagem salva com título sozinho', await ev(`Object.values(KL.L).some(r=>r.dados.t==='Viagem para Recife'&&r.dados.d2==='2027-01-14'&&r.dados.ad)`)); await ev(`KL.d='2027-01-04';calend()`);
  await p.click('.klev:has-text("Palestra")'); t('avisa que está em viagem', /em viagem: Viagem para São Paulo/.test(await p.innerText('#kfA'))); await p.fill('#kfH', '14:00'); await p.dispatchEvent('#kfH', 'change'); t('mudar o começo leva o fim', await p.inputValue('#kfH2') === '15:30'); await p.click('[data-kdel]'); t('excluir', await ev('!KL.L.f')); await p.click('.undot button'); t('desfazer excluir', await ev('!!KL.L.f'));
  await p.click('.klev:has-text("Mentoria em grupo")'); await p.click('[data-kdel]'); await p.click('[data-kon=dai]'); t('excluir este e os próximos', await ev(`kOcc('2026-12-20','2027-02-20').filter(o=>o.e.id==='e').length`) === 2); await p.click('.undot button');
  await p.click('.klev:has-text("Mentoria em grupo")'); await p.fill('#kfH', '20:00'); await p.dispatchEvent('#kfH', 'change'); await p.click('[data-ksv]'); await p.click('[data-kon=todos]'); t('mudar todos', await ev(`KL.L.e.dados.h==='20:00'&&KL.L.e.dados.d==='2026-12-22'`), await ev('KL.L.e'));
  /* meses e repetição */
  t('todo mês no dia 31 cai no último dia', await ev(`kBate('m','2027-01-31','2027-02-28')&&!kBate('m','2027-01-31','2027-03-30')`)); t('feriados', await ev(`[kFer('2027-02-09'),kFer('2027-03-26'),kFer('2027-03-28'),kFer('2027-05-27')].join()`) === 'Carnaval,Sexta-feira Santa,Páscoa,Corpus Christi');
  await p.keyboard.press('m'); await shot(p, 'mes'); t('mês', await p.locator('.klwk').count() === 6 && await p.locator('.klwk .klbr:has-text("São Paulo")').count() === 1);
  const X = await p.locator('.klwk .klbr:has-text("São Paulo")').boundingBox(), Y = await p.locator('.klwk [data-kday="2027-01-20"]').boundingBox(); await mv(X.x + 30, X.y + 10, Y.x + 40, Y.y + 80); t('arrastar viagem no mês', await ev(`KL.L.a.dados.d+KL.L.a.dados.d2`) === '2027-01-202027-01-22', await ev('KL.L.a')); await p.click('.undot button');
  await p.keyboard.press('l'); await shot(p, 'lista'); t('lista', await p.locator('.klit').count() > 10); await p.click('[data-kbus]'); await p.fill('#klS', 'hotel paulista'); t('busca acha pelo hotel', await p.locator('.klit').count() === 1); await p.click('[data-kbx]');
  await p.click('[data-kliv]'); const lv = await p.innerText('#klD'); await shot(p, 'livres'); t('horários livres sem os dias de viagem', /ter, 5 jan/.test(lv) && !/, [678] jan/.test(lv) && /seg, 4 jan\s+11h às 14h, 16h30 às 18h/.test(lv), lv); await p.keyboard.press('Escape');
  /* guardar e voltar */
  await p.keyboard.press('s'); await p.click('[data-khid=pes]'); t('esconder categoria', await p.locator('.klev:has-text("Academia")').count() === 0); await p.click('[data-khid=pes]');
  await p.click('[data-kv=mes]'); await p.clock.runFor(300); await p.click('[data-kv=lista]'); await p.clock.runFor(300); await p.goBack(); await p.clock.runFor(300); t('Voltar volta uma tela', await ev('location.hash+KL.v') === '#calmes', await ev('location.hash+KL.v'));
  await ev(`kTx(()=>kPut('z','ev',kLimpa({t:'<img src=x onerror=alert(1)>',cat:'reu',d:'2027-01-04',h:'10:40',h2:'11:00',lem:30})))`); await ev('kLemb()'); t('lembrete aparece e texto não vira código', await p.locator('.klal:has-text("<img")').count() === 1 && await p.locator('#v-cal img,.klal img').count() === 0);
  t('sem erro no computador', !p.errs.length, p.errs);
  }
  /* celular */
  for (const W of [390, 360].filter(w => PT.includes(w))) { const m = await abrir(b, W, 800); await m.ev(SEED); const larg = async n => { const r = await m.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); t(`${W}px ${n}: nada sai da tela`, r[0] <= r[1], r); if (W === 390) await shot(m, 'cel-' + n) };
    await larg('dia'); await m.click('[data-kv=mes]'); await larg('mes'); await m.click('[data-kday="2027-01-07"] button'); t(`${W}px tocar no dia mostra a lista dele`, await m.locator('.klmd .klit').count() === 3, await m.innerText('.klmd')); await m.click('[data-kv=lista]'); await larg('lista'); await m.click('[data-kv=tarefas]'); await larg('tarefas');
    await m.fill('#klNt', 'Ligar para o contador'); await m.press('#klNt', 'Enter'); t(`${W}px nova tarefa`, await m.locator('.kltf:has-text("Ligar para o contador")').count() === 1); await m.click('.klfab'); await m.click('[data-kfc=via]'); await larg('viagem');
    const fo = await m.evaluate(() => { const f = document.querySelector('.klfb'); return [f.scrollWidth, f.clientWidth] }); t(`${W}px formulário cabe`, fo[0] <= fo[1], fo); t(`${W}px sem erro`, !m.errs.length, m.errs) }
  console.log(R.filter(Boolean).length + ' de ' + R.length + ' passaram.'); await b.close(); process.exit(R.every(Boolean) ? 0 : 1)
})();
