// Páginas externas da Código 79 (links da bio, venda da mentoria, evento, loja de materiais) -> Backstage.
// POST público (sem login): { pagina, tipo: 'lead' | 'visita' | 'clique' | 'whats', ... }.
// Leads vão para site_leads; visitas e cliques para site_eventos. Limite por IP para evitar abuso.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const PAGS = ["links", "mentoria", "evento", "loja"];
const t = (v: unknown, n: number) => { const s = String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim(); return s ? s.slice(0, n) : null; };

async function sha(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Método não permitido." }, 405);
  const raw = await req.text();
  if (raw.length > 8000) return json({ erro: "Pedido grande demais." }, 413);
  let b: Record<string, unknown>;
  try { b = JSON.parse(raw); } catch { return json({ erro: "Pedido inválido." }, 400); }
  const pagina = String(b.pagina || "");
  if (!PAGS.includes(pagina)) return json({ erro: "Página desconhecida." }, 400);
  const tipo = String(b.tipo || "lead");
  if (b.site) return json({ ok: true }); // campo isca: robô preencheu
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "?";
  const ip_h = await sha("c79:" + ip);
  const origem = t(b.origem, 120);

  if (tipo === "lead") {
    const desde = new Date(Date.now() - 3600_000).toISOString();
    const { count } = await sb.from("site_leads").select("id", { count: "exact", head: true }).eq("ip_h", ip_h).gte("criado_em", desde);
    if ((count || 0) >= 8) return json({ erro: "Recebemos muitos cadastros daqui. Tente mais tarde, por favor." }, 429);
    const whats = String(b.whats || "").replace(/\D/g, "").slice(0, 15) || null;
    const email = t(b.email, 120);
    const nome = t(b.nome, 80);
    if (!nome || (!whats && !email)) return json({ erro: "Deixe seu nome e um WhatsApp ou e-mail." }, 400);
    if (whats && (whats.length < 10)) return json({ erro: "Confira o número do WhatsApp com DDD." }, 400);
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ erro: "Confira o e-mail." }, 400);
    const { error } = await sb.from("site_leads").insert({
      pagina, nome, whats, email, cidade: t(b.cidade, 80), restaurante: t(b.restaurante, 100),
      interesse: t(b.interesse, 120), msg: t(b.msg, 1000), origem, ip_h,
    });
    if (error) return json({ erro: "Não deu para enviar agora. Tente de novo, por favor." }, 500);
    await sb.from("site_eventos").insert({ pagina, tipo: "form", alvo: t(b.interesse, 80), origem, sessao: t(b.sessao, 40), ip_h });
    return json({ ok: true });
  }

  if (!["visita", "clique", "whats"].includes(tipo)) return json({ erro: "Tipo desconhecido." }, 400);
  const desde = new Date(Date.now() - 60_000).toISOString();
  const { count } = await sb.from("site_eventos").select("id", { count: "exact", head: true }).eq("ip_h", ip_h).gte("criado_em", desde);
  if ((count || 0) >= 40) return json({ ok: true, ignorado: true });
  await sb.from("site_eventos").insert({ pagina, tipo, alvo: t(b.alvo, 120), origem, sessao: t(b.sessao, 40), ip_h });
  return json({ ok: true });
});
