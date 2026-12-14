// Google Agenda do consultor (aba Agenda do Backstage).
// Cada encontro salvo vira um evento na agenda do Google do consultor. Encontro online ganha
// a sala do Google Meet sozinho; presencial leva o endereço no campo "local".
// Segredos: GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET (projeto do Google Cloud, tela de consentimento
// com o escopo calendar.events). URI de redirecionamento autorizada: <SUPABASE_URL>/functions/v1/gagenda
// verify_jwt false: o GET é a volta do Google (sem login). Os POST conferem o consultor pelo JWT.
// Ações (POST):
//   {acao:'status'}    se as chaves existem e se a conta do Google está ligada
//   {acao:'url', volta} endereço do Google para ligar a conta (volta = origem do portal)
//   {acao:'salvar', ev:{id?, titulo, d:'AAAA-MM-DD', h:'HH:MM', dur, modo, local, desc}} cria ou atualiza
//   {acao:'apagar', id}
//   {acao:'desligar'}
//   {acao:'meet', cnpj?}  agendador a cada 15 min (header x-c79-cron) ou o consultor: relatório pós-reunião (meet.ts)
//   {acao:'manual', cnpj, d, h, texto}  relatório a partir de uma transcrição colada
import { createClient } from "npm:@supabase/supabase-js@2";
import { autoArtefatos, ciclo as meetCiclo, manual as meetManual } from "./meet.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-c79-cron",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const TZ = "America/Fortaleza";
const ESCOPO = ["calendar.events", "meetings.space.readonly", "meetings.space.settings", "drive"].map((x) => "https://www.googleapis.com/auth/" + x).join(" ") + " openid email";
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const env = (k: string) => Deno.env.get(k) || "";
const temChaves = () => !!(env("GOOGLE_CLIENT_ID") && env("GOOGLE_CLIENT_SECRET"));
const redir = () => env("SUPABASE_URL") + "/functions/v1/gagenda";
const origemOk = (o: string) => /^https:\/\/([a-z0-9-]+\.)*(vercel\.app|[a-z0-9-]*codigo79[a-z0-9.-]*)$/i.test(o) || /^http:\/\/localhost(:\d+)?$/.test(o);
type Sb = ReturnType<typeof createClient>;

const b64u = (u: Uint8Array) => btoa(String.fromCharCode(...u)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function assina(txt: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(env("GOOGLE_CLIENT_SECRET")), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64u(new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(txt))));
}

async function tokenAcesso(sb: Sb) {
  const { data } = await sb.from("google_agenda").select("refresh_token,calendar_id").eq("k", "consultor").maybeSingle();
  if (!data?.refresh_token) throw new Error("desligado");
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: env("GOOGLE_CLIENT_ID"), client_secret: env("GOOGLE_CLIENT_SECRET"), refresh_token: data.refresh_token, grant_type: "refresh_token" }),
  });
  const j = await r.json();
  if (!r.ok) {
    if (j.error === "invalid_grant") { await sb.from("google_agenda").delete().eq("k", "consultor"); throw new Error("desligado"); }
    throw new Error("Google " + r.status + ": " + (j.error_description || j.error || ""));
  }
  return { at: j.access_token as string, cal: encodeURIComponent(data.calendar_id || "primary") };
}

const fimDe = (d: string, h: string, dur: number) => {
  const [y, m, dd] = d.split("-").map(Number), [hh, mm] = h.split(":").map(Number);
  const t = new Date(Date.UTC(y, m - 1, dd, hh, mm + dur));
  const p = (n: number) => String(n).padStart(2, "0");
  return `${t.getUTCFullYear()}-${p(t.getUTCMonth() + 1)}-${p(t.getUTCDate())}T${p(t.getUTCHours())}:${p(t.getUTCMinutes())}:00`;
};

