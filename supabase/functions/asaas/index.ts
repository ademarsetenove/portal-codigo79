// Asaas no Financeiro do consultor (pedido do Ademar, 14/12).
// Segredo: ASAAS_API_KEY (produção). Opcional: ASAAS_SANDBOX=1 para a conta de testes.
// O token do webhook sai da própria chave (HMAC), então não precisa de um segundo segredo.
// POST com header asaas-access-token  -> webhook do Asaas: grava o pagamento em asaas_pag.
// POST {acao:'status'}                -> a chave funciona? saldo e se o webhook está ligado.
// POST {acao:'webhook'}               -> cria (ou religa) o webhook do portal na conta do Asaas.
// POST {acao:'cobrar', ...}           -> cria a cobrança (Pix ou boleto) de uma parcela e devolve link e Pix copia e cola.
// POST {acao:'sync'}                  -> busca os pagamentos dos últimos 60 dias (caso algum aviso tenha se perdido).
// POST {acao:'fatura', tk}             -> PÚBLICO (17/12): dados da página de pagamento #fatura/<tk> que o cliente abre pelo WhatsApp.
//                                         tk = <id do pagamento>.<assinatura>; a assinatura é HMAC da chave, então o link não se adivinha.
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, asaas-access-token",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const BASE = () => Deno.env.get("ASAAS_SANDBOX") === "1" ? "https://api-sandbox.asaas.com/v3" : "https://api.asaas.com/v3";
const PAGO = ["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"];
type Sb = ReturnType<typeof createClient>;

async function whToken(): Promise<string> {
  const k = Deno.env.get("ASAAS_API_KEY") || "";
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(k), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode("c79-webhook")));
  return "c79" + [...sig].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function assina(pid: string): Promise<string> {
  const k = Deno.env.get("ASAAS_API_KEY") || "";
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(k), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode("c79-fatura:" + pid)));
  return [...sig].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}
const fatTk = async (pid: string) => pid + "." + await assina(pid);
function igual(a: string, b: string) { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }

async function asaas(path: string, init: RequestInit = {}) {
  const k = Deno.env.get("ASAAS_API_KEY");
  if (!k) throw new Error("sem-chave");
  const r = await fetch(BASE() + path, { ...init, headers: { access_token: k, "User-Agent": "PortalCodigo79/1.0", "Content-Type": "application/json", ...(init.headers || {}) } });
  const t = await r.text();
  let j: any = null; try { j = t ? JSON.parse(t) : null; } catch { /* texto */ }
  if (!r.ok) { const m = j?.errors?.[0]?.description || t.slice(0, 200); throw new Error(`asaas ${r.status}: ${m}`); }
  return j;
}

