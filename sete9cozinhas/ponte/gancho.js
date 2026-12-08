// Roda dentro da página do Cardápio Web: copia as respostas do KDS deles (orders/kds) e entrega para a extensão.
(() => {
  if (window.__ponte79) return; window.__ponte79 = true;
  const manda = (url, texto) => { if (String(url).includes('/orders/kds')) window.postMessage({ __ponte79: true, texto }, location.origin); };
  const of = window.fetch;
  window.fetch = async function (...a) {
    const r = await of.apply(this, a);
    try { const u = String((a[0] && a[0].url) || a[0]); if (u.includes('/orders/kds')) r.clone().text().then(t => manda(u, t)).catch(() => {}); } catch (e) {}
    return r;
  };
  const oo = XMLHttpRequest.prototype.open, os = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (m, u) { this.__u79 = u; return oo.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function () {
    this.addEventListener('load', () => { try { if (this.status === 200) manda(this.__u79, this.responseText); } catch (e) {} });
    return os.apply(this, arguments);
  };
})();
