// Entregas pela Agilizone (API de Consumo de Pedidos v3, somente leitura).
// Documentação: https://docs.agilizone.com/consumo
// - Cada loja conecta a própria credencial (Client ID + Client Secret). O segredo fica no Vault (agz_conectar);
//   aqui ele é lido por agz_fontes, que só o service_role chama.
// - OAuth Client Credentials: POST /auth/token → Bearer (24 h). Guardamos o token em agz_tok (só o servidor).
// - Limites: 120 req/min por token (GET), 10/min no /auth/token. Pedidos: janela de ~3 meses; pageSize máx. 100.
// - Ações:
//   ciclo   → agendador (header x-c79-cron): lê todas as contas ativas.
//   testar  → dono (JWT): pega o token, lista as lojas e os escopos e já faz uma rodada.
//   sync    → dono ou gerente (JWT): rodada só da própria loja (no máx. 1 por minuto, salvo forcar).
// Deploy com verify_jwt false (a autenticação é feita aqui).
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const BASE = { prod: "https://api.agilizone.com/agilizone/v3", teste: "https://api.test.agilizone.com/agilizone/v3" } as const;
const ESC = ["ORDER_FEE_AND_VALUES", "HISTORY"]; // custo NÃO vem da Agilizone (vale o lançamento da empresa de motoboys)

class AgzErro extends Error {
  constructor(public tipo: "auth" | "limite" | "fora" | "outro", msg: string) { super(msg); }
}

// deno-lint-ignore no-explicit-any
type Sb = any;
type Fonte = { cnpj: string; client_id: string; secret: string; amb: "prod" | "teste"; sync_em: string | null; pagina: number; carga_ok: boolean };

async function token(sb: Sb, f: Fonte, novo = false): Promise<string> {
  if (!novo) {
    const { data } = await sb.from("agz_tok").select("tok,exp").eq("cnpj", f.cnpj).maybeSingle();
    if (data && new Date(data.exp).getTime() > Date.now() + 10 * 60e3) return data.tok;
  }
  const r = await fetch(BASE[f.amb] + "/auth/token", {
    method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ clientId: f.client_id, clientSecret: f.secret }),
  });
  if (r.status === 401 || r.status === 400) throw new AgzErro("auth", "A Agilizone recusou o Client ID ou o Client Secret. Confira os dois ou peça uma credencial nova à Agilizone.");
  if (r.status === 429) throw new AgzErro("limite", "Muitas tentativas de entrar na Agilizone. Tenta de novo em 1 minuto.");
  if (!r.ok) throw new AgzErro("fora", `A Agilizone não respondeu agora (erro ${r.status}). O portal tenta de novo sozinho.`);
  const j = await r.json();
  const tok = String(j.access_token || "");
  if (!tok) throw new AgzErro("fora", "A Agilizone não devolveu o acesso. O portal tenta de novo sozinho.");
  const exp = new Date(Date.now() + (Number(j.expires_in) || 86400) * 1000).toISOString();
  await sb.from("agz_tok").upsert({ cnpj: f.cnpj, tok, exp });
  return tok;
}

function cliente(sb: Sb, f: Fonte) {
  let tok = "";
  let n = 0;
  return {
    get n() { return n; },
    async get(path: string) {
      if (!tok) tok = await token(sb, f);
      for (let t = 0; t < 4; t++) {
        n++;
        const r = await fetch(BASE[f.amb] + path, { headers: { Authorization: "Bearer " + tok, Accept: "application/json" } });
        if (r.status === 401) { if (t === 0) { tok = await token(sb, f, true); continue; } throw new AgzErro("auth", "A Agilizone não aceitou mais a credencial (venceu ou foi revogada). Conecte de novo em Integrações."); }
        if (r.status === 429 || r.status === 503) {
          const ra = Math.min(20, Number(r.headers.get("Retry-After")) || 5);
          if (t < 3) { await sleep(ra * 1000); continue; }
          throw new AgzErro(r.status === 429 ? "limite" : "fora", r.status === 429 ? "Limite de leituras da Agilizone. Continua na próxima rodada." : "A Agilizone está instável agora. O portal tenta de novo sozinho.");
        }
        if (r.status === 404) return null;
        if (!r.ok) throw new AgzErro("fora", `A Agilizone respondeu com erro ${r.status}. O portal tenta de novo sozinho.`);
        return await r.json();
      }
      throw new AgzErro("fora", "A Agilizone não respondeu. O portal tenta de novo sozinho.");
    },
  };
}