async function salvar(sb: Sb, ev: any) {
  if (!ev || !/^\d{4}-\d{2}-\d{2}$/.test(ev.d || "") || !/^\d{2}:\d{2}$/.test(ev.h || "")) return { ok: false, erro: "dados do encontro" };
  const { at, cal } = await tokenAcesso(sb);
  const dur = Math.min(480, Math.max(15, +ev.dur || 60));
  const online = ev.modo !== "presencial";
  const linkProprio = online && /^https?:\/\//i.test(ev.local || "") && !/meet\.google\.com/i.test(ev.local || "");
  const corpo: any = {
    summary: String(ev.titulo || "Encontro Código 79").slice(0, 200),
    description: String(ev.desc || "").slice(0, 4000),
    location: online ? (linkProprio ? ev.local : "") : String(ev.local || "").slice(0, 500),
    start: { dateTime: `${ev.d}T${ev.h}:00`, timeZone: TZ },
    end: { dateTime: fimDe(ev.d, ev.h, dur), timeZone: TZ },
    reminders: { useDefault: true },
  };
  const H = { Authorization: "Bearer " + at, "Content-Type": "application/json" };
  const base = `https://www.googleapis.com/calendar/v3/calendars/${cal}/events`;
  let atual: any = null;
  if (ev.id) {
    const r = await fetch(`${base}/${encodeURIComponent(ev.id)}`, { headers: H });
    if (r.ok) { atual = await r.json(); if (atual.status === "cancelled") atual = null; }
  }
  // sala do Meet: pede uma nova só quando é online, sem link próprio e o evento ainda não tem
  if (online && !linkProprio && !atual?.hangoutLink) corpo.conferenceData = { createRequest: { requestId: crypto.randomUUID(), conferenceSolutionKey: { type: "hangoutsMeet" } } };
  if (!online || linkProprio) corpo.conferenceData = null;
  const r = atual
    ? await fetch(`${base}/${encodeURIComponent(atual.id)}?conferenceDataVersion=1`, { method: "PATCH", headers: H, body: JSON.stringify(corpo) })
    : await fetch(`${base}?conferenceDataVersion=1`, { method: "POST", headers: H, body: JSON.stringify(corpo) });
  const j = await r.json();
  if (!r.ok) return { ok: false, erro: "Google " + r.status + ": " + (j.error?.message || "") };
  // online com Meet do Google: liga gravação e transcrição automáticas para o relatório pós-reunião
  let auto = "";
  if (j.conferenceData?.conferenceId && j.hangoutLink && !(atual?.hangoutLink)) auto = await autoArtefatos(at, j.conferenceData.conferenceId);
  return { ok: true, id: j.id, meet: j.hangoutLink || "", link: j.htmlLink || "", auto };
}

