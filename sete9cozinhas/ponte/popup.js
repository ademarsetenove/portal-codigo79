const $ = (s) => document.querySelector(s);
const msg = (m) => new Promise((r) => chrome.runtime.sendMessage(m, r));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hora = (t) => t ? new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—';
async function tela() {
  const d = await chrome.storage.local.get(null);
  if (!d.token) {
    const j = await msg({ tipo: 'cozinhas' });
    const cz = (j && j.cozinhas) || [];
    $('#app').innerHTML = `${j && j.erro ? `<div class="bad">${esc(j.erro)}</div>` : ''}
      <label>Cozinha</label><select id="coz">${cz.map((c) => `<option value="${esc(c.id)}">${esc(c.nome)}</option>`).join('')}</select>
      <label>Senha</label><input id="pin" type="password" inputmode="numeric" maxlength="4">
      <button id="entrar">Entrar</button><div id="e"></div>`;
    $('#entrar').onclick = async () => { const r = await msg({ tipo: 'login', coz: $('#coz').value, pin: $('#pin').value }); if (r && r.ok) tela(); else $('#e').innerHTML = `<div class="bad">${esc((r && r.erro) || 'Não entrou')}</div>`; };
    return;
  }
  const lj = await msg({ tipo: 'lojas' });
  const lojas = (lj && lj.lojas && lj.lojas.length) ? lj.lojas : [{ id: 'l1', nome: 'Burgueria 79' }];
  const vivo = d.vivo && Date.now() - d.vivo < 60000;
  $('#app').innerHTML = `
    <div class="${d.estado && d.estado !== 'ok' ? 'bad' : vivo && d.kdsAberto ? 'ok' : 'bad'}">${d.estado && d.estado !== 'ok' ? esc(d.estado) : vivo && d.kdsAberto ? 'Ligada. KDS do Cardápio Web aberto.' : 'Abra o KDS do Cardápio Web numa aba deste Chrome.'}</div>
    <p>Último envio: ${hora(d.ultimoEnvio)}${d.ultimaQtd != null ? ` · ${d.ultimaQtd} mesa(s)` : ''}</p>
    <label>As mesas deste Cardápio Web são da loja</label>
    <select id="loja">${lojas.map((l) => `<option value="${esc(l.id)}" ${l.id === (d.loja || 'l1') ? 'selected' : ''}>${esc(l.nome)}</option>`).join('')}</select>
    <p style="margin-top:10px">Entrou como ${esc(d.cozNome || '')}.</p>
    <button class="lnk" id="sair">Sair</button>`;
  $('#loja').onchange = (e) => chrome.storage.local.set({ loja: e.target.value });
  $('#sair').onclick = async () => { await chrome.storage.local.remove(['token', 'cozNome']); tela(); };
}
tela();