// deno-lint-ignore no-explicit-any
function linha(o: any) {
  const ad = o.deliveryAddress || {};
  const co = ad.coordinates || {};
  const dd = o.deliveryDetails || {};
  const n = (v: unknown) => (v == null || v === "" || !isFinite(Number(v)) ? null : Number(v));
  return {
    id: String(o.id),
    loja_id: o.store?.id != null ? String(o.store.id) : null,
    loja_nome: o.store?.name ?? null,
    numero: o.orderDisplayNumber != null ? String(o.orderDisplayNumber) : null,
    status: o.status ?? null,
    tipo: o.orderType ?? null,
    origem: o.sourcePlatform || o.originPlatform || null,
    criado_em: o.createdAt ?? null,
    motoboy_id: o.deliveryman?.id ?? null,
    motoboy_nome: o.deliveryman?.name ?? null,
    empresa: o.deliveryCompany ?? null,
    bairro: ad.district || dd.selectedNeighborhood || null,
    lat: n(co.lat), lng: n(co.lng),
    dist_m: n(dd.calculatedDistance),
    taxa_cliente: n(o.deliveryFee),
    custo_motoboy: n(o.deliverymanFee),
    total: n(o.total),
  };
}

// horários pelo histórico de status (escopo HISTORY), lendo o detalhe do pedido
// deno-lint-ignore no-explicit-any
function horarios(o: any) {
  const H = Array.isArray(o.statusHistory) ? o.statusHistory : null;
  if (!H) return null;
  // deno-lint-ignore no-explicit-any
  const pri = (s: string[]) => { const x = H.filter((h: any) => s.includes(h.status) && h.at).map((h: any) => h.at).sort(); return x[0] || null; };
  return {
    atribuido_em: pri(["ASSIGNED", "ACCEPTED"]),
    coletado_em: pri(["COLLECTED"]),
    entregue_em: pri(["COMPLETED"]),
    cancelado_em: pri(["CANCELED"]),
  };
}

const iso = (d: Date) => d.toISOString();
function iniMesPassado() {
  const loc = new Date(Date.now() - 3 * 3600e3);
  return new Date(Date.UTC(loc.getUTCFullYear(), loc.getUTCMonth() - 1, 1, 3, 0, 0));
}

async function rodada(sb: Sb, f: Fonte, orc = 100) {
  const C = cliente(sb, f);
  const agora = new Date();
  let msg = "";
  try {
    // 1) pedidos das últimas 14 h (os que ainda estão andando mudam de status): até 5 páginas de 100
    const desde = new Date(agora.getTime() - 14 * 3600e3);
    for (let p = 1; p <= 5; p++) {
      const j = await C.get(`/orders?from=${encodeURIComponent(iso(desde))}&to=${encodeURIComponent(iso(agora))}&page=${p}&pageSize=100`);
      const L = (j?.data || []).map(linha);
      if (L.length) { const { error } = await sb.rpc("agz_gravar", { p_cnpj: f.cnpj, p_rows: L, p_aprox: true }); if (error) throw new AgzErro("outro", "Erro ao gravar as entregas: " + error.message); }
      if (!j || p * 100 >= (j.total || 0)) break;
    }
    // 2) carga do histórico (dia 1 do mês passado até 14 h atrás), 5 páginas por rodada, de onde parou
    let pagina = f.pagina || 1, carga = f.carga_ok;
    if (!carga) {
      const ini = iniMesPassado();
      for (let k = 0; k < 5 && C.n < orc - 45; k++) {
        const j = await C.get(`/orders?from=${encodeURIComponent(iso(ini))}&to=${encodeURIComponent(iso(desde))}&page=${pagina}&pageSize=100`);
        const L = (j?.data || []).map(linha);
        if (L.length) { const { error } = await sb.rpc("agz_gravar", { p_cnpj: f.cnpj, p_rows: L, p_aprox: false }); if (error) throw new AgzErro("outro", "Erro ao gravar as entregas: " + error.message); }
        if (!j || pagina * 100 >= (j.total || 0)) { carga = true; pagina = 1; break; }
        pagina++;
      }
    }
    // 3) horários de verdade (saída e entrega) pelo histórico de cada entrega terminada, aos poucos
    const { data: falta } = await sb.from("agz_pedidos").select("id").eq("cnpj", f.cnpj).eq("hist", false).eq("tipo", "DELIVERY")
      .in("status", ["COMPLETED", "CANCELED", "COLLECTED", "PENDING_PAYMENT"]).order("criado_em", { ascending: false }).limit(Math.max(0, orc - C.n - 2));
    let semHist = false;
    for (const r of falta || []) {
      if (C.n >= orc - 2) break;
      const o = await C.get(`/orders/${encodeURIComponent(r.id)}`);
      if (!o) { await sb.from("agz_pedidos").update({ hist: true }).eq("cnpj", f.cnpj).eq("id", r.id); continue; }
      const h = horarios(o);
      if (!h) { semHist = true; await sb.from("agz_pedidos").update({ hist: true }).eq("cnpj", f.cnpj).eq("id", r.id); continue; }
      const up: Record<string, unknown> = { hist: true, aprox: false };
      for (const [k, v] of Object.entries(h)) if (v) up[k] = v;
      await sb.from("agz_pedidos").update(up).eq("cnpj", f.cnpj).eq("id", r.id);
    }
    if (semHist) msg = "Sem o histórico de status: os tempos são aproximados. Peça à Agilizone o escopo HISTORY.";
    await sb.from("agz_conta").update({ ok: true, msg: msg || (carga ? "Tudo certo" : "Carregando o histórico..."), sync_em: new Date().toISOString(), pagina, carga_ok: carga }).eq("cnpj", f.cnpj);
    return { ok: true, leituras: C.n, msg };
  } catch (e) {
    const er = e as AgzErro;
    // limite e instabilidade não derrubam a conexão: a próxima rodada continua
    await sb.from("agz_conta").update({ ok: er.tipo === "limite", msg: er.message || "Erro ao ler a Agilizone" }).eq("cnpj", f.cnpj);
    return { ok: false, tipo: er.tipo || "outro", msg: er.message, leituras: C.n };
  }
}