async function voltaGoogle(sb: Sb, u: URL) {
  const st = u.searchParams.get("state") || "", code = u.searchParams.get("code") || "";
  const [dado, sig] = st.split(".");
  let volta = "";
  try { const o = JSON.parse(atob(dado.replace(/-/g, "+").replace(/_/g, "/"))); if (origemOk(o.o) && Date.now() - o.t < 15 * 60e3) volta = o.o; } catch { /* inválido */ }
  const vai = (r: string) => new Response(null, { status: 302, headers: { Location: (volta || "https://portalcodigo79.com.br") + "/?google=" + r + "#agendac" } });
  if (!volta || !sig || sig !== await assina(dado)) return vai("erro");
  if (!code) return vai(u.searchParams.get("error") === "access_denied" ? "negado" : "erro");
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: env("GOOGLE_CLIENT_ID"), client_secret: env("GOOGLE_CLIENT_SECRET"), redirect_uri: redir(), grant_type: "authorization_code" }),
  });
  const j = await r.json();
  if (!r.ok || !j.refresh_token) return vai("erro");
  let email = "";
  try { email = JSON.parse(atob(j.id_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).email || ""; } catch { /* sem e-mail */ }
  await sb.from("google_agenda").upsert({ k: "consultor", email, refresh_token: j.refresh_token, calendar_id: "primary", ligado_em: new Date().toISOString() });
  return vai("ok");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = env("SUPABASE_URL");
  const sb = createClient(url, env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
  if (req.method === "GET") {
    if (!temChaves()) return json({ erro: "sem chaves" }, 503);
    return voltaGoogle(sb, new URL(req.url));
  }
  if (req.method !== "POST") return json({ erro: "use POST" }, 405);
  const auth = req.headers.get("Authorization") || "";
  const cron = req.headers.get("x-c79-cron");
  let ok = false;
  if (cron) {
    const { data } = await sb.rpc("wa_cron_ok", { p: cron });
    if (!data) return json({ erro: "sem acesso" }, 401);
    if (!temChaves()) return json({ ok: false, msg: "sem chaves" });
    try { const { at, cal } = await tokenAcesso(sb); return json(await meetCiclo(sb, at, cal)); }
    catch (e) { const m = String((e as Error).message || e); return json({ ok: false, msg: m }, m === "desligado" ? 200 : 500); }
  }
  if (auth) {
    const us = createClient(url, env("SUPABASE_ANON_KEY"), { auth: { persistSession: false }, global: { headers: { Authorization: auth } } });
    const { data } = await us.rpc("eh_consultor");
    ok = !!data;
  }
  if (!ok) return json({ erro: "sem acesso" }, 401);
  let body: any = {};
  try { body = await req.json(); } catch { /* vazio */ }
  const acao = body.acao || "status";
  try {
    if (acao === "status") {
      const { data } = await sb.from("google_agenda").select("email,ligado_em").eq("k", "consultor").maybeSingle();
      return json({ ok: true, chaves: temChaves(), ligado: !!data, email: data?.email || "" });
    }
    if (acao === "manual") {
      const pdf = typeof body.pdf === "string" && body.pdf.length > 100 ? body.pdf : "";
      if (pdf.length > 11_000_000) return json({ ok: false, erro: "O PDF passa de 8 MB." });
      if (!/^\d{14}$/.test(body.cnpj || "") || !/^\d{4}-\d{2}-\d{2}$/.test(body.d || "") || (!pdf && String(body.texto || "").trim().length < 200)) return json({ ok: false, erro: "Suba o PDF do Plaud ou cole a transcrição (pelo menos alguns parágrafos)." });
      const { data: cd } = await sb.from("consultor_dados").select("dados").eq("k", "cons").maybeSingle();
      return json(await meetManual(sb, body.cnpj, body.d, String(body.h || ""), String(body.texto || "").slice(0, 400000), cd?.dados || {}, pdf || undefined));
    }
    if (!temChaves()) return json({ ok: false, msg: "sem chaves" });
    if (acao === "url") {
      const volta = String(body.volta || "");
      if (!origemOk(volta)) return json({ ok: false, erro: "origem" }, 400);
      const dado = b64u(new TextEncoder().encode(JSON.stringify({ o: volta, t: Date.now() })));
      const p = new URLSearchParams({ client_id: env("GOOGLE_CLIENT_ID"), redirect_uri: redir(), response_type: "code", scope: ESCOPO, access_type: "offline", prompt: "consent", include_granted_scopes: "true", state: dado + "." + await assina(dado) });
      return json({ ok: true, url: "https://accounts.google.com/o/oauth2/v2/auth?" + p });
    }
    if (acao === "salvar") return json(await salvar(sb, body.ev));
    if (acao === "meet") { const { at, cal } = await tokenAcesso(sb); return json(await meetCiclo(sb, at, cal, body.cnpj || undefined)); }
    if (acao === "apagar") {
      if (!body.id) return json({ ok: true });
      const { at, cal } = await tokenAcesso(sb);
      const r = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${cal}/events/${encodeURIComponent(body.id)}`, { method: "DELETE", headers: { Authorization: "Bearer " + at } });
      return json({ ok: r.ok || r.status === 404 || r.status === 410 });
    }
    if (acao === "desligar") {
      const { data } = await sb.from("google_agenda").select("refresh_token").eq("k", "consultor").maybeSingle();
      if (data?.refresh_token) await fetch("https://oauth2.googleapis.com/revoke?token=" + encodeURIComponent(data.refresh_token), { method: "POST" }).catch(() => {});
      await sb.from("google_agenda").delete().eq("k", "consultor");
      return json({ ok: true });
    }
    return json({ ok: false, erro: "ação" }, 400);
  } catch (e) {
    const m = String((e as Error).message || e);
    if (m === "desligado") return json({ ok: false, msg: "desligado" });
    if (m === "sem-ia") return json({ ok: false, msg: "sem-ia", erro: "Falta a chave da IA (ANTHROPIC_API_KEY) no Supabase." });
    return json({ ok: false, erro: m }, 500);
  }
});
