/* Teste completo de 20/12 (pedido do Ademar: "muitos erros repetidos, a gente não passou o pente fino em tudo?").
   Como rodar: na pasta do projeto, `python3 -m http.server 8079` e, em outro terminal, `node scripts/teste-completo.js`.
   Usa o protótipo (dados só no navegador) no tamanho de celular e prova as correções achadas clicando em todas as telas. */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html';
const abrir = async (W = 390) => {
  const b = await chromium.launch(); const mob = W < 800;
  const ctx = await b.newContext({ viewport: { width: W, height: 844 }, isMobile: mob, hasTouch: mob });
  await ctx.route(/wa\.me|supabase|googleapis|instagram/, r => r.abort());
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push('JS: ' + e.message)); p.on('dialog', d => { errs.push('DIALOG: ' + d.message().slice(0, 100)); d.accept().catch(() => { }) });
  p.on('popup', pp => { errs.push('POPUP ' + pp.url().slice(0, 80)); pp.close().catch(() => { }) });
  await p.route(/index\.html/, async r => { const res = await r.fetch(); let t = await res.text(); t = t.replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: t }); });
  await p.goto(URL + '#entrar'); await p.waitForFunction(() => window.__ev);
  await p.fill('#cnpj', '59139633000128'); await p.fill('#senha', 'Ademar'); await p.click('#fLogin button[type=submit]'); await p.waitForTimeout(1200);
  const ev = s => p.evaluate(s => window.__ev(s), s);
  await ev(`(()=>{const c=user.c,E=estS(c);E.inv=E.inv||{};E.inv.since=Date.now();E.inv.last=Date.now();save(c);document.querySelectorAll('.dcpo').forEach(x=>x.remove())})()`);
  const T = async (sel = 'main') => (await p.evaluate(s => (document.querySelector(s) || document.body).innerText, sel));
  const clickTxt = async (re, scope = 'body') => { const r = await p.evaluate(([re, sc]) => { const R = new RegExp(re, 'i'); const e = [...document.querySelector(sc).querySelectorAll('button,a,[role=button],summary,label')].find(e => e.getBoundingClientRect().width && R.test(e.textContent.replace(/\s+/g, ' ').trim())); if (!e) return null; e.scrollIntoView({ block: 'center' }); e.click(); return e.textContent.trim().slice(0, 60) }, [re, scope]); await p.waitForTimeout(350); if (!r) throw new Error('sem botão ' + re); return r };
  const btns = async (sc = 'main') => p.evaluate(sc => [...document.querySelector(sc).querySelectorAll('button,a[href],select')].filter(e => e.getBoundingClientRect().width).map(e => (e.tagName === 'SELECT' ? 'SELECT:' + (e.getAttribute('aria-label') || e.id) : e.textContent.replace(/\s+/g, ' ').trim().slice(0, 50))), sc);
  return { b, p, ev, T, clickTxt, btns, errs };
};

