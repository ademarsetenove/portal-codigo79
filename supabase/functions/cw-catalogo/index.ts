// Cardápio de cada loja no Cardápio Web (GET /api/partner/v1/catalog), com as categorias.
// Usado em Fichas > "Montar pelo cardápio": o dono escolhe a loja e as categorias. Pedido do Ademar em 12/12.
// A chave da loja principal da Sete Nove fica no segredo CARDAPIOWEB_API_KEY; as outras, no Vault (cw_fontes).
import { createClient } from "npm:@supabase/supabase-js@2";

const SETE = "59139633000128";
const BASE = "https://integracao.cardapioweb.com/api/partner/v1";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "método" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!;
  const sbU = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
  });
  const { data: u } = await sbU.auth.getUser();
  if (!u?.user) return json({ erro: "login" }, 401);
  const adm = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: pf } = await adm.from("perfis").select("cnpj").eq("user_id", u.user.id).eq("ativo", true).in("papel", ["dono", "gerente"]).limit(1).maybeSingle();
  if (!pf?.cnpj) return json({ erro: "login" }, 401);
  let body: { loja?: string };
  try { body = await req.json(); } catch { body = {}; }
  // fontes desta conta
  const F: { loja: string; key: string }[] = [];
  if (pf.cnpj === SETE && Deno.env.get("CARDAPIOWEB_API_KEY")) F.push({ loja: "p", key: Deno.env.get("CARDAPIOWEB_API_KEY")! });
  const { data: outras } = await adm.rpc("cw_fontes");
  // deno-lint-ignore no-explicit-any
  (outras || []).forEach((o: any) => { if (o.cnpj === pf.cnpj && o.chave) F.push({ loja: o.loja, key: o.chave }); });
  if (!body.loja) return json({ lojas: F.map((f) => f.loja) });
  const f = F.find((x) => x.loja === body.loja);
  if (!f) return json({ erro: "loja" }, 404);
  const r = await fetch(`${BASE}/catalog`, { headers: { "X-API-KEY": f.key.trim(), Accept: "application/json" } });
  if (r.status === 429) return json({ erro: "espera" }, 429);
  if (!r.ok) return json({ erro: "cw", status: r.status }, 502);
  // deno-lint-ignore no-explicit-any
  const d: any = await r.json();
  // deno-lint-ignore no-explicit-any
  const cats = (d.categories || []).map((c: any) => ({
    id: String(c.id), n: c.name || "", st: c.status, i: c.index,
    // deno-lint-ignore no-explicit-any
    it: (c.items || []).map((x: any) => ({
      id: String(x.id), n: x.name || "", p: Number(x.price) || 0, k: x.kind === "combo" ? "combo" : "item", st: x.status,
      ops: (x.option_groups || []).length,
    })),
  }));
  return json({ loja: f.loja, cats });
});
