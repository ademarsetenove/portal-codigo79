// Fundo da extensão: guarda as mesas abertas e manda para o servidor do KDS Sete9.
const API = 'https://rqvvfvkqmngamjzxkzhl.supabase.co/functions/v1/kds';
const APIKEY = 'sb_publishable_xJyp4ipbyGy9U4hLH2eq1A_zzN6xHjm';
const st = (k) => chrome.storage.local.get(k);
const set = (o) => chrome.storage.local.set(o);

async function api(acao, extra = {}, token) {
  const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: APIKEY, ...(token ? { 'x-kds-token': token } : {}) }, body: JSON.stringify({ acao, ...extra }) });
  const j = await r.json().catch(() => ({ erro: 'resposta inválida' }));
  if (!r.ok) throw new Error(j.erro || ('erro ' + r.status));
  return j;
}
// só o que a cozinha precisa: tira cliente, endereço e preços
const limpa = (o) => ({
  id: o.id, order_number: o.order_number, status: o.status, order_type: o.order_type, table_number: o.table_number,
  order_session_mode: o.order_session_mode, order_session_location: o.order_session_location, created_at: o.created_at,
  order_items: (o.order_items || []).map((i) => ({
    name: i.name, kitchen_print_name: i.kitchen_print_name, quantity: i.quantity, observation: i.observation, status: i.status, canceled_at: i.canceled_at, user_name: i.user_name,
    order_subitems: (i.order_subitems || []).map((s) => ({ name: s.name || s.item_name, quantity: s.quantity })),
    combo_items: (i.combo_items || []).map((c) => ({ name: c.name, kitchen_print_name: c.kitchen_print_name, quantity: c.quantity, observation: c.observation, order_subitems: (c.order_subitems || []).map((s) => ({ name: s.name || s.item_name, quantity: s.quantity })) })),
  })),
});

async function envia(texto) {
  let arr; try { arr = JSON.parse(texto); } catch (e) { return; }
  if (!Array.isArray(arr)) arr = arr && Array.isArray(arr.data) ? arr.data : [];
  // mesas (temporary_order) e o andamento dos itens dos outros pedidos que estão no KDS do Cardápio Web
  const mesas = arr.filter((o) => o && o.id).map(limpa);
  const { token, loja } = await st(['token', 'loja']);
  if (!token) { await set({ estado: 'Entre com a senha da cozinha no ícone da extensão.' }); badge('!', '#d97706'); return; }
  if (!mesas.length) { await set({ ultimaLeitura: Date.now() }); return; }
  try {
    const j = await api('ponte', { loja: loja || 'l1', pedidos: mesas }, token);
    await set({ estado: 'ok', ultimoEnvio: Date.now(), ultimaQtd: j.recebidos, ultimosEspelhados: j.espelhados, ultimaLeitura: Date.now() });
    badge('ON', '#16a34a');
  } catch (e) {
    await set({ estado: 'Erro: ' + e.message }); badge('ERR', '#dc2626');
    if (/sess/i.test(e.message)) await chrome.storage.local.remove('token');
  }
}
function badge(t, c) { chrome.action.setBadgeText({ text: t }); chrome.action.setBadgeBackgroundColor({ color: c }); }

chrome.runtime.onMessage.addListener((m, _s, responder) => {
  if (m.tipo === 'kds') envia(m.texto);
  if (m.tipo === 'vivo') set({ vivo: Date.now(), kdsAberto: m.kds });
  if (m.tipo === 'login') { api('login', { coz: m.coz, pin: m.pin }).then(async (j) => { await set({ token: j.token, cozNome: j.nome, estado: 'ok' }); badge('ON', '#16a34a'); responder({ ok: true }); }).catch((e) => responder({ erro: e.message })); return true; }
  if (m.tipo === 'cozinhas') { api('cozinhas').then((j) => responder(j)).catch((e) => responder({ erro: e.message })); return true; }
  if (m.tipo === 'lojas') { st('token').then(({ token }) => api('config', {}, token)).then((j) => responder({ lojas: (j.dados && j.dados.lojas) || [] })).catch((e) => responder({ erro: e.message })); return true; }
});
chrome.runtime.onInstalled.addListener(() => badge('!', '#d97706'));