async function grava(sb: Sb, p: any) {
  if (!p || !p.id || !String(p.externalReference || "").startsWith("c79:")) return false;
  await sb.from("asaas_pag").upsert({
    ref: p.externalReference, pid: p.id, status: p.status, valor: p.value,
    pago_em: p.paymentDate || p.clientPaymentDate || p.confirmedDate || null, venc: p.dueDate || null,
    url: p.invoiceUrl || null, at: new Date().toISOString(),
  }, { onConflict: "ref" });
  return true;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erro: "método" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!;
  const sb = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  // 1) aviso do Asaas
  const tk = req.headers.get("asaas-access-token");
  if (tk !== null) {
    if (!Deno.env.get("ASAAS_API_KEY") || !igual(tk, await whToken())) return json({ erro: "token" }, 401);
    let ev: any = {}; try { ev = await req.json(); } catch { /* vazio */ }
    if (ev && ev.payment) await grava(sb, ev.payment);
    return json({ ok: true });
  }

  let b: any = {}; try { b = await req.json(); } catch { /* vazio */ }

  // 2) página pública da fatura (o cliente abre pelo link do WhatsApp, sem login)
  if (b.acao === "fatura") {
    try {
      const tk = String(b.tk || ""), i = tk.lastIndexOf(".");
      const pid = tk.slice(0, i), sig = tk.slice(i + 1);
      if (i < 1 || !/^[A-Za-z0-9_]{4,40}$/.test(pid) || !Deno.env.get("ASAAS_API_KEY") || !igual(sig, await assina(pid))) return json({ ok: false, erro: "link" }, 404);
      const p = await asaas("/payments/" + pid);
      if (!p || !String(p.externalReference || "").startsWith("c79:")) return json({ ok: false, erro: "link" }, 404);
      await grava(sb, p).catch(() => false);
      const pago = PAGO.includes(p.status);
      const canc = !!p.deleted || ["REFUNDED", "REFUND_REQUESTED", "CHARGEBACK_REQUESTED"].includes(p.status);
      const st = pago ? "pago" : canc ? "cancelada" : "aberta";
      if (b.leve) return json({ ok: true, st, pago_em: p.paymentDate || p.clientPaymentDate || null });
      let nome = "", doc = "";
      try { const c = await asaas("/customers/" + p.customer); nome = c?.company || c?.name || ""; doc = c?.cpfCnpj || ""; } catch { /* sem cliente */ }
      let pix: any = null;
      if (st === "aberta" && (p.billingType === "PIX" || p.billingType === "UNDEFINED")) {
        try { const q = await asaas("/payments/" + pid + "/pixQrCode"); pix = { img: q?.encodedImage || null, txt: q?.payload || null }; } catch { /* sem pix */ }
      }
      const ref = String(p.externalReference);
      return json({
        ok: true, st, valor: p.value, venc: p.dueDate, parcela: /\d{4}-\d{2}-\d{2}$/.test(ref) ? ref.slice(-10) : p.dueDate,
        pago_em: p.paymentDate || p.clientPaymentDate || null, desc: p.description || "", num: p.invoiceNumber || "",
        nome, doc, pix, boleto: p.billingType === "BOLETO" ? (p.bankSlipUrl || null) : null, url: p.invoiceUrl || null,
      });
    } catch (e) {
      return json({ ok: false, erro: "asaas" }, 502);
    }
  }

  // 3) o consultor logado
  const auth = req.headers.get("Authorization") || "";
  let ok = false;
  if (auth) {
    const us = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false }, global: { headers: { Authorization: auth } } });
    const { data } = await us.rpc("eh_consultor"); ok = !!data;
  }
  if (!ok) return json({ erro: "sem acesso" }, 401);
  try {
    if (b.acao === "status") {
      if (!Deno.env.get("ASAAS_API_KEY")) return json({ ok: false, chave: false });
      const bal = await asaas("/finance/balance");
      const wh = await asaas("/webhooks?limit=50").catch(() => ({ data: [] }));
      const me = (wh?.data || []).find((w: any) => String(w.url || "").includes("/functions/v1/asaas"));
      return json({ ok: true, chave: true, saldo: bal?.balance ?? null, webhook: !!(me && me.enabled && !me.interrupted), sandbox: Deno.env.get("ASAAS_SANDBOX") === "1" });
    }
    if (b.acao === "webhook") {
      const alvo = url + "/functions/v1/asaas";
      const wh = await asaas("/webhooks?limit=50");
      const me = (wh?.data || []).find((w: any) => w.url === alvo);
      const corpo = { name: "Portal Código 79", url: alvo, email: String(b.email || "").slice(0, 120) || undefined, enabled: true, interrupted: false, apiVersion: 3, authToken: await whToken(), sendType: "SEQUENTIALLY", events: ["PAYMENT_CREATED", "PAYMENT_UPDATED", "PAYMENT_CONFIRMED", "PAYMENT_RECEIVED", "PAYMENT_OVERDUE", "PAYMENT_DELETED", "PAYMENT_REFUNDED", "PAYMENT_RECEIVED_IN_CASH_UNDONE"] };
      if (me) await asaas("/webhooks/" + me.id, { method: "PUT", body: JSON.stringify(corpo) });
      else await asaas("/webhooks", { method: "POST", body: JSON.stringify(corpo) });
      return json({ ok: true });
    }
    if (b.acao === "cobrar") {
      const ref = String(b.ref || ""), key = String(b.key || ""), doc = String(b.doc || "").replace(/\D/g, "");
      if (!ref.startsWith("c79:") || !key || !(+b.valor > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(String(b.venc || ""))) return json({ erro: "dados" }, 400);
      if (doc.length !== 11 && doc.length !== 14) return json({ erro: "doc" }, 400);
      // cobrança já criada para esta parcela? devolve a mesma
      const ja = await asaas("/payments?externalReference=" + encodeURIComponent(ref) + "&limit=5");
      let p = (ja?.data || []).find((x: any) => !x.deleted && x.status !== "REFUNDED");
      if (!p) {
        const cs = await asaas("/customers?cpfCnpj=" + doc + "&limit=1");
        let cid = cs?.data?.[0]?.id;
        if (!cid) {
          const c = await asaas("/customers", { method: "POST", body: JSON.stringify({ name: String(b.nome || "Cliente").slice(0, 100), cpfCnpj: doc, mobilePhone: String(b.wpp || "").replace(/\D/g, "").slice(-11) || undefined, externalReference: "c79:" + key, notificationDisabled: true }) });
          cid = c.id;
        }
        p = await asaas("/payments", { method: "POST", body: JSON.stringify({ customer: cid, billingType: b.forma === "BOLETO" ? "BOLETO" : "PIX", value: Math.round(+b.valor * 100) / 100, dueDate: b.venc, description: String(b.desc || "Mensalidade Código 79").slice(0, 200), externalReference: ref }) });
      }
      await grava(sb, p);
      let pix: string | null = null;
      if (p.billingType === "PIX" || p.billingType === "UNDEFINED") { try { pix = (await asaas("/payments/" + p.id + "/pixQrCode"))?.payload || null; } catch { /* sem pix */ } }
      return json({ ok: true, id: p.id, url: p.invoiceUrl, pix, status: p.status, tk: await fatTk(p.id) });
    }
    if (b.acao === "sync") {
      const de = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10);
      let n = 0;
      for (const st of PAGO) {
        for (let off = 0; off < 500; off += 100) {
          const r = await asaas(`/payments?status=${st}&paymentDate[ge]=${de}&limit=100&offset=${off}`);
          for (const p of (r?.data || [])) if (await grava(sb, p)) n++;
          if (!r?.hasMore) break;
        }
      }
      return json({ ok: true, n });
    }
    return json({ erro: "acao" }, 400);
  } catch (e) {
    const m = String((e as Error).message || e);
    return json({ ok: false, erro: m === "sem-chave" ? "sem-chave" : m.slice(0, 300) }, m === "sem-chave" ? 200 : 502);
  }
});
