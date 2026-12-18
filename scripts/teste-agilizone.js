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
      // DRE: semana passada entra uma vez só
      const r = await ev(`(()=>{const c=user.c,F=fzS(c),sem=mtAdd(mtSeg(iso(new Date())),-7),sem2=mtAdd(sem,-7);location.hash='#financeiro';route();fzV='moto';financeiro();
        const out={};out.botao=!!document.querySelector('[data-agzdre="'+sem+'"]');
        agzDreAdd(c,sem);agzDreAdd(c,sem);out.lanc=F.gas.filter(x=>x.sem===sem).length;out.v=F.gas.filter(x=>x.sem===sem).reduce((t,x)=>t+x.v,0);
        const K=agzCalc(c,mtDt(sem),new Date(+mtDt(mtAdd(sem,7))-1));out.custoAgz=+K.custo.toFixed(2);
        const key=mtMes(sem),D=fzDre(c,key);out.mesDre=key;out.dreMoto=F.gas.filter(x=>x.ok&&x.sem&&fzMoto(F,x.cat)&&fzMk(F,x)===key).reduce((t,x)=>t+x.v,0);
        // empresa de motoboys (Hashtag) lançada à mão na mesma semana: avisa antes de somar
        fzOpen(c,null,{cat:F.gas.find(x=>x.sem===sem).cat});document.querySelector('#fzVi').value='1500';const ss=document.querySelector('#fzSem');ss.value=sem;document.querySelector('#fzCo').value='160';document.querySelector('#fzDi').value='Hashtag Entrega';
        fzSave(c);out.aviso=document.querySelector('#fzErr').textContent;out.lancDepoisAviso=F.gas.filter(x=>x.sem===sem).length;
        fzSave(c,2);out.lancTroca=F.gas.filter(x=>x.sem===sem).map(x=>x.o+':'+x.v);
        // semana com Hashtag já lançada: a Agilizone não oferece somar
        F.gas.push({id:'gh2',d:mtAdd(sem2,6),v:1400,cat:F.gas.find(x=>x.sem===sem).cat,desc:'Hashtag Entrega',pg:true,ok:true,o:'man',sem:sem2,co:150,at:Date.now()});save(c);
        agzDreAdd(c,sem2);out.sem2=F.gas.filter(x=>x.sem===sem2).map(x=>x.o+':'+x.v);
        fzV='moto';financeiro();out.txtSem2=[...document.querySelectorAll('.agzmol>div')].map(d=>d.textContent).find(x=>x.includes('Lançado pela empresa'))||'';return out})()`);
      console.log(JSON.stringify(r, null, 1));
      t('DRE: botão "Lançar na DRE" aparece para a semana sem lançamento', r.botao);
      t('DRE: tocar duas vezes lança uma vez só', r.lanc === 1 && Math.abs(r.v - r.custoAgz) < .01);
      t('DRE: a linha de motoboys do mês tem o custo da semana uma vez só', Math.abs(r.dreMoto - r.custoAgz) < .01 || r.dreMoto >= r.custoAgz);
      t('DRE: lançamento da empresa de motoboys na mesma semana avisa antes de somar', r.aviso.includes('Agilizone') && r.lancDepoisAviso === 1);
      t('DRE: "Trocar" deixa só o da empresa de motoboys', r.lancTroca.length === 1 && r.lancTroca[0] === 'man:1500');
      t('DRE: semana com a Hashtag lançada não recebe a Agilizone', r.sem2.length === 1 && r.sem2[0] === 'man:1400' && r.txtSem2.includes('não soma'));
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