(async()=>{const H=await abrir(390);const {p,ev,T,clickTxt}=H;const R=[];const t=(n,ok,d)=>{R.push(ok);console.log(ok?'OK    ':'FALHOU',n,ok?'':JSON.stringify(d).slice(0,300))};
const fill=async(s,v)=>{await p.evaluate(([s,v])=>{const i=document.querySelector(s);i.focus();i.value=v;i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}))},[s,v]);await p.waitForTimeout(200)};
const body=()=>p.evaluate(()=>document.body.innerText);
// 1 duplicado
await ev(`location.hash='estoque';route();esV='itens';estoque()`);await p.waitForTimeout(400);await clickTxt('^\\+ Cadastrar item');await fill('#esNn','bacon fatiado 1KG');await clickTxt('^Adicionar$');
let b=await body();t('1. item com nome repetido não é criado e abre o que já existe',(await ev(`estS(user.c).it.filter(x=>nrm(x.n)===nrm('Bacon fatiado 1kg')).length`))===1&&/Já existe o item Bacon fatiado 1kg/.test(b)&&(await ev('esOpen'))==='389898',b.slice(-200));
// 2 câmera
await ev(`location.hash='estoque';route();esV='itens';esOpen=null;estoque()`);await p.waitForTimeout(400);await clickTxt('Ler código de barras');await p.waitForTimeout(1500);b=await body();
t('2. sem câmera: aviso em vez de tela preta, sem erro solto',/Não consegui abrir a câmera/.test(b)&&!(await p.evaluate(()=>!!document.querySelector('.scano')))&&!H.errs.some(e=>/device/.test(e)),[H.errs,b.slice(-150)]);
// 3 plural zero
t('3. "0 pacotes" no plural',(await ev(`uP(0,'pacote')+'|'+uP(1,'pacote')+'|'+uP(0,'un')`))==='pacotes|pacote|UND');
// 4,5 financeiro
await ev(`location.hash='estoque';route()`);await ev(`(()=>{const c=user.c;const F=fzS(c);F.gas.push({id:'gx',d:iso(new Date()),v:900,cat:'Energia',desc:'Luz',pg:true,ok:true,o:'man'});save(c)})()`);
await ev(`location.hash='financeiro';route();fzV='res';financeiro()`);await p.waitForTimeout(500);b=await T('main');t('4. sem faturamento não diz "Prejuízo"',!/Prejuízo/.test(b)&&/Sobra até agora/.test(b),b.slice(0,600));
await ev(`fzV='dre';financeiro()`);await p.waitForTimeout(500);b=await T('main');t('5. DRE: "faltam N coisas" e ponto de equilíbrio sem faturamento',/faltam \d coisas/.test(b)&&/Aparece quando tiver o faturamento do mês/.test(b)&&!/cada venda perde dinheiro/.test(b),b.match(/Ponto de equilíbrio.{0,120}/s));
// 6 caixa
await ev(`location.hash='caixa';route()`);await p.waitForTimeout(400);await clickTxt('^\\+ Nova saída');b=await body();t('6. dono lança saída do caixa com "Salvar" (não "Enviar para o dono")',/\nSalvar\s*$/.test(b.trim().split('Gás').pop())||(await p.evaluate(()=>document.querySelector('[data-cxsv]').textContent))==='Salvar',await p.evaluate(()=>document.querySelector('[data-cxsv]')?.textContent));
// 7 export
await ev(`location.hash='fichas';route()`);await p.waitForTimeout(300);await p.evaluate(()=>[...document.querySelectorAll('[data-t="ifood"]')].find(x=>!x.closest('#nav,.navg')).click());await p.waitForTimeout(300);
await p.evaluate(()=>document.querySelector('#fExp').click());await p.waitForTimeout(500);b=await body();t('7. exportar no Preço do iFood não mostra "undefined"',!/undefined/.test(b)&&/Arquivo baixado/.test(b),b.slice(-120));
// 8,9 fichas
await p.evaluate(()=>[...document.querySelectorAll('[data-t="pratos"]')].find(x=>!x.closest('#nav,.navg')).click());await p.waitForTimeout(300);b=await T('main');t('8. lista vazia não diz "Nada encontrado com esse nome"',!/Nada encontrado com esse nome/.test(b),b.slice(0,300));
await clickTxt('^\\+ Cadastre o produto');await p.evaluate(()=>document.querySelector('#fDrw [data-close]').click());await p.waitForTimeout(400);t('9. abrir e fechar "+ Cadastre o produto" não deixa "Novo produto" sobrando',(await ev('st(user.c).pratos.length'))===0);
await clickTxt('^\\+ Cadastre o produto');await fill('#fN','X-Burger');await p.evaluate(()=>document.querySelector('#saveF').click());await p.waitForTimeout(400);t('10. nome "X-Burger" fica como foi digitado',(await ev('st(user.c).pratos.map(p=>p.n).join()'))==='X-Burger',await ev('st(user.c).pratos.map(p=>p.n).join()'));
await ev(`location.hash='desp';route()`);await p.waitForTimeout(400);b=await T('main');t('12. Desperdício sem nenhum lançamento não diz "a rotina está em dia"',!/A rotina está em dia/.test(b)&&/A rotina começa com o primeiro lançamento/.test(b),b.match(/Rotina da equipe.{0,200}/s));
// 13 pedido manual: o que não precisa comprar entra com 0 (decisão de 20/12)
{const r=await ev(`(()=>{const c=user.c,E=estS(c),f=(E.it.find(x=>x.f&&pvFornIts(c,x.f,[]).length>1)||{}).f;if(!f)return null;pvMan={f,L:[]};pvPullM(c);const L=pvMan.L.map(o=>({o,x:E.it.find(y=>y.id===o.id)}));const r={f,n:L.length,zeroOk:L.every(({o,x})=>eNeed(x)>0?o.pk>=1:o.pk===0),temZero:L.some(({o})=>o.pk===0)};pvMan=null;return r})()`);
console.log('   ',JSON.stringify(r));t('13. pedido manual: itens que não precisam de compra entram com 0',r&&r.n>0&&r.zeroOk,r);}
// 14 ficha: escolha de insumo sem limpeza e consumo interno (decisão de 20/12)
{const r=await ev(`(()=>{const c=user.c,E=estS(c);const fora=E.it.filter(x=>PICKFORA.includes(x.cat)).map(x=>x.n);const i=document.createElement('input');const w=document.createElement('div');w.className='nmw';w.appendChild(i);document.body.appendChild(w);pickShow(i,true);const nomes=[...document.querySelectorAll('.pick [data-pn]')].map(b=>b.dataset.pn);pickHide();w.remove();return {fora:fora.length,lista:nomes.length,vaza:nomes.filter(n=>fora.some(f=>nrm(f)===nrm(n)))}})()`);
console.log('   ',JSON.stringify(r));t('14. escolha de insumo da ficha esconde limpeza e consumo interno',r.lista>0&&r.vaza.length===0,r);}
  t('11. sem erro de JavaScript',!H.errs.length,H.errs);
console.log(R.filter(Boolean).length+' de '+R.length+' passaram.');await H.b.close()})();
