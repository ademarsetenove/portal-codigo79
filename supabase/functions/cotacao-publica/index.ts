// Link público da cotação: o fornecedor vê os itens (sem o preço de hoje do restaurante) e manda os preços.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

type Item = { k: string; n: string; b: string; q: number; cat?: string; ref?: number };
type Z = { ok?: number; u?: string; qv?: number; pr?: number; ofp?: number; cf?: number; alt?: { pr?: number }[]; fix?: number };

// Trava de preço (14/12). O fornecedor nunca vê o preço de hoje do restaurante: a conferência é feita aqui.
const L4 = Math.log(4), L5 = Math.log(5), L10 = Math.log(10);
// Página antiga (sem a vírgula automática): "13299" em vez de 132,99. Corrige quando a divisão fica perto do preço de hoje.
function norm(v: Z, x: Item): Z {
  const ref = Number(x.ref) || 0;
  if (!v || v.cf || !(Number(v.pr) > 0) || !(ref > 0)) return v;
  const pr = Number(v.pr), qv = Number(v.qv) || 1, r0 = Math.abs(Math.log(pr / qv / ref));
  if (r0 < L5) return v;
  let bs: { a: number; q: number; r: number } | null = null;
  for (const a of [1, 100]) for (const b of [1, 10, 100]) {
    if (a === 1 && b === 1) continue;
    if (b > 1 && (v.u === x.b || qv < 2)) continue;
    const q = qv / b, r = Math.abs(Math.log(pr / a / q / ref));
    if (!bs || r < bs.r) bs = { a, q, r };
  }
  if (!bs || !((bs.r < L4 && r0 - bs.r >= L10) || r0 - bs.r >= Math.log(50))) return v;
  const a = bs.a, sc = (y?: number) => (Number(y) > 0 && a > 1 && Number(y) / qv / ref > 5 ? Number(y) / a : y);
  return { ...v, pr: pr / a, qv: bs.q, ofp: sc(v.ofp), alt: (v.alt || []).map((o) => ({ ...o, pr: sc(o.pr) })), fix: 1 };
}
const sus = (v: Z, x: Item) => {
  const ref = Number(x.ref) || 0;
  return !!v && v.ok === 1 && Number(v.pr) > 0 && ref > 0 && !v.cf && Math.abs(Math.log(Number(v.pr) / (Number(v.qv) || 1) / ref)) > L4;
};
// Fornecedor com CNPJ (14) ou CPF (11), pedido do Ademar em 15/12 (ex.: verdureiro pessoa física).
const DOC = /^(\d{11}|\d{14})$/;
type Ent = { d?: string; ds?: string[]; p?: string; h1?: string; h2?: string };
type Cot = { id: string; t: string; at: number; lim: number; it: Item[]; ent?: Ent | null; sq?: boolean; prev?: string; rt?: Record<string, string> };

// 22/12: "Cotar em" do cadastro do item (y.cot) ou, sem escolha, o "Compra em". Mesma regra do eCota no index.html.
// A página já aberta do fornecedor (antes de 22/12) só usa a medida com cf > 1; as outras ela ignora.
type EstIt = { id?: unknown; u?: string; uc?: string; cf?: number; cot?: { u?: string; f?: number } | null };
type Medida = { uc: string; cf: number; ex?: number; n?: number; nu?: string };
const EMB = ["pacote", "caixa", "fardo", "bandeja", "peça"];
function medida(y: EstIt): Medida {
  const u = String(y.u || ""), uc = String(y.uc || u), cf = y.uc && Number(y.cf) > 0 ? Number(y.cf) : 1, o = y.cot;
  if (o && o.u && (o.u === u || Number(o.f) > 1)) return { uc: String(o.u), cf: o.u === u ? 1 : Number(o.f), ex: 1 };
  if (uc !== u && cf > 1) return { uc, cf, ex: 1 };
  if (uc !== u && cf < 1 && EMB.includes(u) && !EMB.includes(uc)) return { uc: u, cf: 1, n: +(1 / cf).toFixed(3), nu: uc };
  return { uc: u, cf: 1 };
}

