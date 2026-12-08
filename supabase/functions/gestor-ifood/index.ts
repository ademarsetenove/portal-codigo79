// Link do gestor do iFood: ele vê os preços e combos do iFood e muda preços e combos,
// sempre acima da margem mínima travada pelo dono. As mudanças ficam em gestor_ops
// e o portal do dono aplica quando abre.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

type P = { k: string; n: string; ct: number; mg: number | null; pi: number; grp: string };
type T = { com: number; pg: number; imp: number; cup: number; mg: number };
type Snap = { at: number; T: T; P: P[]; K: unknown[] };
type Gif = { on?: boolean; h?: string; ap?: number | null; snap?: Snap };

async function sha(t: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
function iguais(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
async function achar(sb: ReturnType<typeof createClient>, l: string) {
  const m = /^(\d{14})-([a-z0-9]{12,40})$/.exec(l);
  if (!m) return null;
  const [, cnpj, tok] = m;
  const { data: est } = await sb.from("estado").select("dados").eq("cnpj", cnpj).maybeSingle();
  const g = (est?.dados as { gif?: Gif })?.gif;
  if (!g || !g.on || !g.h || !g.snap || !iguais(await sha(tok), g.h)) return null;
  const { data: cli } = await sb.from("clientes").select("nome").eq("cnpj", cnpj).maybeSingle();
  return { cnpj, g, nome: cli?.nome || "" };
}
const fee = (t: T) => (+t.com || 0) + (+t.pg || 0) + (+t.imp || 0) + (+t.cup || 0);
function minimo(s: Snap, p: P) {
  const d = 1 - (fee(s.T) + (p.mg != null ? +p.mg : +s.T.mg || 0)) / 100;
  return d > 0.02 ? p.ct / d : Infinity;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  if (req.method === "GET") {
    const a = await achar(sb, new URL(req.url).searchParams.get("l") || "");
    if (!a) return json({ erro: "Este link não existe ou foi desligado pelo dono." }, 404);
    // mudanças que o dono ainda não abriu
    let q = sb.from("gestor_ops").select("id,op").eq("cnpj", a.cnpj).order("id").limit(500);
    if (a.g.ap != null) q = q.gt("id", a.g.ap);
    const { data: ops } = await q;
    return json({ nome: a.nome, snap: a.g.snap, ops: ops || [] });
  }
  if (req.method !== "POST") return json({ erro: "Método não aceito." }, 405);
  const raw = await req.text();
  if (raw.length > 20_000) return json({ erro: "Pedido grande demais." }, 413);
  let body: { l?: string; op?: Record<string, unknown> };
  try { body = JSON.parse(raw); } catch { return json({ erro: "Pedido inválido." }, 400); }
  const a = await achar(sb, String(body.l || ""));
  if (!a) return json({ erro: "Este link não existe ou foi desligado pelo dono." }, 404);
  const s = a.g.snap!, op = body.op || {}, by: Record<string, P> = {};
  s.P.forEach((p) => (by[p.k] = p));
  let limpo: Record<string, unknown>;
  if (op.op === "pi") {
    const p = by[String(op.k)], v = Number(op.v);
    if (!p || !(v > 0 && v < 10000)) return json({ erro: "Preço inválido." }, 400);
    if (v < minimo(s, p) - 0.005) return json({ erro: "Abaixo da margem travada pelo dono." }, 400);
    limpo = { op: "pi", k: p.k, v: Math.round(v * 100) / 100 };
  } else if (op.op === "cb") {
    const k = (op.cb || {}) as { id?: string; n?: string; p?: number; it?: { n?: string; q?: number }[] };
    const id = String(k.id || ""), n = String(k.n || "").trim().slice(0, 80), pr = Number(k.p);
    const it = Array.isArray(k.it) ? k.it.slice(0, 12).map((x) => ({ n: String(x.n || ""), q: Math.round(Number(x.q)) })) : [];
    if (!/^[a-z0-9]{1,40}$/i.test(id) || !n || !(pr > 0 && pr < 10000) || !it.length) return json({ erro: "Combo inválido." }, 400);
    let mn = 0;
    for (const x of it) {
      const p = by[x.n];
      if (!p || !(x.q >= 1 && x.q <= 20)) return json({ erro: "Combo com produto que não está na lista." }, 400);
      mn += minimo(s, p) * x.q;
    }
    if (pr < mn - 0.005) return json({ erro: "Abaixo da margem travada pelo dono." }, 400);
    limpo = { op: "cb", cb: { id, n, p: Math.round(pr * 100) / 100, it } };
  } else if (op.op === "cbx") {
    const id = String(op.id || "");
    if (!/^[a-z0-9]{1,40}$/i.test(id)) return json({ erro: "Combo inválido." }, 400);
    limpo = { op: "cbx", id };
  } else return json({ erro: "Mudança não aceita." }, 400);
  const hora = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await sb.from("gestor_ops").select("id", { count: "exact", head: true }).eq("cnpj", a.cnpj).gte("at", hora);
  if ((count || 0) > 600) return json({ erro: "Muitas mudanças em pouco tempo. Tente daqui a pouco." }, 429);
  const { error } = await sb.from("gestor_ops").insert({ cnpj: a.cnpj, op: limpo });
  if (error) return json({ erro: "Não foi possível salvar agora." }, 500);
  return json({ ok: true });
});
