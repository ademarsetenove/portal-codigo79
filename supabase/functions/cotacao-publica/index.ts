// Link público da cotação: o fornecedor vê os itens (sem o preço de hoje do restaurante) e manda os preços.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

type Item = { k: string; n: string; b: string; q: number; cat?: string };
type Ent = { d?: string; ds?: string[]; p?: string; h1?: string; h2?: string };
type Cot = { id: string; t: string; at: number; lim: number; it: Item[]; ent?: Ent | null; sq?: boolean };

async function achar(sb: ReturnType<typeof createClient>, l: string) {
  const m = /^(\d{14})-([A-Za-z0-9]{1,40})$/.exec(l);
  if (!m) return null;
  const [, cnpj, qid] = m;
  const { data: est } = await sb.from("estado").select("dados").eq("cnpj", cnpj).maybeSingle();
  const cot = ((est?.dados as { cot?: Cot[] })?.cot || []).find((q) => q.id === qid);
  if (!cot) return null;
  const { data: cli } = await sb.from("clientes").select("nome,cidade").eq("cnpj", cnpj).maybeSingle();
  return { cnpj, cot, cli };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  if (req.method === "GET") {
    const l = new URL(req.url).searchParams.get("l") || "";
    const a = await achar(sb, l);
    if (!a) return json({ erro: "Cotação não encontrada." }, 404);
    const { cot, cli } = a;
    return json({
      cli: { nome: cli?.nome || "", cid: cli?.cidade || "" },
      q: {
        id: cot.id, t: cot.t, at: cot.at, lim: cot.lim, sq: !!cot.sq,
        ent: cot.ent ? { d: cot.ent.d, ds: (cot.ent.ds || []).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(String(x))).slice(0, 2), p: cot.ent.p, h1: cot.ent.h1, h2: cot.ent.h2 } : null,
        it: cot.it.map((x) => ({ k: x.k, n: x.n, b: x.b, q: cot.sq ? 0 : x.q, cat: x.cat || "" })),
      },
    });
  }
  if (req.method === "POST") {
    const raw = await req.text();
    if (raw.length > 200_000) return json({ erro: "Resposta grande demais." }, 413);
    let body: { l?: string; r?: { id?: string; f?: { cnpj?: string } } };
    try { body = JSON.parse(raw); } catch { return json({ erro: "Pedido inválido." }, 400); }
    const a = await achar(sb, String(body.l || ""));
    if (!a) return json({ erro: "Cotação não encontrada." }, 404);
    if (!(a.cot.lim > Date.now())) return json({ erro: "O prazo desta cotação acabou." }, 400);
    const r = body.r;
    const forn = String(r?.f?.cnpj || "").replace(/\D/g, "");
    if (!r || !/^\d{14}$/.test(forn)) return json({ erro: "CNPJ do fornecedor inválido." }, 400);
    const { error } = await sb.from("cot_resp").upsert(
      { cnpj: a.cnpj, cot_id: a.cot.id, forn_cnpj: forn, dados: r, atualizado_em: new Date().toISOString() },
      { onConflict: "cnpj,cot_id,forn_cnpj" },
    );
    if (error) return json({ erro: "Não foi possível salvar. Tente de novo." }, 500);
    return json({ ok: true });
  }
  return json({ erro: "Método não permitido." }, 405);
});
