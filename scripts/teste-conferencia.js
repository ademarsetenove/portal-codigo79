/* Teste da conferência de 17/12 à noite (13 pontos do Ademar), com os números que ele citou.
   Como rodar: na pasta do projeto, `python3 -m http.server 8079` e, em outro terminal, `node scripts/teste-conferencia.js`.
   Monta um restaurante de teste no protótipo (não toca no banco), abre Início, Fichas, Estoque, Faturamento e DRE e confere as contas. */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html';

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1300, height: 900 } });
  const erros = [];
  p.on('pageerror', e => erros.push(e.message));
  // expõe o escopo do script principal só neste teste (o arquivo publicado não muda)
  await p.route(/index\.html/, async r => { const res = await r.fetch(); let t = await res.text(); t = t.replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: t }); });
  await p.goto(URL);
  await p.waitForFunction(() => window.__ev);
  const corpo = () => {
    const out = {}, CN = '59139633000128', DAY = 864e5;
    const T = new Date(); T.setHours(12, 0, 0, 0);
    const Y = T.getFullYear(), M = T.getMonth(), dN = T.getDate();
    const isoL = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const key = isoL(T).slice(0, 7);
    const txt = sel => ((document.querySelector(sel) || {}).innerText || '').replace(/\s+/g, ' ');
    const at13 = new Date(Y, M, 13, 23, 24).getTime(), at09 = new Date(Y, M, 9, 12, 54).getTime();
    // ---------- estado do restaurante de teste ----------
    const it = [
      { id: 'h', n: 'Carne hambúrguer', cat: 'Estoque frio', u: 'kg', q: 1000, pr: 40.739, pm: 40.739, min: 100, f: 'Praso' },
      { id: 'pm', n: 'Papel manteiga [pacote com 50 und]', cat: 'Descartáveis', u: 'pacote', q: 8, pr: 17.5, pm: null, min: 20, ideal: 3000, uc: 'un', cf: 1, fu: 50, uf: 'un', f: 'Gráfica' },
      { id: 'pa', n: 'Pão brioche', cat: 'Estoque frio', u: 'pacote', q: 0, pr: 0, pm: 0, min: 0, f: 'Padaria' },
      { id: 'b1', n: 'Batata', cat: 'Estoque frio', u: 'pacote', q: 0, pr: 0.0001, pm: 0, min: 0 },
    ];
    // estoque total: 1000 × 40,739 + 8 × 17,5 = R$ 40.879
    const now = Date.now();
    const mov = [{ id: 'h', t: 'out', q: 225.83, at: now - 3 * DAY }, { id: 'pm', t: 'out', q: 4, at: now - 3 * DAY }];
    const cont = [{ at: at09, g: 'inv', n: 2, v: 30000 }, { at: at13, g: 'inv', n: 2, v: 28848.25 }];
    mov.push({ id: 'h', t: 'in', q: 300, p: 40.739, at: at13 + 2 * DAY });
    const E = { it, mov, cont, grp: [{ id: 'g1', n: 'Câmara fria', fr: 'dia', hr: '00:01', it: ['h'], resp: 'Bruno' }], cats: [], v2: 1, v3: 1, tb: at09 - DAY, inv: { fr: 'sem', dia: new Date().getDay(), hr: '15:00', last: Date.now() - 3600e3, since: 1 } };
    const s = {
      est: E, meta: 36, metaC: { p: { salao: 30, delivery: 35, mkt: 40 } }, metaL: { p: 30 }, com: 18, cmvEI: { [key]: { c: String(at13), v: '' } },
      pratos: [{ n: 'X-Burger', p: 30, ing: [['Carne hambúrguer', 'kg', 0.15, 40.739]] }, { n: 'Produto sem ficha', p: 25, ing: [['', 'kg', 0, 0]] }],
      combos: [{ n: 'Combo sem custo', p: 50, it: [] }],
      tax: { imp: 9.2, maq: 0, ok: 1, cart: { cred: 4, deb: 1.5, pix: 0, vr: 4, on: 4 }, ifd: { pl: 'entrega', com: 23, pg: 3.2, cup: 0, mg: 25, mens: 150, mb: 0, P: {} } },
      cwP: [{ id: 'w1', loja: 'p', nome: 'Sete Nove', ativo: true, ok: true }, { id: 'w2', loja: 'lsmash', nome: 'Smash', ativo: true, ok: true }, { id: 'w3', loja: 'lrua', nome: 'Burger de rua', ativo: true, ok: true }],
      cot: [{ id: 'q1', at: now - 2 * DAY, it: [{ k: 'e:h', n: 'Carne', ref: 42 }], ped: { a: { f: 'Praso', at: now - DAY, L: [{ k: 'e:h', p: 40, q: 10 }] } } }],
      compras: [], contas: [], dias: [], tasks: [], chat: [], esI: '', esF: '',
    };
    localStorage.setItem('c79-' + CN, JSON.stringify(s));
    const c = CLIENTES.find(x => x.cnpj === CN); c._s = null; c._sys = null;
    const S = st(c);
    // equipe do RH: salário que, com 30% de encargos, dá R$ 25.875 por mês
    const G = gS(c); G.eq = [{ id: 'e1', n: 'Davi', f: 'Estoque', sal: 19903.846153846 }]; G.av = {};
    const P = pesS(c); P.enc = 30;
    // financeiro: motoboys em "Entregas terceirizadas", um custo fixo e um variável
    const F = fzS(c); if (!F.cats.some(x => x.n === 'Entregas terceirizadas')) F.cats.push({ n: 'Entregas terceirizadas', g: 'Taxas de venda', t: 'v' });
    F.gas.push({ id: 'm1', d: `${key}-${String(Math.min(dN, 17)).padStart(2, '0')}`, v: 12564.76, cat: 'Entregas terceirizadas', desc: 'Motoboys Hashtag', ok: true, pg: true, at: now });
    F.gas.push({ id: 'a1', d: `${key}-05`, v: 5000, cat: 'Aluguel', ok: true, pg: true, at: now });
    F.gas.push({ id: 't1', d: `${key}-05`, v: 2000, cat: 'Tráfego pago', ok: true, pg: true, at: now });
    // ---------- vendas: R$ 182.931 sem cupom, R$ 32.514 de cupom do iFood, 4.171 pedidos ----------
    const R = [], dias = []; for (let d = 1; d < dN; d++) { const w = new Date(Y, M, d).getDay(); if (w !== 1) dias.push(d) }
    const NP = 4171, TOT = 182931, CI = 32514; let sT = 0, sC = 0, nI = 0;
    for (let i = 0; i < NP; i++) { const d = dias[i % dias.length], cn = i % 3 === 0 ? 'ifood' : i % 3 === 1 ? 'catalog' : 'portal'; if (cn === 'ifood') nI++;
      R.push({ criado_em: new Date(Y, M, d, 19, i % 60).toISOString(), status: 'concluded', tipo: cn === 'portal' ? 'onsite' : 'delivery', canal: cn, total: 0, desc_ifood: 0, desc_loja: 0, loja: i % 2 ? 'p' : 'lsmash', pagamentos: null, origem: i % 50 === 0 ? 'mnb_09af1fb61e' : null }) }
    const tk = +(TOT / NP).toFixed(2), ci1 = +(CI / nI).toFixed(2);
    R.forEach((r, i) => { r.total = tk; sT += tk; if (r.canal === 'ifood') { r.desc_ifood = ci1; sC += ci1 } });
    R[R.length - 1].total = +(R[R.length - 1].total + TOT - sT).toFixed(2);
    const li = R.map(r => r.canal).lastIndexOf('ifood'); R[li].desc_ifood = +(R[li].desc_ifood + CI - sC).toFixed(2);
    // mês passado, para a previsão por dia da semana (terça forte, segunda fechada)
    for (let k = 1; k <= 35; k++) { const d = new Date(Y, M, 1 - k, 19); const w = d.getDay(); if (w === 1) continue; R.unshift({ criado_em: d.toISOString(), status: 'concluded', tipo: 'delivery', canal: 'catalog', total: w === 2 ? 25000 : 8000, desc_ifood: 0, desc_loja: 0, loja: 'p', pagamentos: null }) }
    c.vrows = R; vendasApply(c, R); c.real = true; c.novo = false;
    user = { c }; document.getElementById('app') && document.getElementById('app').classList.remove('out');
    const go = h => { location.hash = h; route(); };
    // ---------- 1. meta de CMV: a geral e as próprias ----------
    out.meta = { fichas: metaOf(c, { cn: 'salao' }), loja: metaOf(c, { lj: ['p'] }), dre: fzDre(c, key).mC, cur: metaCur(c) };
    fTab = 'pratos'; fFil = 'todos'; go('fichas');
    out.fichasTxt = txt('#v-fichas');
    out.semFichaNaMeta = fNaMeta(c, S.pratos[1]);
    fTab = 'combos'; fichas(); out.comboTxt = txt('#fichas');
    // ---------- 2. Preciso comprar ----------
    const tot = eStTot(S.est), pm = S.est.it.find(x => x.id === 'pm');
    out.buy = { estoque: +tot.toFixed(2), papel: +eBv(pm).toFixed(2), chk: eBuyChk(pm, tot), lista: eBuy(S.est.it).map(x => x.id) };
    go('estoque'); esV = ''; estoque(); out.estTxt = txt('#esB');
    esV = 'comprar'; pvTab = 'precisa'; estoque(); out.buyTxt = txt('#esB');
    // ---------- 3 e 4. DRE ----------
    const D = fzDre(c, key);
    out.dre = { fat: +D.fat.toFixed(2), rh: (D.FL.find(l => l.id === 'f:rh') || {}).v, falta: D.falta, sobra: +D.sobra.toFixed(2), somaCanais: +D.chM.reduce((t, x) => t + x.sb, 0).toFixed(2), ou: D.chM.map(x => [x.k, +(x.ou || 0).toFixed(2)]), taxOutras: D.G.tax.reduce((t, x) => t + x.v, 0) };
    fzV = 'dre'; go('financeiro'); out.dreTxt = txt('#v-financeiro');
    // ---------- 5, 6, 9. faturamento, ticket, comissão, previsão ----------
    const FM = fatMes(c), PV = prevMes(c);
    out.fat = { s: +FM.s.toFixed(2), c: +FM.c.toFixed(2), ped: FM.ped, tk: +FM.tk.toFixed(2), prev: Math.round(PV.s), prevFin: Math.round(fzFat(c, key).pv), prevIni: Math.round(mtdData(c).cm) };
    go('inicio'); out.iniTxt = txt('#v-inicio'); out.comLiq = txt('#comLiq');
    go('faturamento'); out.ftTxt = txt('#v-faturamento');
    // previsão esperada: vendido até ontem + hoje + média do mesmo dia da semana nas 4 semanas anteriores
    { const D0 = c.vr.D; let v = c.vr.C.reduce((a, x) => a + x, 0); for (let d = dN; d <= new Date(Y, M + 1, 0).getDate(); d++) { let t = 0, n = 0; for (let w = 1; w <= 4; w++) { const z = new Date(Y, M, d - 7 * w, 12); t += D0[isoL(z)] || 0; n++ } v += t / n - (d === dN ? (c.vr.C[dN - 1] || 0) : 0) } out.prevEsperada = Math.round(v) }
    // ---------- 7. CMV igual em toda tela ----------
    const CM = cmvMes(c, key); out.cmv = { p: CM.p == null ? null : +CM.p.toFixed(1), base: CM.base, parc: CM.parc, aviso: CM.aviso, txt: CM.p == null ? '—' : pct(CM.p) };
    S.cmvP = { t: 'mes', o: 0 }; go('estoque'); esV = 'cmv'; estoque(); out.estCmvTxt = txt('#esB');
    // ---------- 8. sem número subindo ----------
    go('inicio'); { const e = document.querySelector('.ecoc [data-cup]'); out.ecoImediato = e ? e.textContent : null; }
    // ---------- 10 e 11. acessos ----------
    ACC[CN] = { code: null, senha: null, ger: [{ nome: 'Bruno', code: 'G79-AB12', senha: null, perms: [], n: 1, cg: 'gerente' }] };
    go('acessos'); out.accAntes = txt('#tGer'); document.querySelector('[data-gshow]').click(); out.accDepois = txt('#tGer');
    out.nivelInv = (nivel(c).R.find(r => r[0] === 'Inventário em dia') || [])[1];
    // ---------- 12. curva ABC e contadores ----------
    S.est.mov = [{ id: 'h', t: 'out', q: 9200 / 40.739, at: now - 2 * DAY }, { id: 'pm', t: 'out', q: 300 / 17.5, at: now - 2 * DAY }];
    S.est.it.find(x => x.id === 'pa').pr = 2; S.est.it.find(x => x.id === 'pa').pm = 2; S.est.mov.push({ id: 'pa', t: 'out', q: 100, at: now - 2 * DAY }, { id: 'b1', t: 'out', q: 3000000, at: now - 2 * DAY });
    c.vp = []; c._sys = null; eAbc(S.est, true); out.abc = Object.assign({}, ABCM);
    go('estoque'); esV = ''; estoque(); out.abcTxt = txt('.esabc');
    // ---------- 13. lojas, economia, origem ----------
    go('faturamento'); out.lojasTxt = txt('#v-faturamento');
    out.origem = orgNm(c, 'mnb_09af1fb61e');
    const EM = ecoMes(c, key); out.eco = { tot: +EM.tot.toFixed(2), cot: EM.L.filter(x => x.t === 'cot').reduce((a, x) => a + x.v, 0) };
    out.cotConf = (() => { const Q = cotS(c)[0]; return Object.values(Q.ped).reduce((a, pd) => a + ecoPed(Q, pd), 0) })();
    return out;
  };
  const R = await p.evaluate(src => window.__ev('(' + src + ')()'), corpo.toString()).catch(e => ({ erro: e.message }));
  if (process.env.SHOTS) { const dir = process.env.SHOTS; for (const [h, js] of [['inicio', "location.hash='inicio';route()"], ['dre', "fzV='dre';location.hash='financeiro';route()"], ['comprar', "location.hash='estoque';route();esV='comprar';pvTab='precisa';estoque()"], ['fichas', "fTab='pratos';location.hash='fichas';route()"], ['acessos', "location.hash='acessos';route()"]]) { await p.evaluate(s => window.__ev(s), js); await p.waitForTimeout(400); await p.screenshot({ path: `${dir}/${h}.png`, fullPage: true }) } }
  if (process.env.V) console.log(JSON.stringify(R, null, 1));
  const ok = [], falhou = [];
  const t = (nome, cond, info) => (cond ? ok : falhou).push(nome + (cond || info === undefined ? '' : ' → ' + JSON.stringify(info)));
  const has = (s, x) => String(s || '').includes(x);
  if (R.erro) falhou.push('erro: ' + R.erro); else {
    t('1. meta geral de 36% na DRE e na barra; sem multilojas ligado, a meta guardada por loja não vale', R.meta.fichas === 36 && R.meta.loja === 36 && R.meta.dre === 36 && R.meta.cur === 36, R.meta);
    t('1. produto sem ficha não aparece "na meta": aparece "Sem ficha, falta cadastrar"', R.semFichaNaMeta === false && has(R.fichasTxt, 'Sem ficha, falta cadastrar') && has(R.fichasTxt, 'Na meta1') && has(R.fichasTxt, 'Sem ficha1'), R.fichasTxt.slice(0, 600));
    t('1. combo sem custo não entra como "na meta"', has(R.comboTxt, 'sem custo') && !has(R.comboTxt, 'na meta'), R.comboTxt.slice(0, 300));
    t('2. papel manteiga pedindo 2.992 pacotes = R$ 52.360 com estoque de R$ 40.879 vira aviso e sai do total', R.buy.estoque === 40879 && R.buy.papel === 52360 && R.buy.chk.length >= 2, R.buy);
    t('2. tela "Preciso comprar" mostra "Confira o cadastro" e o total não tem os R$ 52.360', has(R.buyTxt, 'Confira o cadastro antes de comprar') && /PARA REPOR O QUE FALTA R\$ 0 /i.test(R.buyTxt) && has(R.buyTxt, 'Ficou fora do total (R$ 52.360)'), R.buyTxt.slice(0, 500));
    t('2. item acima do mínimo não entra na lista (carne 1.000 kg, mínimo 100)', !R.buy.lista.includes('h'), R.buy.lista);
    t('3. folha do RH (R$ 25.875) entra sozinha no custo fixo da DRE', Math.abs((R.dre.rh || 0) - 25875) < 0.5, R.dre.rh);
    t('3. DRE incompleta mostra "Lucro provisório" e o que falta', has(R.dreTxt, 'Lucro provisório') && has(R.dreTxt, 'Provisório. Falta:') && R.dre.falta.length > 0, R.dre.falta);
    t('4. motoboys (R$ 12.564,76) em outras taxas vão para o delivery e a soma dos canais fecha com a Sobra da venda', Math.abs(R.dre.somaCanais - R.dre.sobra) < 0.02 && R.dre.ou.some(([k, v]) => k === 'del' && v >= 12564.76), R.dre);
    t('5. faturamento com o mesmo nome e valor: sem cupom R$ 182.931 e com cupom R$ 215.445', R.fat.s === 182931 && R.fat.c === 215445 && R.dre.fat === 215445 && has(R.iniTxt, 'Vendas sem cupom do iFood') && has(R.ftTxt, 'Vendas sem cupom do iFood R$ 182.931') && has(R.ftTxt, 'Vendas com cupom do iFood R$ 215.445') && has(R.dreTxt, 'Vendas com cupom do iFood'), R.fat);
    t('6. ticket médio = faturamento ÷ pedidos = R$ 43,86 no Início e no Faturamento', R.fat.tk === 43.86 && has(R.iniTxt, 'R$ 43,86') && has(R.ftTxt, 'R$ 43,86'), R.fat);
    t('6. comissão do iFood é um parâmetro só (23% + 3,2% = 26,2%, não 18%)', has(R.iniTxt, 'Taxa do iFood 26,2%') && !/iFood 18/.test(R.iniTxt), R.comLiq);
    t('7. CMV com a base escrita e aviso de que não é o mês inteiro (inventário de 13/12)', R.cmv.parc && /de 13\/12/.test(R.cmv.base) && has(R.cmv.aviso, 'Não é o mês inteiro'), R.cmv);
    t('7. o mesmo CMV no Início, no Estoque e na DRE', R.cmv.p != null && has(R.iniTxt, R.cmv.txt) && has(R.dreTxt, R.cmv.txt) && has(R.estCmvTxt, 'Não é o período inteiro'), [R.cmv.txt]);
    t('8. economia aparece já com o valor final (sem contar de 0 até o valor)', R.ecoImediato === 'R$ 20,00', R.ecoImediato);
    t('9. previsão do mês é uma só (Faturamento = Financeiro = Início) e usa o dia da semana', R.fat.prev === R.fat.prevFin && R.fat.prev === R.fat.prevIni && Math.abs(R.fat.prev - R.prevEsperada) <= 1, [R.fat, R.prevEsperada]);
    t('10. código da equipe escondido ao abrir a tela; aparece só depois de "Mostrar código"', !has(R.accAntes, 'G79-AB12') && has(R.accAntes, 'Mostrar código') && has(R.accDepois, 'G79-AB12'), [R.accAntes.slice(0, 200)]);
    t('11. quem tem acesso e não está na equipe: a tela avisa', has(R.accAntes, 'Bruno tem acesso, mas não está na lista da equipe'));
    t('11. contagem aberta não convive com "Em dia" no Início', R.nivelInv && R.nivelInv !== 'Em dia' && /contage(m|ns) aberta|^É hoje$|^Atrasado$/i.test(R.nivelInv) /* 20/12: no dia do inventário o Início diz "É hoje", que também não é "Em dia" */, R.nivelInv);
    t('12. curva ABC dentro das faixas: só a carne (92% do consumo) é A; o resto não passa para a A', R.abc.h === 'A' && ['pm', 'b1', 'pa'].every(k => R.abc[k] !== 'A'), R.abc);
    t('12. a tela da curva mostra a parte real de cada faixa', has(R.abcTxt, '92,0% do consumo'), R.abcTxt.slice(0, 300));
    t('13. as 3 lojas conectadas aparecem no faturamento por loja, mesmo a que não vendeu', has(R.lojasTxt, 'Burger de rua') && has(R.lojasTxt, 'conectada, sem venda no mês'), R.lojasTxt.slice(0, 200));
    t('13. origem com nome que o dono entende (não "mnb_09af1fb61e")', R.origem === 'Campanha do Mennu (09AF)' && !has(R.lojasTxt, 'mnb_09af'), R.origem);
    t('13. economia do Início fecha com a tela de cotação (R$ 20,00)', R.eco.cot === R.cotConf && R.eco.tot === 20, [R.eco, R.cotConf]);
  }
  if (erros.length) falhou.push('erros na página: ' + erros.join(' | '));
  ok.forEach(n => console.log('OK     ' + n)); falhou.forEach(n => console.log('FALHOU ' + n));
  process.exitCode = falhou.length ? 1 : 0;
  await b.close();
})();
