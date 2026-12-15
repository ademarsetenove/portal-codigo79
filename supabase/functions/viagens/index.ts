// Vigias de passagem do consultor (aba Viagens do Backstage).
// Fonte: ator alom/google-flights-scraper da Apify, modo "calendar" (preço mais barato de cada dia de ida).
// Segredo: APIFY_TOKEN. Limite do mês: APIFY_LIMITE_USD (padrão 4; US$ 1 fica para a aba Concorrentes) e no máximo US$ 0,05 por busca.
// Ações (POST):
//   {acao:'ciclo'}   agendador 2x por dia (header x-c79-cron): lê os vigias e dispara uma busca por rota.
//   {acao:'coletar'} agendador a cada 10 min: junta o resultado das buscas que terminaram.
//   {acao:'buscar'}  o consultor logado pede uma busca agora (ciclo + coletar depois).
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-c79-cron",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const CAPS = ["AJU","BEL","CNF","BVB","BSB","CGR","CGB","CWB","FLN","FOR","GYN","JPA","MCP","MCZ","MAO","NAT","PMW","POA","PVH","REC","RBR","RIO","SSA","SLZ","SAO","THE","VIX"];
const ATOR = "alom~google-flights-scraper";
const USD_POR_DATA = 0.0002; // US$ 0,20 por 1.000 datas no plano grátis
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const isoD = (d: Date) => d.toISOString().slice(0, 10);
const addD = (s: string, n: number) => { const d = new Date(s + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return isoD(d); };
const hojeFor = () => isoD(new Date(Date.now() - 3 * 3600e3));
type Sb = ReturnType<typeof createClient>;

async function apify(path: string, init: RequestInit = {}) {
  const tk = Deno.env.get("APIFY_TOKEN");
  if (!tk) throw new Error("sem-chave");
  const r = await fetch("https://api.apify.com/v2" + path, { ...init, headers: { Authorization: "Bearer " + tk, "Content-Type": "application/json", ...(init.headers || {}) } });
  const t = await r.text();
  if (!r.ok) throw new Error(`Apify ${r.status}: ${t.slice(0, 200)}`);
  return t ? JSON.parse(t) : null;
}

async function status(sb: Sb, msg: string, extra: Record<string, unknown> = {}) {
  await sb.from("viagem_sync").upsert({ k: "vigias", msg, ...extra });
}

async function ciclo(sb: Sb) {
  if (!Deno.env.get("APIFY_TOKEN")) { await status(sb, "Esperando a chave da Apify"); return { ok: false, msg: "sem chave" }; }
  const { data: cd } = await sb.from("consultor_dados").select("dados").eq("k", "cons").maybeSingle();
  const via = (cd?.dados as any)?.via || {};
  const base: string = via.base || "CPV,JPA,REC";
  const bases = base.split(",");
  const hoje = hojeFor(), amanha = addD(hoje, 1);
  // junta os vigias ativos por destino e duração, com a janela de ida somada
  const G = new Map<string, { dst: string; dur: number; de: string; ate: string }>();
  for (const v of (via.vig || [])) {
    if (v.off) continue;
    const dsts: string[] = v.todas ? CAPS.filter((k) => !bases.includes(k)) : (v.dst || []);
    const dur = Math.max(0, +v.dur || 0);
    let de = v.de && v.de > amanha ? v.de : amanha;
    let ate = v.ate && v.ate >= de ? v.ate : addD(de, 59);
    if (ate > addD(de, 89)) ate = addD(de, 89);
    for (const d of dsts) {
      if (!CAPS.includes(d) || bases.includes(d)) continue;
      const k = d + "|" + dur, g = G.get(k);
      if (!g) G.set(k, { dst: d, dur, de, ate });
      else { if (de < g.de) g.de = de; if (ate > g.ate) g.ate = ate; }
    }
  }
  if (!G.size) { await status(sb, "Nenhum vigia ativo", { ultima_em: new Date().toISOString() }); return { ok: true, rotas: 0 }; }
  // limite do mês
  const mes = hoje.slice(0, 7);
  const { data: s } = await sb.from("viagem_sync").select("mes,datas_mes").eq("k", "vigias").maybeSingle();
  let usadas = s?.mes === mes ? (s?.datas_mes || 0) : 0;
  const lim = Math.floor((+(Deno.env.get("APIFY_LIMITE_USD") || 4)) / USD_POR_DATA);
  let n = 0, pulou = 0, erro = "";
  for (const g of G.values()) {
    const dias = Math.min(90, Math.round((Date.parse(g.ate) - Date.parse(g.de)) / 864e5) + 1);
    if (usadas + dias > lim) { pulou++; continue; }
    const input: Record<string, unknown> = {
      mode: "calendar", origin: base, destination: g.dst, departureDate: g.de, calendarDays: dias,
      adults: 1, cabinClass: "economy", currency: "BRL", country: "BR", language: "pt",
    };
    if (g.dur > 0) input.returnDate = addD(g.de, g.dur);
    try {
      const r = await apify(`/acts/${ATOR}/runs?maxTotalChargeUsd=0.05`, { method: "POST", body: JSON.stringify(input) });
      const id = r?.data?.id;
      if (!id) throw new Error("sem id");
      await sb.from("viagem_runs").insert({ run_id: id, origem: base, dst: g.dst, dur: g.dur, ida_de: g.de, dias });
      usadas += dias; n++;
    } catch (e) { erro = String((e as Error).message || e); }
  }
  const msg = erro ? `Erro ao buscar: ${erro}` : pulou ? `Buscando ${n} rotas. ${pulou} ficaram para o mês que vem (limite de US$ ${Deno.env.get("APIFY_LIMITE_USD") || 4}).` : `Buscando ${n} rota${n !== 1 ? "s" : ""}`;
  await status(sb, msg, { mes, datas_mes: usadas, ultima_em: new Date().toISOString() });
  return { ok: !erro, rotas: n, pulou, erro };
}

async function coletar(sb: Sb) {
  const { data: R } = await sb.from("viagem_runs").select("*").eq("status", "rodando").order("iniciado_em").limit(40);
  let feitos = 0, linhas = 0;
  for (const r of R || []) {
    try {
      const run = (await apify(`/actor-runs/${r.run_id}`))?.data;
      const st = run?.status;
      if (st === "READY" || st === "RUNNING") {
        if (Date.now() - Date.parse(r.iniciado_em) > 3 * 3600e3) await sb.from("viagem_runs").update({ status: "erro", msg: "demorou demais" }).eq("run_id", r.run_id);
        continue;
      }
      if (st !== "SUCCEEDED") { await sb.from("viagem_runs").update({ status: "erro", msg: st }).eq("run_id", r.run_id); continue; }
      const items = await apify(`/datasets/${run.defaultDatasetId}/items?clean=true&limit=400`);
      const rows = (items || []).filter((x: any) => x && x.departureDate && +x.price > 0).map((x: any) => ({
        origem: r.origem, dst: r.dst, dur: r.dur, ida: String(x.departureDate).slice(0, 10),
        volta: x.returnDate ? String(x.returnDate).slice(0, 10) : null, preco: +x.price,
        url: x.googleFlightsUrl || null, atualizado_em: new Date().toISOString(),
      }));
      if (rows.length) { const { error } = await sb.from("viagem_precos").upsert(rows); if (error) throw error; }
      await sb.from("viagem_runs").update({ status: "ok", msg: rows.length + " datas" }).eq("run_id", r.run_id);
      feitos++; linhas += rows.length;
    } catch (e) {
      await sb.from("viagem_runs").update({ status: "erro", msg: String((e as Error).message || e).slice(0, 300) }).eq("run_id", r.run_id);
    }
  }
  // limpa datas que já passaram e buscas antigas
  await sb.from("viagem_precos").delete().lt("ida", hojeFor());
  await sb.from("viagem_runs").delete().lt("iniciado_em", new Date(Date.now() - 7 * 864e5).toISOString());
  if (feitos) await status(sb, `Preços atualizados (${linhas} datas)`, { ultima_em: new Date().toISOString() });
  return { ok: true, feitos, linhas, pendentes: (R || []).length - feitos };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erro: "use POST" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!;
  const sb = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  let body: any = {};
  try { body = await req.json(); } catch { /* vazio */ }
  const acao = body.acao || "coletar";
  const cron = req.headers.get("x-c79-cron");
  let ok = false;
  if (cron) { const { data } = await sb.rpc("wa_cron_ok", { p: cron }); ok = !!data; }
  else {
    const auth = req.headers.get("Authorization") || "";
    if (auth) {
      const us = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false }, global: { headers: { Authorization: auth } } });
      const { data } = await us.rpc("eh_consultor");
      ok = !!data;
    }
  }
  if (!ok) return json({ erro: "sem acesso" }, 401);
  try {
    if (acao === "ciclo" || acao === "buscar") {
      const { data: rod } = await sb.from("viagem_runs").select("run_id").eq("status", "rodando").limit(1);
      if (acao === "buscar" && rod && rod.length) return json({ ok: true, msg: "Já estou buscando" });
      return json(await ciclo(sb));
    }
    return json(await coletar(sb));
  } catch (e) {
    const m = String((e as Error).message || e);
    if (m === "sem-chave") { await status(sb, "Esperando a chave da Apify"); return json({ ok: false, msg: "sem chave" }); }
    return json({ ok: false, erro: m }, 500);
  }
});
