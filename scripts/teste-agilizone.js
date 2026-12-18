/* Teste da área Entregas (Agilizone), 18/12.
   Como rodar: na pasta do projeto, `python3 -m http.server 8079` e, em outro terminal, `node scripts/teste-agilizone.js [pasta-das-fotos]`.
   Usa o protótipo (entregas de exemplo, não toca no banco). Confere: tela bloqueada, conectar, painel, equipe sem R$,
   e que o custo da semana entra na DRE UMA vez só (Agilizone x empresa de motoboys). */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8079/index.html';
const OUT = process.argv[2] || '/tmp/agz-shots';
const CNPJ = '59139633000128';
require('fs').mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch();
  const ok = [], falhou = [], t = (n, c) => (c ? ok : falhou).push(n);
  for (const [nome, vp] of [['computador', { width: 1360, height: 900 }], ['celular', { width: 390, height: 844 }]]) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 2, timezoneId: 'America/Fortaleza' });
    const p = await ctx.newPage();
    const erros = []; p.on('pageerror', e => erros.push(e.message));
    await p.route(/index\.html/, async r => { const res = await r.fetch(); let s = await res.text(); s = s.replace('<script>\n{\nconst $=', '<script>\n{\nwindow.__ev=s=>eval(s);const $='); await r.fulfill({ response: res, body: s }); });
    await p.goto(URL); await p.waitForFunction(() => window.__ev);
    const ev = s => p.evaluate(x => window.__ev(x), s);
    await ev(`localStorage.removeItem('c79-${CNPJ}');const c=CLIENTES.find(x=>x.cnpj==='${CNPJ}');c._s=null;user={c};location.hash='#entregas';route();1`);
    await p.waitForTimeout(400);
    const shot = async n => { await p.waitForTimeout(350); await p.screenshot({ path: `${OUT}/${n}-${nome}.png`, fullPage: nome === 'computador' }); };
    await shot('1-entregas-bloqueada');
    t(`${nome}: bloqueada mostra o que está perdendo e o botão da Agilizone`, await p.locator('.agzlock .agzperde').isVisible() && await p.locator('.agzvant a').isVisible());
    await p.click('[data-agzq="1"]'); await shot('2-ja-sou-cliente');
    t(`${nome}: boas-vindas de cliente Agilizone`, (await p.textContent('.agzwel h2')).includes('Você é cliente Agilizone'));
    await p.fill('#agzId', 'teste-client-id'); await p.fill('#agzSec', 'segredo-de-teste-9F3k'); await p.check('#agzTeste');
    await p.click('[data-agzcon]'); await p.waitForTimeout(500);
    await shot('3-entregas-hoje');
    const k = await ev(`[...document.querySelectorAll('.agzk b')].map(x=>x.textContent)`);
    t(`${nome}: painel conectado mostra entregas de hoje`, k.length === 4);
    await p.click('[data-agzper="semana"]'); await shot('4-entregas-semana');
    await ev(`location.hash='#integracoes';route();1`); await shot('5-integracoes');
    const ig = await p.textContent('#igB');
    t(`${nome}: integrações mostra só os 4 últimos do segredo`, ig.includes('9F3k') && !ig.includes('segredo-de-teste'));
    await ev(`location.hash='#inicio';route();1`); await p.waitForTimeout(500); await p.locator('#iAgz').scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
    await p.locator('#iAgz').screenshot({ path: `${OUT}/6-inicio-resumo-${nome}.png` });
    t(`${nome}: resumo no Início com custo da semana`, (await p.textContent('#iAgz')).includes('custo da semana'));
    if (nome === 'computador') {
      // DRE: a Agilizone não lança nada; a cobrança da empresa de motoboys (Hashtag) entra uma vez só e o custo por corrida usa as entregas da Agilizone
      const r = await ev(`(()=>{const c=user.c,F=fzS(c),sem=mtAdd(mtSeg(iso(new Date())),-7),antes=F.gas.length;location.hash='#financeiro';route();fzV='moto';financeiro();
        const out={};out.semBotaoLancarAgz=!document.querySelector('[data-agzdre]');out.gasAntes=F.gas.length-antes;
        const b=document.querySelector('[data-agzmt="'+sem+'"]');out.botao=!!b;b.click();out.coPre=document.querySelector('#fzCo').value;
        document.querySelector('#fzVi').value='2.000,00';document.querySelector('#fzDi').value='Hashtag Entrega';fzSave(c);
        out.lanc=F.gas.filter(x=>x.sem===sem).map(x=>x.o+':'+x.v);
        const K=agzCalc(c,mtDt(sem),new Date(+mtDt(mtAdd(sem,7))-1));out.entregas=K.ok.length;
        const key=mtMes(sem);out.dreMoto=F.gas.filter(x=>x.ok&&x.sem&&fzMoto(F,x.cat)&&fzMk(F,x)===key).reduce((t,x)=>t+x.v,0);
        const D=fzDre(c,key);out.dreTxt=(D.VL||[]).reduce((t,l)=>t+(l.sub||[]).filter(x=>String(x[0]).includes('Hashtag Entrega')).length,0);
        agz.at=Date.now();location.hash='#entregas';route();agzPer='semana';entregas();out.cpcTela=(document.querySelector('.agzcpc b')||{}).textContent;out.cpcConta=(2000/K.ok.length);
        out.pagaTxt=(document.querySelector('.agzpgl')||{}).textContent||'';location.hash='#financeiro';route();fzV='moto';financeiro();return out})()`);
      console.log(JSON.stringify(r, null, 1));
      t('DRE: a Agilizone não cria lançamento nem oferece "Lançar na DRE"', r.semBotaoLancarAgz && r.gasAntes === 0);
      t('DRE: semana sem lançamento abre o lançamento manual com as corridas da Agilizone', r.botao && +r.coPre === r.entregas);
      t('DRE: a cobrança da Hashtag entrou uma vez só', r.lanc.length === 1 && r.lanc[0] === 'man:2000' && r.dreMoto === 2000 && r.dreTxt === 1);
      t('Entregas: custo por corrida = Hashtag ÷ entregas da Agilizone', r.cpcTela === 'R$ ' + r.cpcConta.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
      t('Entregas: "se paga" usa o cobrado pela empresa', r.pagaTxt.includes('2.000,00'));
      await ev(`document.querySelectorAll('[role=dialog],.modal,.ovl,.pop').forEach(x=>{if(!x.closest('.view'))x.remove()});1`);
      await p.locator('.agzmo').screenshot({ path: `${OUT}/7-financeiro-motoboys-${nome}.png` });
      await ev(`fzV='dre';financeiro();1`); await shot('8-dre');
    }
    // equipe com o menu Entregas: só o dia, sem R$
    await ev(`(()=>{const c=user.c;user={c,ger:{nome:'Davi',cg:'gerente',perms:['entregas'],pv:1,pk2:1,pk3:1,pk4:1}};agz.at=0;location.hash='#entregas';route();return 1})()`);
    await p.waitForTimeout(500); await shot('9-equipe-entregas');
    const eq = await p.textContent('#agB');
    t(`${nome}: equipe vê a operação do dia sem R$`, !eq.includes('R$') && !document_has_per(eq));
    function document_has_per(s) { return s.includes('Semana') && s.includes('Mês') && s.includes('Hoje') }
    if (erros.length) falhou.push(`${nome}: erros na página: ${erros.join(' | ')}`);
    await ctx.close();
  }
  await b.close();
  console.log('\nPassou:\n- ' + ok.join('\n- '));
  if (falhou.length) { console.log('\nFALHOU:\n- ' + falhou.join('\n- ')); process.exit(1); }
})();
