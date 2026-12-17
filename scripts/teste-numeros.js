/* Teste dos números do estoque (17/12, relatório Alô Chefia, Etapa 1).
   Como rodar: na pasta do projeto, `python3 -m http.server 8079` e, em outro terminal, `node scripts/teste-numeros.js`.
   Monta um restaurante de teste no protótipo (não toca no banco) e confere as contas com os casos do relatório. */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html';
const CNPJ = '59139633000128';
const D = (s, h = 12, m = 0) => new Date(`${s}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`).getTime();
const iso = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  const erros = [];
  p.on('pageerror', e => erros.push(e.message));
  // expõe o escopo do script principal só neste teste (o arquivo publicado não muda)
  await p.route(/index\.html/, async r => { const res = await r.fetch(); let t = await res.text(); t = t.replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: t }); });
  await p.goto(URL);
  await p.waitForFunction(() => window.__ev);
  const k1 = D('2026-12-09', 12, 54), zr = D('2026-12-12', 0, 58), k2 = D('2026-12-13', 23, 24);
  const hoje = new Date(); hoje.setHours(12, 0, 0, 0);
  const corpo = ({ CNPJ, k1, zr, k2, hoje }) => {
    const out = {};
    const diaAtras = n => { const d = new Date(hoje - n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    const it = [
      { id: 'h', n: 'Carne hambúrguer 140 g', cat: 'Estoque frio', u: 'pacote', q: 0, pr: 4.62, pm: 4.62, min: 1000 },
      { id: 'b', n: 'Batata surecrisp', cat: 'Estoque frio', u: 'pacote', q: 0, pr: 48.6, pm: 48.6, min: 25, uc: 'caixa', cf: 5 },
      { id: 'a', n: 'Alface americana', cat: 'Hortifruti', u: 'un', q: 0, pr: 3.03, pm: 3.03, min: 3 },
      { id: 'x', n: 'Absorvente', cat: 'Consumo interno', u: 'pacote', q: 37, pr: 13.99, pm: 13.99, min: 1 },
    ];
    const mov = [
      { id: 'h', t: 'cnt', q: 252, de: 0, esp: 0, p: 4.62, at: k1 }, { id: 'b', t: 'cnt', q: 8, de: 0, esp: 0, p: 48.6, at: k1 }, { id: 'a', t: 'cnt', q: 6, de: 0, esp: 0, p: 3.03, at: k1 },
      { id: 'h', t: 'zr', q: 0, de: 252, at: zr }, { id: 'b', t: 'zr', q: 0, de: 8, at: zr }, { id: 'a', t: 'zr', q: 0, de: 6, at: zr },
    ];
    const E = { it, mov, cont: [{ at: k1, g: 'inv', n: 3, v: +(252 * 4.62 + 8 * 48.6 + 6 * 3.03 + 37 * 13.99).toFixed(2), dv: 0 }], grp: [], cats: ['Estoque frio', 'Hortifruti', 'Consumo interno'], v2: 1, v3: 1, tb: k1 - 864e5, pmap: { 'batata porcao': 'i:b' }, inv: { fr: 'sem', dia: 0, hr: '15:00', since: Date.now() } };
    const s = { est: E, meta: 30, pratos: [{ n: 'Original e fritas', p: 38, ing: [] }, { n: 'Reino e fritas', p: 42, ing: [] }], eco: [
      { t: 'ficha', pn: 'Original e fritas', ing: 'Alface americana', de: '8 un', para: '0,1 un', d: 60.3244, at: Date.now() - 864e5 },
      { t: 'ficha', pn: 'Reino e fritas', ing: 'Bacon fatiado 1kg', de: '15 g', para: '12 g', d: 0.2331, at: Date.now() - 864e5 }],
      crec: [{ f: 'Praso', dias: [2, 5], ent: 3, its: [{ id: 'b', q: 1 }], on: 1 }], compras: [], dias: [] };
    for (let i = 9; i >= 0; i--) s.dias.push(diaAtras(i));
    localStorage.setItem('c79-' + CNPJ, JSON.stringify(s));
    const c = CLIENTES.find(x => x.cnpj === CNPJ); c._s = null; c._sys = null;
    // vendas: batata vendida como "Batata porção" (1 pacote cada, só para o teste), 2,84 por dia nos últimos 28 dias
    c.vp = []; for (let i = 1; i <= 28; i++) c.vp.push({ dia: diaAtras(i), n: 'Batata porção', q: 2.84, v: 100 });
    c.vr = { D: {} }; for (const d of ['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13']) c.vr.D[d] = 43013 / 5;
    user = { c }; const ES = estS(c);
    // 1.2: contagem de 13/12 depois do zerar
    const r2 = esCntApply(c, ES, { h: 1208, b: 0, a: 3, x: 37 }, 'inv', { at: k2, quem: 'Davi' });
    out.dv13 = +r2.dv.toFixed(2);
    // 1.1: CMV entre as duas contagens, sem compras
    const IC = iniCmv(c); out.cmv = { falta: IC.falta, p: IC.p, sub: (IC.sub || []).map(r => r.x.n) };
    // 1.3: batata contada 0 em 13/12, entrou 40 depois, vendeu 17,76 desde então
    const bx = ES.it.find(x => x.id === 'b'); bx.q = 40; ES.mov.push({ id: 'b', t: 'in', q: 40, p: 48.6, at: k2 + 2 * 864e5 });
    c.vp = c.vp.filter(r => r.dia <= '2026-12-13'); ['2026-12-14', '2026-12-15', '2026-12-16'].forEach((d, i) => c.vp.push({ dia: d, n: 'Batata porção', q: [4, 9.76, 4][i], v: 100 }));
    c._sys = null; eSysAll(c, ES);
    out.batata = { q: +eQs(bx).toFixed(2), v: +eV(bx).toFixed(2), st: eSt(bx), need: eNeed(bx) };
    // 1.4: economia
    const EM = ecoMes(c, iso(new Date()).slice(0, 7)); out.eco = { rev: EM.rv.map(x => x.tx), tot: EM.tot };
    // 1.6: mínimo sugerido pela compra recorrente (ter e sex, 3 dias de prazo)
    c.vp = []; for (let i = 1; i <= 28; i++) c.vp.push({ dia: diaAtras(i), n: 'Batata porção', q: 2.84, v: 100 }); c._sys = null;
    const g = eSug(c, ES, bx); out.sug = g && { dia: +g.dia.toFixed(2), cob: g.cob, mn: g.mn };
    // 1.7: curva ABC pelo consumo das vendas (batata vende, absorvente é consumo interno)
    eAbc(ES, true); out.abc = { b: ES.abc.b, batata: ABCM.b, absorvente: ABCM.x };
    // 1.8: teórico na mesma base do real (faturamento × parte coberta pelas fichas)
    for (const d of ['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13']) c.vp.push({ dia: d, n: 'Combo sem ficha', q: 1, v: 500 / 0.36 / 5 - 100 });
    c._sys = null; st(c).cmvP = { t: 'datas', o: 0, de: '2026-12-09', ate: '2026-12-13' }; estCmvV(c, ES);
    out.teo = (document.querySelector('#esB .estr') || {}).textContent || '';
    // contagem antiga gravada com esperado 0 depois de um zerar: o histórico refaz a diferença
    const ka = k2 + 3 * 864e5, kb = k2 + 4 * 864e5;
    ES.mov.push({ id: 'a', t: 'zr', q: 0, de: 10, at: ka }, { id: 'a', t: 'cnt', q: 9, de: 0, esp: 0, p: 3.03, at: kb });
    out.dvAntiga = +eCntDv(ES, { at: kb, dv: 27.27 }).toFixed(2);
    // 8 de 7
    const N = nivel(c); out.nivel = (N.R.find(r => r[0] === 'Entrar no portal') || [])[1];
    return out;
  };
  const R = await p.evaluate(([src, a]) => window.__ev('(' + src + ')(' + JSON.stringify(a) + ')'), [corpo.toString(), { CNPJ, k1, zr, k2, hoje: hoje.getTime() }]).catch(e => ({ erro: e.message }));
  console.log(JSON.stringify(R, null, 1));
  const ok = [], falhou = [];
  const t = (nome, cond) => (cond ? ok : falhou).push(nome);
  if (R.erro) falhou.push('erro: ' + R.erro); else {
    t('1.1 sem compras entre as contagens: não mostra CMV e avisa "Faltam entradas"', R.cmv.falta === 'ent' && R.cmv.p == null);
    t('1.1 lista o hambúrguer que subiu sem compra', R.cmv.sub.includes('Carne hambúrguer 140 g'));
    t('1.2 diferença depois do Zerar compara com o saldo de antes (≈ R$ 4.407,63, não o estoque todo)', Math.abs(R.dv13 - 4407.63) < 0.05);
    t('1.3 batata vale o saldo do sistema (22,24 pacotes = R$ 1.080,86, não R$ 1.944)', R.batata.q === 22.24 && Math.abs(R.batata.v - 1080.86) < 0.01);
    t('1.3 situação e "Preciso comprar" pelo saldo do sistema', R.batata.st === 'low' && Math.abs(R.batata.need - 2.76) < 0.001);
    t('1.4 alface 8 un → 0,1 un vai para revisão e fica fora do total', R.eco.rev.length === 1 && R.eco.tot === 0);
    t('1.6 mínimo = 2,84/dia × (3,5 + 3 dias) + 20%, arredondado na caixa de 5 = 25', R.sug && R.sug.mn === 25 && R.sug.cob === 6.5);
    t('1.7 curva pelo consumo: batata A, absorvente (consumo interno) C', R.abc.b === 'cons' && R.abc.batata === 'A' && R.abc.absorvente === 'C');
    t('1.8 teórico divide por faturamento × cobertura (R$ 690,12 ÷ 36% de R$ 43.013 = 4,5%)', /4,5%/.test(R.teo) && /36,0%/.test(R.teo));
    t('1.2 histórico: contagem antiga com esperado 0 depois do Zerar refaz a diferença (9 − 10 = −R$ 3,03)', R.dvAntiga === -3.03);
    t('"8 de 7": 10 dias seguidos contam 7 de 7', R.nivel === '7 de 7 dias na última semana');
  }
  if (erros.length) falhou.push('erros na página: ' + erros.join(' | '));
  ok.forEach(n => console.log('OK   ' + n)); falhou.forEach(n => console.log('FALHOU ' + n));
  process.exitCode = falhou.length ? 1 : 0;
  await b.close();
})();