async function lojas(sb: Sb, f: Fonte) {
  const C = cliente(sb, f);
  // deno-lint-ignore no-explicit-any
  const L: any[] = [];
  for (let p = 1; p <= 5; p++) {
    const j = await C.get(`/stores?page=${p}&pageSize=100`);
    for (const s of j?.data || []) L.push({ id: String(s.id), nome: s.name || "Loja", nivel: s.accessLevel, escopos: s.scopes || [] });
    if (!j || p * 100 >= (j.total || 0)) break;
  }
  return L;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "método" }, 405);
  const sb: Sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  // deno-lint-ignore no-explicit-any
  let body: any = {};
  try { body = await req.json(); } catch (_) { /* vazio */ }
  const acao = String(body.acao || "");

  if (acao === "ciclo") {
    const { data: ok } = await sb.rpc("wa_cron_ok", { p: req.headers.get("x-c79-cron") || "" });
    if (!ok) return json({ erro: "sem acesso" }, 401);
    const { data: F, error } = await sb.rpc("agz_fontes", { p_cnpj: null });
    if (error) return json({ erro: error.message }, 500);
    const t0 = Date.now(), res: unknown[] = [];
    for (const f of (F || []) as Fonte[]) {
      if (Date.now() - t0 > 100e3) break;
      if (f.sync_em && Date.now() - new Date(f.sync_em).getTime() < 100e3) continue;
      res.push({ cnpj: f.cnpj.slice(0, 4) + "…", ...(await rodada(sb, f)) });
    }
    return json({ ok: true, contas: res.length, res });
  }

  // ações do portal: quem está chamando?
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u } = await sb.auth.getUser(jwt);
  if (!u?.user) return json({ r: "auth" }, 401);
  const { data: pf } = await sb.from("perfis").select("cnpj,papel,ativo").eq("user_id", u.user.id).in("papel", ["dono", "gerente"]).limit(1).maybeSingle();
  if (!pf || pf.ativo === false) return json({ r: "auth" }, 403);
  const { data: F } = await sb.rpc("agz_fontes", { p_cnpj: pf.cnpj });
  const f = (F || [])[0] as Fonte | undefined;
  if (!f) return json({ r: "sem" });

  if (acao === "testar") {
    if (pf.papel !== "dono") return json({ r: "auth" }, 403);
    try {
      await sb.from("agz_tok").delete().eq("cnpj", f.cnpj);
      const L = await lojas(sb, f);
      if (!L.length) {
        await sb.from("agz_conta").update({ ok: false, msg: "A credencial não tem nenhuma loja liberada. Peça à Agilizone para liberar a sua loja.", lojas: [] }).eq("cnpj", f.cnpj);
        return json({ r: "ok", ok: false, lojas: [], msg: "A credencial entrou, mas não tem nenhuma loja liberada. Peça à Agilizone para liberar a sua loja nela." });
      }
      // /stores já devolve os escopos efetivos (FULL_ACCESS vem com todos os de pedido)
      // deno-lint-ignore no-explicit-any
      const falta = ESC.filter((e) => !L.some((l: any) => (l.escopos || []).includes(e)));
      await sb.from("agz_conta").update({ ok: true, msg: "Conectada", lojas: L }).eq("cnpj", f.cnpj);
      const r = await rodada(sb, { ...f, sync_em: null }, 60);
      return json({ r: "ok", ok: true, lojas: L, falta, rodada: r });
    } catch (e) {
      const er = e as AgzErro;
      await sb.from("agz_conta").update({ ok: false, msg: er.message }).eq("cnpj", f.cnpj);
      return json({ r: "ok", ok: false, tipo: er.tipo, msg: er.message });
    }
  }

  if (acao === "sync") {
    if (!body.forcar && f.sync_em && Date.now() - new Date(f.sync_em).getTime() < 60e3) return json({ r: "ok", pulou: true });
    const r = await rodada(sb, f, 80);
    return json({ r: "ok", ...r });
  }
  return json({ erro: "ação" }, 400);
});
