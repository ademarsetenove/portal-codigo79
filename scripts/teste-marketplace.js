/* Teste da taxa do marketplace digitável (pedido do Ademar, 18/12).
   Como rodar: na pasta do projeto, `python3 -m http.server 8079` e, em outro terminal, `node scripts/teste-marketplace.js`.
   Monta um restaurante de teste no protótipo (não toca no banco). Exemplo obrigatório: produto R$ 25, cupom da loja R$ 5,
   cliente pagou R$ 5, cupom do iFood R$ 15. Com taxa global de 15%: base R$ 20, taxa R$ 3,00, repasse R$ 17,00 em Fichas,
   Financeiro, DRE, Início e Configurações. Depois troca a taxa para 20% e confere que todas as telas mudaram juntas. */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html';

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  const erros = [];
  p.on('pageerror', e => erros.push(e.message));
  await p.route(/index\.html/, async r => { const res = await r.fetch(); let t = await res.text(); t = t.replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: t }); });
  await p.goto(URL);
  await p.waitForFunction(() => window.__ev);
  const corpo = () => {
    const out = {}, CN = '59139633000128', DAY = 864e5, T = new Date(); T.setHours(12, 0, 0, 0);
    const isoL = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const txt = el => ((typeof el === 'string' ? document.querySelector(el) : el) || {}).innerText?.replace(/\s+/g, ' ') || '';
    const s = {
      meta: 35, pratos: [{ n: 'Burger do exemplo', p: 25, cn: 'mkt', ing: [['Carne', 'kg', 0.1, 50]], cpOn: true, cpv: 5, civ: 15 }],
      tax: { imp: 6, maq: 3.5, ok: 1, ifd: { pl: 'entrega', com: 23, pg: 3.2, cup: 0, mg: 25, mens: 150, mb: 0, P: {} } },
      compras: [], contas: [], dias: [], tasks: [], chat: [], esI: '', esF: '', promos: [],
    };
    localStorage.setItem('c79-' + CN, JSON.stringify(s));
    const c = CLIENTES.find(x => x.cnpj === CN); c._s = null; c._sys = null; st(c);
    user = { c };
    // um pedido do iFood: produto R$ 25, cupom da loja R$ 5, cliente pagou R$ 5, cupom do iFood R$ 15
    const ontem = new Date(T.getTime() - DAY), dIso = isoL(ontem);
    c.vrows = [{ criado_em: new Date(ontem.getFullYear(), ontem.getMonth(), ontem.getDate(), 20).toISOString(), status: 'concluded', tipo: 'delivery', canal: 'ifood', total: 5, desc_ifood: 15, desc_loja: 5, loja: 'p', pagamentos: [] }];
    if (T.getDate() === 1) c.vrows[0].criado_em = new Date(T.getFullYear(), T.getMonth(), 1, 9).toISOString();
    c.vpc = [{ dia: dIso, c: 'mkt', n: 'Burger do exemplo', q: 1, v: 25 }];
    c.vrc = [{ dia: dIso, c: 'mkt', ped: 1, total: 5, entrega: 0, desc_ifood: 15, desc_loja: 5 }];
    c.vr = null;
    const R = { a: ontem.getTime() - DAY, e: T.getTime() + DAY, dias: 7 };
    const br = v => v.toFixed(2).replace('.', ',');

    const medir = (rot) => {
      const o = {};
      // 1) Configurações › Marketplace (exemplo da tela)
      location.hash = 'config'; route(); o.cfg = txt('#cfgB');
      // 2) Fichas técnicas: a conta do produto no iFood
      const pr = st(c).pratos[0]; o.ficha = (() => { const d = document.createElement('div'); d.innerHTML = mcHTML(c, 25, 5, 'prod', 'mkt', pr); document.body.appendChild(d); const t = txt(d); d.remove(); return t })();
      // 3) Financeiro › iFood e apps (bolso)
      const O = bkCalc(c, R); o.fin = { base: O.mkt.base, com: O.mkt.com + O.mkt.pg, rep: O.mkt.rep };
      // 4) DRE: taxa do iFood estimada
      const D = fzDre(c, fzKey(0)), L = D.TL.find(x => (x.id || x.k || '').includes('ifd')) || D.TL[0]; o.dre = L ? +(L.v ?? L.val ?? 0) : null; o.dreTxt = JSON.stringify(L).slice(0, 400);
      // 5) Início: canal Marketplace
      const nv = c.novo; c.novo = false; c.vr = { ch: [{ n: 'Marketplace', v: 5, ci: 15, ped: 1, tk: 5 }], P: Array(31).fill(0), C: Array(31).fill(0), D: {} }; try { tickets(c) } catch (e) { o.tkErr = e.message }
      o.ini = txt('#iTix'); c.vr = null; c.novo = nv;
      // 6) Preço no iFood
      const M = ifdModel(c), C = ifdCalc(M); o.ifd = { com: M.T.com, pg: M.T.pg, sob: C.by['Burger do exemplo'] && C.by['Burger do exemplo'].sob };
      // conta única
      o.q = mktConta(mktCfg(c, null), { p: 25, cl: 5, ci: 15 });
      out[rot] = o; return o
    };
    // antes de configurar: aviso
    location.hash = 'config'; route(); out.avisoAntes = txt('#cfgB').includes('ainda não configurou');
    out.avisoFicha = (() => { const d = document.createElement('div'); d.innerHTML = mktAvH(c, null); return txt(d) })();
    // configurar: taxa global 15%, pagamento online 0, mensalidade 0
    mktSet(c, null, 'pre', 'global'); mktSet(c, null, 'pg', 0); mktSet(c, null, 'mens', 0); save(c);
    medir('t15');
    // trocar a taxa para 20%
    mktSet(c, null, 'com', 20); save(c);
    medir('t20');
    // planilha do iFood com outra taxa (12 de 80 = 15%) → aviso para conferir o contrato
    fzS(c).mkt = [{ id: 'mx', ini: dIso, fim: dIso, lj: 'p', R: { vendas: 100, cuploja: -20, comissao: -12, taxapag: 0 }, liq: 68 }];
    out.dif = (() => { const d = document.createElement('div'); d.innerHTML = mktAvH(c, null); return txt(d) })();
    out.br = { b20: br(20), t3: br(3), r17: br(17) };
    return out;
  };
  const o = await p.evaluate(s => __ev('(' + s + ')()'), corpo.toString());
  if (process.env.V) console.log(JSON.stringify(o, null, 1));
  if (process.env.SHOTS) {
    const d = process.env.SHOTS;
    await p.evaluate(() => __ev("location.hash='config';route()")); await p.waitForTimeout(400);
    await p.screenshot({ path: d + '/mk_config.png', fullPage: true });
    await p.evaluate(() => __ev("const d=document.createElement('div');d.id='shotMc';d.style.cssText='position:fixed;inset:0;overflow:auto;background:#fff;z-index:99999;padding:12px';d.innerHTML=mcHTML(user.c,25,5,'prod','mkt',st(user.c).pratos[0]);document.body.appendChild(d)")); await p.waitForTimeout(300);
    await p.locator('#shotMc .mcmk').screenshot({ path: d + '/mk_ficha.png' }).catch(e => console.log('ficha', e.message));
  }
  const ok = [], fail = [];
  const t = (nome, cond, det) => (cond ? ok : fail).push(nome + (cond ? '' : ' → ' + (det || '')));
  const has = (s, x) => String(s || '').includes(x);
  t('Sem configurar: tela avisa "configure a taxa do seu contrato"', o.avisoAntes && /Configure a taxa do seu contrato/.test(o.avisoFicha), o.avisoFicha);
  for (const [k, tx, rp, pc] of [['t15', 3, 17, '15%'], ['t20', 4, 16, '20%']]) {
    const x = o[k], q = x.q, tR = tx.toFixed(2).replace('.', ','), rR = rp.toFixed(2).replace('.', ',');
    t(`${pc}: conta única base 20, taxa ${tR}, repasse ${rR}`, Math.abs(q.base - 20) < 1e-9 && Math.abs(q.tx - tx) < 1e-9 && Math.abs(q.rep - rp) < 1e-9, JSON.stringify(q));
    t(`${pc}: Configurações mostra base 20,00, taxa ${tR} e repasse ${rR}`, has(x.cfg, 'R$ 20,00') && has(x.cfg, '− R$ ' + tR) && has(x.cfg, 'R$ ' + rR), x.cfg.slice(0, 600));
    t(`${pc}: Fichas mostra base 20,00 e taxa ${tR} (${pc})`, has(x.ficha, 'R$ 20,00') && has(x.ficha, '− R$ ' + tR) && has(x.ficha, pc.replace('%', '') + '%'), x.ficha.slice(0, 600));
    t(`${pc}: Financeiro (iFood e apps) base 20, taxa ${tR}, repasse ${rR}`, Math.abs(x.fin.base - 20) < 1e-9 && Math.abs(x.fin.com - tx) < 1e-9 && Math.abs(x.fin.rep - rp) < 1e-9, JSON.stringify(x.fin));
    t(`${pc}: DRE taxa do iFood ${tR}`, Math.abs(x.dre - tx) < 1e-6, x.dre + ' ' + x.dreTxt);
    t(`${pc}: Início mostra taxa ${pc}, base 20,00 e repasse ${rR}`, has(x.ini, pc.replace('.', ',')) && has(x.ini, 'base R$ 20,00') && has(x.ini, 'R$ ' + rR), (x.tkErr || '') + x.ini.slice(0, 500));
    t(`${pc}: Preço no iFood usa ${pc}`, Math.abs(x.ifd.com + x.ifd.pg - tx / 20 * 100) < 1e-9, JSON.stringify(x.ifd));
  }
  t('Planilha com 15% e configuração com 20%: aviso para conferir o contrato', /mostra outra taxa/.test(o.dif) && has(o.dif, '15%') && has(o.dif, '20%'), o.dif);
  t('Sem erro de JavaScript na página', !erros.length, erros.join(' | '));
  ok.forEach(x => console.log('OK   ' + x)); fail.forEach(x => console.log('FALHA ' + x));
  console.log(`\n${ok.length} de ${ok.length + fail.length} passaram.`);
  await b.close(); process.exit(fail.length ? 1 : 0);
})();
