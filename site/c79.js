/* Código 79: liga uma página externa ao Backstage (visitas, toques no WhatsApp, links e formulários).
   Uso: <script src="https://portalcodigo79.com.br/site/c79.js" data-pagina="mentoria" defer></script>
   Páginas: mentoria, links, evento, loja. Formulário: <form data-c79-form> com campos name="nome", "whats", "email", "cidade", "restaurante", "interesse", "msg". */
(function () {
  var s = document.currentScript || document.querySelector('script[data-pagina][src*="c79.js"]');
  var pagina = (s && s.getAttribute("data-pagina")) || "";
  if (!pagina) return;
  var URL_FN = "https://rqvvfvkqmngamjzxkzhl.supabase.co/functions/v1/site-lead";
  var KEY = "sb_publishable_xJyp4ipbyGy9U4hLH2eq1A_zzN6xHjm";
  var q = new URLSearchParams(location.search);
  var origem = [q.get("utm_source"), q.get("utm_campaign")].filter(Boolean).join(" / ") || (document.referrer ? new URL(document.referrer).hostname : "direto");
  var sessao;
  try { sessao = sessionStorage.getItem("c79s") || Math.random().toString(36).slice(2, 12); sessionStorage.setItem("c79s", sessao); } catch (e) { sessao = ""; }
  function enviar(dados, beacon) {
    var b = JSON.stringify(Object.assign({ pagina: pagina, origem: origem, sessao: sessao }, dados));
    try {
      if (beacon && navigator.sendBeacon) { navigator.sendBeacon(URL_FN + "?apikey=" + KEY, new Blob([b], { type: "text/plain" })); return Promise.resolve({ ok: true }); }
      return fetch(URL_FN, { method: "POST", headers: { "Content-Type": "application/json", apikey: KEY }, body: b, keepalive: true }).then(function (r) { return r.json(); });
    } catch (e) { return Promise.resolve({ erro: "falhou" }); }
  }
  window.C79 = { lead: function (d) { return enviar(Object.assign({ tipo: "lead" }, d)); }, evento: function (tipo, alvo) { return enviar({ tipo: tipo, alvo: alvo }, true); } };
  enviar({ tipo: "visita", alvo: location.pathname + location.hash }, true);
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[href]");
    if (!a) return;
    var h = a.getAttribute("href") || "";
    if (h.charAt(0) === "#" && !a.classList.contains("js-wa")) return;
    var nome = (a.getAttribute("data-c79") || a.innerText || a.getAttribute("aria-label") || h).replace(/\s+/g, " ").trim().slice(0, 100);
    var wa = /wa\.me|api\.whatsapp\.com|whatsapp:/.test(a.href) || a.classList.contains("js-wa");
    enviar({ tipo: wa ? "whats" : "clique", alvo: nome }, true);
  }, true);
  document.addEventListener("submit", function (e) {
    var f = e.target;
    if (!f.matches || !f.matches("form[data-c79-form]")) return;
    e.preventDefault();
    var d = { tipo: "lead" };
    ["nome", "whats", "email", "cidade", "restaurante", "interesse", "msg", "site"].forEach(function (k) { var el = f.elements[k]; if (el) d[k] = el.value; });
    var bt = f.querySelector("[type=submit]"); if (bt) bt.disabled = true;
    enviar(d).then(function (r) {
      if (bt) bt.disabled = false;
      var ok = r && r.ok;
      f.dispatchEvent(new CustomEvent(ok ? "c79:ok" : "c79:erro", { detail: r, bubbles: true }));
      var m = f.querySelector("[data-c79-msg]");
      if (m) m.textContent = ok ? (f.getAttribute("data-c79-ok") || "Recebemos seu contato. Já já falamos com você.") : (r && r.erro) || "Não deu para enviar agora. Tente de novo, por favor.";
      if (ok) f.reset();
    });
  }, true);
})();
