// KDS da Sete9 Cozinhas (sete9cozinhas.com.br).
// Login por cozinha (senha conferida aqui), configuração compartilhada entre os tablets,
// pedidos abertos do Cardápio Web por loja e o andamento de cada pedido (itens prontos, despachado).
// Só esta função mexe nas tabelas kds_* (com a service role). Não devolve telefone, endereço nem pagamento.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-kds-token",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

const BASE = "https://integracao.cardapioweb.com/api/partner/v1";
const ABERTOS = new Set(["waiting_confirmation", "confirmed", "ready", "waiting_to_catch"]); // ainda na cozinha ou esperando sair
const PRONTO = new Set(["ready", "waiting_to_catch"]); // o Cardápio Web já marcou como pronto
const ITEM_PRONTO = new Set(["done", "ready"]); // item finalizado no KDS do Cardápio Web
const SAIU = new Set(["released", "closed", "delivered", "dispatched"]); // pedido já saiu
const cheio = (its: { q: number }[], prog: Record<string, number>) => its.length > 0 && its.every((i, k) => (Number(prog[k]) || 0) >= i.q);
// marca a hora em que ficou pronto / saiu, só na primeira vez
async function marcaHora(id: number, pronto: boolean, saiu: boolean, quando?: string | null) {
  // quando: a hora que o Cardápio Web informa para a mudança de status (se vier); senão, agora
  const q = quando ? new Date(quando) : null;
  const agora = q && !isNaN(q.getTime()) && q.getTime() <= Date.now() + 60e3 && Date.now() - q.getTime() < 6 * 3600e3 ? q.toISOString() : new Date().toISOString();
  // só conta como pronto quem passou por "pronto" de verdade; pedido que pula direto para entregue fica fora da média
  if (pronto) await sb.from("kds_pedido").update({ pronto_em: agora }).eq("cw_id", id).is("pronto_em", null);
  if (saiu) await sb.from("kds_pedido").update({ saiu_em: agora }).eq("cw_id", id).is("saiu_em", null);
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const fmt = (d: Date) => new Date(d.getTime() - 3 * 3600e3).toISOString().slice(0, 19) + "-03:00";
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const sb = createClient(Deno.env.get("SUPABASE_URL")!, SERVICE, { auth: { persistSession: false } });

// ---- sessão: "coz.expira.assinatura" ----
const enc = new TextEncoder();
const b64 = (a: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(a))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function assina(s: string) {
  const k = await crypto.subtle.importKey("raw", enc.encode("kds79:" + SERVICE), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64(await crypto.subtle.sign("HMAC", k, enc.encode(s)));
}
async function sessao(tok: string | null): Promise<string | null> {
  if (!tok) return null;
  const [coz, exp, sig] = tok.split(".");
  if (!coz || !exp || !sig || Number(exp) < Date.now()) return null;
  return (await assina(coz + "." + exp)) === sig ? coz : null;
}

type Acesso = { id: string; nome: string; pin: string };
async function lerConfig() {
  const { data } = await sb.from("kds_config").select("dados,acessos,atualizado_em").eq("id", 1).maybeSingle();
  return { dados: (data?.dados || {}) as Record<string, unknown>, acessos: (data?.acessos || []) as Acesso[], em: data?.atualizado_em };
}

async function chaveDa(loja: string): Promise<string | null> {
  const { data } = await sb.from("kds_chaves").select("cw_key").eq("loja", loja).maybeSingle();
  if (data?.cw_key) return data.cw_key.trim();
  if (loja === "l1") return Deno.env.get("CARDAPIOWEB_API_KEY")?.trim() || null; // Sete Nove: mesma chave do portal
  return null;
}
async function cw(key: string, path: string, init: RequestInit = {}) {
  for (let t = 0; t < 3; t++) {
    const r = await fetch(BASE + path, { ...init, headers: { "X-API-KEY": key, Accept: "application/json", ...(init.headers || {}) } });
    if (r.status === 429) { await sleep(1500 * (t + 1)); continue; }
    if (!r.ok) throw new Error(`Cardápio Web respondeu ${r.status} em ${path.split("?")[0]}`);
    const tx = await r.text();
    return tx ? JSON.parse(tx) : {};
  }
  throw new Error("Cardápio Web: limite de requisições");
}

// ---- pedido do Cardápio Web -> formato do KDS ----
type CwOpt = { name: string; quantity?: number };
type CwItem = { name: string; quantity: number; observation?: string | null; kind?: string; status?: string; options?: CwOpt[]; items?: CwItem[] };
const obsDe = (it: CwItem) => {
  const op = (it.options || []).map((o) => ((o.quantity || 1) > 1 ? o.quantity + "x " : "") + o.name);
  if (it.observation && it.observation.trim()) op.push("Obs: " + it.observation.trim());
  return op.join(", ");
};
function itensDe(items: CwItem[], mult = 1): { nm: string; q: number; ob: string }[] {
  const out: { nm: string; q: number; ob: string }[] = [];
  for (const it of items || []) {
    if (it.status === "canceled") continue;
    const q = (Number(it.quantity) || 1) * mult;
    if (it.kind === "combo" && it.items?.length) out.push(...itensDe(it.items, q));
    else out.push({ nm: it.name, q, ob: obsDe(it) });
  }
  return out;
}
// deno-lint-ignore no-explicit-any
function mapa(d: any, loja: string) {
  const t = d.order_type;
  const canal = t === "onsite" || t === "closed_table" ? "salao" : d.sales_channel === "ifood" ? "ifood" : "delivery";
  const num = d.sales_channel === "ifood" && d.external_display_id ? d.external_display_id : d.display_id;
  const ref = t === "closed_table" ? "Mesa " + (d.table_number || "?") : t === "onsite" ? "Local #" + num : t === "takeout" ? "Retirada #" + num : "#" + num;
  return {
    cw: d.id, loja, canal, ref, tipo: t, status: d.status,
    cli: (d.customer?.name || d.user?.name || "").split(" ")[0] || "",
    obs: d.observation || "", t0: d.created_at, agendado: d.order_timing === "scheduled" ? d.schedule?.scheduled_date_time_start || null : null,
    its: itensDe(d.items || []),
  };
}

// ---- mesas e comandas abertas, enviadas pela extensão "Ponte" a partir do KDS do Cardápio Web ----
// deno-lint-ignore no-explicit-any
const subs = (i: any) => {
  // deno-lint-ignore no-explicit-any
  const op = (i.order_subitems || []).map((s: any) => ((Number(s.quantity) || 1) > 1 ? s.quantity + "x " : "") + (s.name || s.item_name || "")).filter((x: string) => x.trim());
  if (i.observation && String(i.observation).trim()) op.push("Obs: " + String(i.observation).trim());
  return op.join(", ");
};
// deno-lint-ignore no-explicit-any
function mapaMesa(o: any, loja: string) {
  // deno-lint-ignore no-explicit-any
  const vivos = (o.order_items || []).filter((i: any) => !i.canceled_at && i.status !== "canceled");
  // deno-lint-ignore no-explicit-any
  const its = vivos.flatMap((i: any) => {
    const q = Number(i.quantity) || 1;
    // deno-lint-ignore no-explicit-any
    if ((i.combo_items || []).length) return i.combo_items.map((c: any) => ({ nm: String(c.kitchen_print_name || c.name || ""), q: (Number(c.quantity) || 1) * q, ob: subs(c) }));
    return [{ nm: String(i.kitchen_print_name || i.name || ""), q, ob: subs(i) }];
  });
  const modo = o.order_session_mode === "comanda" ? "Comanda " : "Mesa ";
  return {
    cw: o.id, loja, canal: "salao", ref: modo + (o.table_number || o.order_session_location || "?") + (o.order_number ? " · #" + o.order_number : ""),
    tipo: "mesa", status: o.status, cli: String(vivos[0]?.user_name || "").split(" ")[0], obs: "", t0: o.created_at, agendado: null, its,
  };
}

// Atualiza uma loja no máximo a cada 8 s, para vários tablets não estourarem o limite do Cardápio Web.
async function atualizaLoja(loja: string) {
  const { data: c } = await sb.from("kds_cache").select("atualizado_em").eq("loja", loja).maybeSingle();
  if (c && Date.now() - new Date(c.atualizado_em).getTime() < 8000) return;
  await sb.from("kds_cache").upsert({ loja, atualizado_em: new Date().toISOString() });
  const key = await chaveDa(loja);
  if (!key) { await sb.from("kds_cache").upsert({ loja, ok: false, msg: "sem chave" }); return; }
  try {
    const lista = await cw(key, `/orders?updated_since=${encodeURIComponent(fmt(new Date(Date.now() - 12 * 3600e3)))}`);
    const arr = (Array.isArray(lista) ? lista : []) as { id: number; status: string; updated_at?: string; status_updated_at?: string }[];
    // guarda os campos que o Cardápio Web manda na lista, para conferir quais horários existem
    if (arr[0]) await sb.from("kds_cache").upsert({ loja: loja + ":campos", atualizado_em: new Date().toISOString(), ok: true,
      msg: JSON.stringify(Object.fromEntries(Object.entries(arr[0]).filter(([k, v]) => typeof v !== "object" || v === null).map(([k, v]) => [k, /_at$|date|time/i.test(k) ? v : typeof v]))).slice(0, 1500) });
    const ids = arr.map((o) => Number(o.id));
    const { data: tem } = ids.length
      ? await sb.from("kds_pedido").select("cw_id,status").in("cw_id", ids)
      : { data: [] as { cw_id: number; status: string }[] };
    const st = new Map((tem || []).map((r) => [Number(r.cw_id), r.status]));
    // status mudou: só atualiza o status
    for (const o of arr) {
      if (st.has(Number(o.id)) && st.get(Number(o.id)) !== o.status) {
        await sb.from("kds_pedido").update({ status: o.status, atualizado_em: new Date().toISOString() }).eq("cw_id", o.id);
        await marcaHora(Number(o.id), PRONTO.has(o.status), SAIU.has(o.status), o.status_updated_at || o.updated_at || null);
      }
    }
    // aberto e ainda não guardado: busca o detalhe
    const novos = arr.filter((o) => ABERTOS.has(o.status) && !st.has(Number(o.id))).slice(0, 40);
    for (let i = 0; i < novos.length; i += 5) {
      const det = await Promise.all(novos.slice(i, i + 5).map((o) => cw(key, `/orders/${o.id}`).catch(() => null)));
      const rows = det.filter(Boolean).map((d) => ({
        cw_id: d.id, loja, status: d.status, dados: mapa(d, loja), criado_em: d.created_at, atualizado_em: new Date().toISOString(),
      }));
      if (rows.length) await sb.from("kds_pedido").upsert(rows, { onConflict: "cw_id", ignoreDuplicates: false });
    }
    await sb.from("kds_cache").upsert({ loja, ok: true, msg: `${arr.filter((o) => ABERTOS.has(o.status)).length} abertos` });
  } catch (e) {
    await sb.from("kds_cache").upsert({ loja, ok: false, msg: String((e as Error).message || e) });
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "use POST" }, 405);
  let b: Record<string, unknown> = {};
  try { b = await req.json(); } catch (_) { /* vazio */ }
  const acao = String(b.acao || "");
  try {
    // ---- login ----
    if (acao === "cozinhas") {
      const { acessos } = await lerConfig();
      return json({ cozinhas: acessos.map((a) => ({ id: a.id, nome: a.nome })) });
    }
    if (acao === "login") {
      const coz = String(b.coz || ""), pin = String(b.pin || "");
      const { acessos } = await lerConfig();
      const { data: f } = await sb.from("kds_login_falhas").select("n,desde").eq("coz", coz).maybeSingle();
      const janela = f && Date.now() - new Date(f.desde).getTime() < 15 * 60e3;
      if (janela && f!.n >= 8) return json({ erro: "Muitas tentativas. Espere 15 minutos." }, 429);
      const a = acessos.find((x) => x.id === coz);
      if (!a || a.pin !== pin) {
        await sb.from("kds_login_falhas").upsert({ coz, n: janela ? f!.n + 1 : 1, desde: janela ? f!.desde : new Date().toISOString() });
        await sleep(700);
        return json({ erro: "Senha incorreta" }, 401);
      }
      await sb.from("kds_login_falhas").delete().eq("coz", coz);
      const exp = String(Date.now() + 30 * 86400e3);
      return json({ token: `${coz}.${exp}.${await assina(coz + "." + exp)}`, coz, nome: a.nome });
    }

    // atualização automática (agendada no banco a cada 15 s): mantém os horários certos mesmo com os tablets fechados
    if (acao === "tick") {
      const { data: ch } = await sb.from("kds_chaves").select("loja");
      const lojas = new Set((ch || []).map((r) => String(r.loja)));
      if (Deno.env.get("CARDAPIOWEB_API_KEY")) lojas.add("l1");
      await Promise.all([...lojas].map(atualizaLoja));
      return json({ ok: true, lojas: lojas.size });
    }

    const coz = await sessao(req.headers.get("x-kds-token"));
    if (!coz) return json({ erro: "sessão expirada" }, 401);
    const adm = coz === "adm";

    if (acao === "config") {
      const { dados, acessos, em } = await lerConfig();
      return json({ dados, em, acessos: acessos.map((a) => (adm ? a : { id: a.id, nome: a.nome })) });
    }
    if (acao === "salvar_config") {
      if (!adm) return json({ erro: "só o gestor" }, 403);
      const upd: Record<string, unknown> = { atualizado_em: new Date().toISOString() };
      if (b.dados && typeof b.dados === "object") upd.dados = b.dados;
      if (Array.isArray(b.acessos)) {
        const ac = (b.acessos as Acesso[]).filter((a) => a && a.id && /^\d{4}$/.test(String(a.pin)))
          .map((a) => ({ id: String(a.id), nome: String(a.nome || a.id).slice(0, 40), pin: String(a.pin) }));
        if (!ac.some((a) => a.id === "adm")) return json({ erro: "o acesso do gestor não pode sumir" }, 400);
        upd.acessos = ac;
      }
      await sb.from("kds_config").update(upd).eq("id", 1);
      return json({ ok: true, em: upd.atualizado_em });
    }

    if (acao === "pedidos") {
      const lojas = (Array.isArray(b.lojas) ? b.lojas : []).map(String).slice(0, 20);
      await Promise.all(lojas.map(atualizaLoja));
      const desde = new Date(Date.now() - 12 * 3600e3).toISOString();
      const { data } = lojas.length
        ? await sb.from("kds_pedido").select("cw_id,loja,status,dados,prog,saiu").in("loja", lojas)
          .in("status", [...ABERTOS]).eq("saiu", false).gte("criado_em", desde).order("criado_em").limit(300)
        : { data: [] };
      const { data: est } = lojas.length ? await sb.from("kds_cache").select("loja,ok,msg,atualizado_em").in("loja", lojas) : { data: [] };
      return json({
        pedidos: (data || []).map((r) => {
          const its = ((r.dados as { its?: { q: number }[] }).its || []);
          const prog = PRONTO.has(r.status) ? Object.fromEntries(its.map((i, k) => [k, i.q])) : (r.prog || {});
          return { ...r.dados, status: r.status, prog };
        }),
        lojas: est || [], agora: new Date().toISOString(),
      });
    }
    if (acao === "marcar") {
      // ops: [{cw, prog:{indice:qtdPronta}, saiu?:bool}]
      const ops = (Array.isArray(b.ops) ? b.ops : []).slice(0, 100) as { cw: number; prog?: Record<string, number>; saiu?: boolean; pronto?: boolean }[];
      for (const o of ops) {
        const upd: Record<string, unknown> = { atualizado_em: new Date().toISOString() };
        if (o.prog && typeof o.prog === "object") upd.prog = o.prog;
        if (typeof o.saiu === "boolean") upd.saiu = o.saiu;
        await sb.from("kds_pedido").update(upd).eq("cw_id", Number(o.cw));
        await marcaHora(Number(o.cw), !!o.pronto, o.saiu === true);
      }
      return json({ ok: true });
    }

    if (acao === "tempos") {
      // tempo médio do pedido, da entrada até ficar pronto, desde o começo do dia (horário de Fortaleza)
      const lojas = (Array.isArray(b.lojas) ? b.lojas : []).map(String).slice(0, 20);
      const loc = new Date(Date.now() - 3 * 3600e3);
      const inicio = new Date(Date.UTC(loc.getUTCFullYear(), loc.getUTCMonth(), loc.getUTCDate(), 3, 0, 0)).toISOString();
      const { data } = lojas.length
        ? await sb.from("kds_pedido").select("criado_em,pronto_em,dados->>canal").in("loja", lojas).gte("criado_em", inicio).not("pronto_em", "is", null).limit(2000)
        : { data: [] };
      const umaHora = Date.now() - 3600e3;
      const linhas = (data || []).map((r) => ({ canal: String((r as Record<string, unknown>).canal || ""), fim: new Date(r.pronto_em as string).getTime(),
        min: (new Date(r.pronto_em as string).getTime() - new Date(r.criado_em as string).getTime()) / 60000 }))
        .filter((r) => r.min >= 0 && r.min <= 180);
      const media = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, x) => a + x, 0) / xs.length) * 10) / 10 : null);
      const canais: Record<string, { media: number | null; n: number }> = {};
      for (const c of ["salao", "delivery", "ifood"]) { const xs = linhas.filter((r) => r.canal === c).map((r) => r.min); canais[c] = { media: media(xs), n: xs.length }; }
      const ult = linhas.filter((r) => r.fim >= umaHora).map((r) => r.min);
      const rec = [...linhas].sort((x, y) => y.fim - x.fim).slice(0, 5).map((r) => r.min);
      // ritmo ao vivo por plataforma: últimos 5 do salão e últimos 5 do delivery (próprio + iFood)
      const ult5 = (f: (r: { canal: string }) => boolean) => { const xs = linhas.filter(f).sort((x, y) => y.fim - x.fim).slice(0, 5).map((r) => r.min); return { media: media(xs), n: xs.length }; };
      const plataformas = { delivery: ult5((r) => r.canal !== "salao"), salao: ult5((r) => r.canal === "salao") };
      return json({ hoje: { media: media(linhas.map((r) => r.min)), n: linhas.length }, ultimaHora: { media: media(ult), n: ult.length }, recentes: { media: media(rec), n: rec.length }, canais, plataformas });
    }

    if (acao === "ponte") {
      const loja = String(b.loja || "");
      if (!/^l\d+$/.test(loja)) return json({ erro: "loja inválida" }, 400);
      // deno-lint-ignore no-explicit-any
      const lista = (Array.isArray(b.pedidos) ? b.pedidos : []).slice(0, 150) as any[];
      const agora = new Date().toISOString();
      const ids = lista.filter((o) => o && o.id).map((o) => Number(o.id));
      const { data: tem } = ids.length ? await sb.from("kds_pedido").select("cw_id,dados,prog").in("cw_id", ids) : { data: [] };
      const ja = new Map((tem || []).map((r) => [Number(r.cw_id), r]));
      // item pronto no KDS do Cardápio Web: soma ao andamento que já existe (nunca desfaz o que foi marcado aqui)
      // deno-lint-ignore no-explicit-any
      const progDe = (its: { nm: string; q: number }[], cwItens: any[], antes: Record<string, number>) => {
        const usados = new Set<number>();
        const out: Record<string, number> = { ...antes };
        its.forEach((it, k) => {
          // deno-lint-ignore no-explicit-any
          const ix = cwItens.findIndex((c: any, n: number) => !usados.has(n) && String(c.kitchen_print_name || c.name || "") === it.nm);
          if (ix < 0) return;
          usados.add(ix);
          if (ITEM_PRONTO.has(String(cwItens[ix].status || ""))) out[k] = Math.max(Number(out[k]) || 0, it.q);
        });
        return out;
      };
      let mesas = 0, espelhados = 0;
      const rows = [];
      for (const o of lista) {
        if (!o || !o.id) continue;
        // deno-lint-ignore no-explicit-any
        const vivos = (o.order_items || []).filter((i: any) => !i.canceled_at && i.status !== "canceled");
        const antigo = ja.get(Number(o.id));
        if (o.order_type === "temporary_order") {
          const dados = mapaMesa(o, loja);
          rows.push({ cw_id: Number(o.id), loja, status: String(o.status || ""), criado_em: o.created_at, atualizado_em: agora, dados,
            prog: progDe(dados.its, vivos, (antigo?.prog as Record<string, number>) || {}) });
          mesas++;
        } else if (antigo) {
          const its = ((antigo.dados as { its?: { nm: string; q: number }[] }).its || []);
          const prog = progDe(its, vivos, (antigo.prog as Record<string, number>) || {});
          if (JSON.stringify(prog) !== JSON.stringify(antigo.prog || {})) {
            await sb.from("kds_pedido").update({ prog, atualizado_em: agora }).eq("cw_id", Number(o.id));
            if (cheio(its, prog)) await marcaHora(Number(o.id), true, false);
            espelhados++;
          }
        }
      }
      if (rows.length) {
        const { error } = await sb.from("kds_pedido").upsert(rows, { onConflict: "cw_id" });
        if (error) return json({ erro: "não salvou as mesas" }, 500);
      }
      for (const r of rows) if (cheio(r.dados.its, r.prog)) await marcaHora(r.cw_id, true, false);
      await sb.from("kds_cache").upsert({ loja: loja + ":ponte", atualizado_em: agora, ok: true, msg: `${mesas} mesas, ${espelhados} pedidos atualizados` });
      return json({ ok: true, recebidos: mesas, espelhados });
    }

    // ---- integrações (só gestor) ----
    if (!adm) return json({ erro: "só o gestor" }, 403);
    if (acao === "chaves") {
      const { data } = await sb.from("kds_chaves").select("loja,atualizado_em");
      const lojas = new Set((data || []).map((r) => r.loja));
      if (Deno.env.get("CARDAPIOWEB_API_KEY")) lojas.add("l1");
      const { data: est } = await sb.from("kds_cache").select("loja,ok,msg,atualizado_em");
      return json({ conectadas: [...lojas], estado: est || [] });
    }
    if (acao === "salvar_chave") {
      const loja = String(b.loja || ""), key = String(b.chave || "").trim();
      if (!/^l\d+$/.test(loja)) return json({ erro: "loja inválida" }, 400);
      if (!key) { await sb.from("kds_chaves").delete().eq("loja", loja); return json({ ok: true, removida: true }); }
      try { await cw(key, `/orders?updated_since=${encodeURIComponent(fmt(new Date(Date.now() - 3600e3)))}`); }
      catch (e) { return json({ erro: "O Cardápio Web recusou essa chave: " + (e as Error).message }, 400); }
      await sb.from("kds_chaves").upsert({ loja, cw_key: key, atualizado_em: new Date().toISOString() });
      await sb.from("kds_cache").delete().eq("loja", loja);
      return json({ ok: true });
    }
    if (acao === "catalogo") {
      const loja = String(b.loja || "");
      const key = await chaveDa(loja);
      if (!key) return json({ erro: "Essa loja ainda não tem a chave do Cardápio Web." }, 400);
      const cat = await cw(key, "/catalog");
      const nomes: string[] = [], opcoes: string[] = [];
      // complementos: tudo que tem nome dentro do produto e não tem lista própria (as opções dos grupos)
      // deno-lint-ignore no-explicit-any
      const folhas = (v: any) => {
        if (Array.isArray(v)) { v.forEach(folhas); return; }
        if (!v || typeof v !== "object") return;
        const filhos = Object.keys(v).filter((k) => Array.isArray(v[k]) && v[k].some((x: unknown) => x && typeof x === "object"));
        if (!filhos.length) { if (v.status !== "INACTIVE" && typeof v.name === "string" && v.name.trim()) opcoes.push(v.name.trim()); return; }
        filhos.forEach((k) => folhas(v[k]));
      };
      for (const c of cat.categories || []) {
        if (c.status === "INACTIVE") continue;
        for (const it of c.items || []) {
          if (it.status === "INACTIVE" || !it.name) continue;
          nomes.push(String(it.name).trim());
          for (const k of Object.keys(it)) if (Array.isArray(it[k])) folhas(it[k]);
        }
      }
      const setN = new Set(nomes);
      return json({ nomes: [...setN], opcoes: [...new Set(opcoes)].filter((n) => !setN.has(n)).slice(0, 1500) });
    }
    return json({ erro: "ação desconhecida" }, 400);
  } catch (e) {
    return json({ erro: String((e as Error).message || e) }, 500);
  }
});
