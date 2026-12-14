// Sympla (aba Evento Produto Bom do Backstage, pedido do Ademar em 14/12/2026).
// Só leitura: lista os eventos da conta e soma vendas, valor líquido e check-ins de um evento.
// Segredo: SYMPLA_TOKEN (chave criada no Sympla em Minha conta > Integrações). Opcional: SYMPLA_BASE.
// Ações (POST, só o consultor logado):
//   {acao:'status'}          diz se a chave existe e funciona.
//   {acao:'eventos'}         eventos da conta (id, nome, data, cidade, url).
//   {acao:'resumo', id}      ingressos vendidos, valor bruto e líquido, check-ins e vendas por tipo de ingresso.
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
// deno-lint-ignore no-explicit-any
type Any = any;
const BASE = (Deno.env.get("SYMPLA_BASE") || "https://api.sympla.com.br/public/v3").replace(/\/$/, "");

async function sy(path: string, q: Record<string, string> = {}) {
  const tk = Deno.env.get("SYMPLA_TOKEN");
  if (!tk) throw new Error("sem-chave");
  const u = new URL(BASE + path);
  for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v);
  const r = await fetch(u, { headers: { s_token: tk, Accept: "application/json" } });
  const t = await r.text();
  if (r.status === 401 || r.status === 403) throw new Error("chave-recusada");
  if (!r.ok) throw new Error(`Sympla ${r.status}: ${t.slice(0, 160)}`);
  return t ? JSON.parse(t) : {};
}

// Percorre todas as páginas. Aceita os dois jeitos da API: página (has_next) e cursor (next_cursor).
async function todos(path: string, q: Record<string, string> = {}, max = 60) {
  const out: Any[] = [];
  let page = 1, cursor = "";
  for (let i = 0; i < max; i++) {
    const qq: Record<string, string> = { ...q, page_size: "200" };
    if (cursor) qq.cursor = cursor; else qq.page = String(page);
    const j = await sy(path, qq);
    out.push(...(j.data || []));
    const p = j.pagination || {};
    if (p.next_cursor) { cursor = p.next_cursor; continue; }
    if (p.has_next) { page++; continue; }
    break;
  }
  return out;
}

const dia = (s: string) => String(s || "").slice(0, 10);

async function eventos() {
  const L = await todos("/events", { field_sort: "start_date", sort: "DESC" }, 10);
  return L.filter((e: Any) => !e.cancelled).slice(0, 100).map((e: Any) => ({
    id: String(e.id), nome: e.name || "Evento", d: dia(e.start_date), cid: e.address?.city || "", url: e.url || "",
  }));
}

async function resumo(id: string) {
  const ev = encodeURIComponent(id);
  const [info, ord, part] = await Promise.all([
    sy(`/events/${ev}`).catch(() => ({})),
    todos(`/events/${ev}/orders`),
    todos(`/events/${ev}/participants`),
  ]);
  // Pedido aprovado: status "A" (API antiga) ou "approved".
  const ok = (s: string) => !s || /^(a|approved|aprovado)$/i.test(String(s));
  const O = ord.filter((o: Any) => ok(o.order_status));
  const bruto = O.reduce((s: number, o: Any) => s + (+o.order_total_sale_price || 0), 0);
  const liq = O.reduce((s: number, o: Any) => s + (+(o.order_total_net_value ?? o.order_total_sale_price) || 0), 0);
  const aprov = new Set(O.map((o: Any) => String(o.id)));
  const P = part.filter((p: Any) => !p.order_id || !ord.length || aprov.has(String(p.order_id)));
  const T: Record<string, { n: string; q: number; v: number }> = {};
  let ck = 0;
  for (const p of P) {
    const n = p.ticket_name || "Ingresso";
    T[n] = T[n] || { n, q: 0, v: 0 };
    T[n].q++; T[n].v += +p.ticket_sale_price || 0;
    const c = Array.isArray(p.checkin) ? p.checkin[0] : p.checkin;
    if (c && (c.check_in === true || c.checkin === true || c.check_in_date)) ck++;
  }
  const e = (info as Any).data || info;
  return { ok: true, nome: e?.name || "", url: e?.url || "", vend: P.length, bruto: Math.round(bruto * 100) / 100, liq: Math.round(liq * 100) / 100, ck, tipos: Object.values(T).sort((a, b) => b.q - a.q) };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erro: "use POST" }, 405);
  const auth = req.headers.get("Authorization") || "";
  if (!auth) return json({ erro: "sem acesso" }, 401);
  const us = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false }, global: { headers: { Authorization: auth } } });
  const { data: cons } = await us.rpc("eh_consultor");
  if (!cons) return json({ erro: "sem acesso" }, 401);
  let body: Any = {};
  try { body = await req.json(); } catch { /* vazio */ }
  try {
    if (body.acao === "status") {
      if (!Deno.env.get("SYMPLA_TOKEN")) return json({ ok: false, erro: "sem-chave" });
      await sy("/events", { page_size: "1" });
      return json({ ok: true });
    }
    if (body.acao === "eventos") return json({ ok: true, eventos: await eventos() });
    if (body.acao === "resumo" && body.id) return json(await resumo(String(body.id)));
    return json({ ok: false, erro: "ação desconhecida" }, 400);
  } catch (e) {
    const m = String((e as Error).message || e);
    return json({ ok: false, erro: m === "sem-chave" || m === "chave-recusada" ? m : "O Sympla não respondeu. Tente de novo." });
  }
});
