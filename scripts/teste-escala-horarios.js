/* Horários na escala (02/01/2027): chegada, intervalo, volta e saída por turno, por pessoa e por dia.
   Como rodar: `python3 -m http.server 8079` na pasta do projeto e `node scripts/teste-escala-horarios.js`. Prints: SHOTS=/pasta */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html', SHOTS = process.env.SHOTS || '';
const R = [], ok = (c, m, x) => { R.push(!!c); console.log((c ? 'OK    ' : 'FALHA ') + m + (c || x === undefined ? '' : ' → ' + JSON.stringify(x))); }, esp = t => new Promise(r => setTimeout(r, t));
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: SHOTS ? 2 : 1, timezoneId: 'America/Fortaleza', locale: 'pt-BR' });
  await ctx.route(/wa\.me|supabase\.co|googleapis/, r => r.abort());
  await ctx.route(/index\.html/, async r => { const res = await r.fetch(); let t = await res.text(); t = t.replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: t }); });
  const p = await ctx.newPage(), erros = []; p.on('pageerror', e => erros.push(e.message));
  const ev = s => p.evaluate(s => window.__ev(s), s);
  const click = async s => { await p.evaluate(s => { const e = document.querySelector(s); if (!e) throw new Error('não achei ' + s); e.click() }, s); await esp(300) };
  const horas = async L => { for (let i = 0; i < 4; i++) await p.fill(`.hrd [data-hri="${i}"]`, L[i]); };
  const salva = () => click('.hrd [type=submit]'), larg = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const shot = async (n, s) => { if (!SHOTS) return; await esp(1800); await p.evaluate(s => { [...document.querySelectorAll('button')].filter(b => /^Agora não$/.test(b.textContent.trim()) && b.offsetParent).forEach(b => b.click()); if (s) document.querySelector(s).scrollIntoView({ block: 'start' }); scrollBy(0, -90) }, s); await esp(700); await p.screenshot({ path: `${SHOTS}/${n}.png` }) };
  const W = () => ev(`psWeek()`), eh = async () => ev(`JSON.parse(JSON.stringify(diaS(user.c).eh[psWeek()]||{}))`);
  await p.goto(URL + '#entrar'); await p.waitForFunction(() => window.__ev);
  await p.fill('#cnpj', '59139633000128'); await p.fill('#senha', 'Ademar'); await p.click('#fLogin button[type=submit]'); await esp(1000);
  await ev(`(()=>{const c=user.c,s=st(c);delete s.pes;pesS(c).mig=1;gS(c).eq=[{id:'a',n:'Davi Souza',f:'Chapeiro',tn:'N'},{id:'b',n:'Ana Lima',f:'Atendente',tn:'N'},{id:'c',n:'João Alves',f:'Cozinheiro',tn:'M'},{id:'d',n:'Rita Melo',f:'Serviços gerais',rg:'1236'}];diaS(c).esc={};diaS(c).eh={};psV='escala';location.hash='pessoas';route()})()`); await esp(600);
  ok(await ev(`pesS(user.c).modo`) === '52' && /12x36/.test(await p.textContent('.psmod')), '1. 5x2 é o padrão e a 12x36 continua lá');
  ok(await p.evaluate(() => [...document.querySelectorAll('.hrl[data-hrt]')].map(x => x.dataset.hrt).join()) === 'M,N,12', '2. pede só os turnos que a equipe usa');
  await click('[data-psgen]');
  await click('[data-hrt="N"]'); await horas(['16:00', '', '', '']); await salva(); ok(/chegada e a saída/.test(await p.textContent('#hrE')), '3. sem saída, não salva');
  await horas(['16:00', '01:00', '02:00', '00:20']); await salva(); ok(/entre a chegada e a saída/.test(await p.textContent('#hrE')), '4. intervalo fora do turno, não salva');
  await horas(['16:00', '19:00', '20:00', '00:20']); ok(/7h20 de trabalho e 1h de intervalo/.test(await p.textContent('#hrS')), '5. soma as horas, mesmo passando da meia-noite', await p.textContent('#hrS')); ok(await larg(), '6. janela cabe no celular'); await shot('1-horario-do-turno-celular'); await salva();
  await click('[data-hrt="M"]'); await horas(['08:00', '12:00', '13:00', '17:00']); await salva(); await click('[data-hrt="12"]'); await horas(['10:00', '15:00', '16:00', '22:00']); await salva();
  let h = await eh(); ok(h.a.N.join() === '16:00,19:00,20:00,00:20' && h.c.M[0] === '08:00' && h.d.D[3] === '22:00', '7. a semana inteira recebe o horário', h);
  const dia = await ev(`(diaS(user.c).esc[psWeek()].a).findIndex(v=>v==='N')`); await click(`[data-hrd="${dia}"]`);
  ok(/Chegada\s*16:00/.test(await p.textContent('[data-pst="a"]')) && /Volta\s*20:00/.test(await p.textContent('[data-pst="a"]')), '8. por dia, no celular, mostra os quatro horários'); ok(await larg(), '9. nada sai da tela'); await shot('2-por-dia-celular', '.hrds');
  await click('[data-pst="a"]'); await shot('3-dia-da-pessoa-celular'); await horas(['17:00', '19:00', '20:00', '00:20']); await salva(); h = await eh(); ok(h.a.x[dia].h[0] === '17:00' && h.a.N[0] === '16:00', '10. mudar só um dia', h.a);
  await click('[data-pst="b"]'); await click('.hrd [data-hrk="N"]'); await horas(['18:00', '', '', '23:00']); await click('.hrd [value=todos]'); await salva(); h = await eh(); ok(h.b.N[0] === '18:00' && !h.b.x && h.a.N[0] === '16:00' && await ev(`gS(user.c).eq[1].hr.N[3]`) === '23:00', '11. mudar todos os dias de uma pessoa', h.b);
  await click('[data-hrt="N"]'); await horas(['15:00', '19:00', '20:00', '23:00']); await salva(); h = await eh(); ok(h.a.N[0] === '15:00' && h.a.x[dia].h[0] === '17:00' && h.b.N[0] === '18:00', '12. mudar o turno respeita quem tem horário próprio', h);
  await ev(`(()=>{const D=diaS(user.c),d=fromIso(psWeek());d.setDate(d.getDate()-7);const k=iso(d);D.esc[k]={a:['N','F','N','N','N','N','F']};D.eh[k]={a:{N:['14:00','18:00','19:00','22:00']}};psWk=-1;pessoas()})()`); await click('[data-hrt="N"]'); await horas(['16:00', '19:00', '20:00', '23:20']); await salva(); h = await eh(); ok(h.a.N[0] === '14:00', '13. semana que já passou não muda', h);
  await ev(`psWk=1;pessoas()`); await click('[data-pscp]'); h = await eh(); ok(h.a.N[0] === '16:00' && h.a.x[dia].h[0] === '17:00' && h.b.N[0] === '18:00', '14. copiar a semana leva os horários', h);
  await click('[data-pst="a"]'); await click('.hrd [data-hrk="F"]'); ok(await p.evaluate(() => document.querySelector('#hrB').hidden && getComputedStyle(document.querySelector('#hrB')).display === 'none'), '15. folga não pede horário'); await salva(); h = await eh(); ok(!h.a.x && await ev(`diaS(user.c).esc[psWeek()].a[${dia}]`) === 'F', '16. vira folga');
  const urls = await p.evaluate(() => { const L = []; window.open = u => { L.push(decodeURIComponent(u)) }; document.querySelector('[data-pswa]').click(); return L }); ok(/\*Davi Souza\*\n[^\n]*chegada 16:00, intervalo 19:00, volta 20:00, saída 23:20/.test(urls[0]) && /folga/.test(urls[0]) && /por favor/i.test(urls[0]), '17. WhatsApp leva os horários', urls[0]);
  await ev(`window.__sf='';(()=>{const o=URL.createObjectURL;URL.createObjectURL=b=>{b.text().then(t=>window.__sf=t);return o.call(URL,b)}})()`); await click('[data-psexp]'); ok(/Noite 16:00 às 23:20 \(intervalo 19:00 às 20:00\)/.test(await p.evaluate(() => window.__sf)), '18. exportar leva os horários');
  await ev(`psWk=0;pessoas()`); await ev(`gS(user.c).eq[0].hr={N:['10:00','','','23:00']};hrSyncAll(user.c);pessoas()`); let av = await p.textContent('.psal'); ok(/Davi passa de 44 horas/.test(av) && /Davi trabalha mais de 6 horas/.test(av) && !/Rita/.test(av), '19. avisa 44 horas e intervalo curto', av);
  await ev(`delete gS(user.c).eq[0].hr;hrSyncAll(user.c);save(user.c);pessoas()`);
  const antes = JSON.stringify(await eh()); await click('[data-psgen]'); await p.evaluate(() => document.querySelector('.undot button').click()); await esp(300); ok(JSON.stringify(await eh()) === antes, '20. Desfazer do montar de novo volta os horários');
  await p.setViewportSize({ width: 1280, height: 850 }); await click('[data-hrvw="sem"]'); ok(/às/.test(await p.textContent('.ddes [data-pst="a"] small')) && /na semana/.test(await p.textContent('.ddes')) && await larg(), '21. computador: semana inteira com horários e total'); await shot('4-semana-computador', '[data-pswk]');
  await shot('5-horario-dos-turnos-computador', '.hrp');
  // link da equipe
  await ev(`(async()=>{const c=user.c,s=st(c),cn=ptCn(c);s.pon={on:true,tok:'abcdefabcdef',h:await sha256h('abcdefabcdef')};gS(c).eq[0].ph=await sha256h(cn+':a:1234');save(c);const r=await ptApi({l:cn+'-abcdefabcdef',id:'a',pin:'1234',op:'ver'});window.__r=r;ptL=cn+'-abcdefabcdef';ptI={nome:c.nome,eq:[{id:'a',n:'Davi'}]};ptS={id:'a',pin:'1234',d:r};const v=document.createElement('div');v.id='ptV';v.className='fornV giV';document.body.appendChild(v);document.body.classList.add('fvon');ptRender()})()`); await esp(600); await p.setViewportSize({ width: 390, height: 844 });
  ok(/chegada 16:00/.test(await p.textContent('.ptesc')) && await larg(), '22. a pessoa vê os horários dela no link do ponto'); await shot('6-link-da-equipe-celular', '.ptesc');
  await ev(`ptClose();psV='ponto';pessoas()`); ok(true, '23. aba Ponto abre'); 
  ok(!erros.length, '24. nenhum erro ' + erros.join(' | '));
  await b.close(); console.log(`${R.filter(Boolean).length} de ${R.length} passaram.`); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