async function achar(sb: ReturnType<typeof createClient>, l: string) {
  const m = /^(\d{14})-([A-Za-z0-9]{1,40})$/.exec(l);
  if (!m) return null;
  const [, cnpj, qid] = m;
  const { data: est } = await sb.from("estado").select("dados").eq("cnpj", cnpj).maybeSingle();
  const cot = ((est?.dados as { cot?: Cot[] })?.cot || []).find((q) => q.id === qid);
  if (!cot) return null;
  const { data: cli } = await sb.from("clientes").select("nome,cidade").eq("cnpj", cnpj).maybeSingle();
  // 21/12 e 22/12: a medida em que o fornecedor informa o preço de cada item do estoque (ex.: fardo com 12 unidades)
  const pk: Record<string, Medida & { u: string }> = {};
  for (const y of ((est?.dados as { est?: { it?: EstIt[] } })?.est?.it || [])) {
    if (y && y.u) pk["e:" + String(y.id)] = { ...medida(y), u: String(y.u) };
  }
  return { cnpj, cot, cli, pk };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  if (req.method === "GET") {
    const sp = new URL(req.url).searchParams;
    const l = sp.get("l") || "";
    const a = await achar(sb, l);
    if (!a) return json({ erro: "Cotação não encontrada." }, 404);
    const { cot, cli } = a;
    // Reenviar para quem cotou (14/12): com o token r, devolve os preços que esse fornecedor mandou na cotação anterior.
    let pre: unknown = undefined;
    const tok = sp.get("r") || "";
    if (/^[A-Za-z0-9]{4,24}$/.test(tok) && cot.rt && DOC.test(String(cot.rt[tok] || ""))) {
      // 15/12: se o fornecedor já respondeu ESTA cotação (ex.: reaberta para ele mudar preços), devolve a resposta dele para editar.
      const { data: cur } = await sb.from("cot_resp").select("dados").eq("cnpj", a.cnpj).eq("cot_id", cot.id)
        .eq("forn_cnpj", cot.rt[tok]).maybeSingle();
      const tem = (cur?.dados as { it?: Record<string, unknown> } | undefined)?.it;
      const { data: pr } = tem && Object.keys(tem).length ? { data: cur } : cot.prev
        ? await sb.from("cot_resp").select("dados").eq("cnpj", a.cnpj).eq("cot_id", cot.prev).eq("forn_cnpj", cot.rt[tok]).maybeSingle()
        : { data: null };
      const d = pr?.dados as { f?: Record<string, unknown>; it?: Record<string, Z>; min?: number; pz?: unknown; bon?: string; obs?: string } | undefined;
      if (d && d.f) {
        const it: Record<string, Z> = {};
        for (const x of cot.it || []) if (d.it && d.it[x.k]) it[x.k] = d.it[x.k];
        pre = { f: d.f, it, min: d.min || 0, pz: d.pz || [], bon: d.bon || "", obs: d.obs || "", cur: !!(tem && Object.keys(tem).length) };
      } else pre = null;
    }
    return json({
      pre,
      cli: { nome: cli?.nome || "", cid: cli?.cidade || "" },
      q: {
        id: cot.id, t: cot.t, at: cot.at, lim: cot.lim, sq: !!cot.sq,
        ent: cot.ent ? { d: cot.ent.d, ds: (cot.ent.ds || []).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(String(x))).slice(0, 2), p: cot.ent.p, h1: cot.ent.h1, h2: cot.ent.h2 } : null,
        it: cot.it.map((x) => {
          const q = a.pk[x.k], p = q && q.u === x.b ? { uc: q.uc, cf: q.cf, ...(q.ex ? { ex: 1 } : {}), ...(q.n ? { n: q.n, nu: q.nu } : {}) } : null;
          return { k: x.k, n: x.n, b: x.b, q: cot.sq ? 0 : x.q, cat: x.cat || "", ...(p ? { pk: p } : {}) };
        }),
      },
    });
  }
  if (req.method === "POST") {
    const raw = await req.text();
    if (raw.length > 200_000) return json({ erro: "Resposta grande demais." }, 413);
    let body: { l?: string; v?: number; r?: { id?: string; f?: { cnpj?: string }; it?: Record<string, Z> } };
    try { body = JSON.parse(raw); } catch { return json({ erro: "Pedido inválido." }, 400); }
    const a = await achar(sb, String(body.l || ""));
    if (!a) return json({ erro: "Cotação não encontrada." }, 404);
    if (!(a.cot.lim > Date.now())) return json({ erro: "O prazo desta cotação acabou." }, 400);
    const r = body.r;
    const forn = String(r?.f?.cnpj || "").replace(/\D/g, "");
    if (!r || !DOC.test(forn)) return json({ erro: "CNPJ ou CPF do fornecedor inválido." }, 400);
    const it = r.it && typeof r.it === "object" ? r.it : {};
    const cf: string[] = [];
    for (const x of a.cot.it || []) {
      const z = it[x.k];
      if (!z) continue;
      if (!body.v) it[x.k] = norm(z, x); // página antiga: corrige sozinho
      if (sus(it[x.k], x)) cf.push(x.k);
    }
    // 15/12 (caso da Praso): entrar de novo nunca apaga o que o fornecedor já mandou.
    // Item que não veio nesta resposta fica como estava; pagamento, mínimo e observação vazios também não apagam os antigos.
    const { data: old } = await sb.from("cot_resp").select("dados").eq("cnpj", a.cnpj).eq("cot_id", a.cot.id).eq("forn_cnpj", forn).maybeSingle();
    const od = old?.dados as { it?: Record<string, Z>; pz?: unknown[]; min?: number; obs?: string; bon?: string; sent?: number } | undefined;
    if (od && od.it) for (const k of Object.keys(od.it)) if (!it[k]) it[k] = od.it[k];
    const rr = r as Record<string, unknown>;
    if (od) {
      if (!(Array.isArray(rr.pz) && rr.pz.length) && Array.isArray(od.pz) && od.pz.length) rr.pz = od.pz;
      if (!Number(rr.min) && Number(od.min)) rr.min = od.min;
      if (!rr.obs && od.obs) rr.obs = od.obs;
      if (!rr.bon && od.bon) rr.bon = od.bon;
      if (!rr.sent && od.sent) rr.sent = od.sent;
    }
    r.it = it;
    const { error } = await sb.from("cot_resp").upsert(
      { cnpj: a.cnpj, cot_id: a.cot.id, forn_cnpj: forn, dados: r, atualizado_em: new Date().toISOString() },
      { onConflict: "cnpj,cot_id,forn_cnpj" },
    );
    if (error) return json({ erro: "Não foi possível salvar. Tente de novo." }, 500);
    return json({ ok: true, cf });
  }
  return json({ erro: "Método não permitido." }, 405);
});
