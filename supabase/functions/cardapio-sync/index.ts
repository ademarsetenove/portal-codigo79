// Puxa as vendas do Cardápio Web para a tabela vendas (por enquanto, só a Sete Nove, com a chave em CARDAPIOWEB_API_KEY).
// Roda pelo agendador (pg_cron) e também quando o dono abre o portal. Não devolve dados de venda, só contagens.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

const BASE = "https://integracao.cardapioweb.com/api/partner/v1";
const CNPJ = "59139633000128";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const fmt = (d: Date) => {
  const f = new Date(d.getTime() - 3 * 3600e3);
  return f.toISOString().slice(0, 19) + "-03:00";
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const marca = async (ok: boolean, msg: string, pagina?: number) =>
    await sb.from("integracao_sync").upsert({ cnpj: CNPJ, ultima_em: new Date().toISOString(), ok, msg, ...(pagina ? { pagina } : {}) });

  const { data: ult } = await sb.from("integracao_sync").select("ultima_em,ok,msg,pagina").eq("cnpj", CNPJ).maybeSingle();
  const forcar = new URL(req.url).searchParams.get("forcar") === "1";
  if (!forcar && ult?.ultima_em && Date.now() - new Date(ult.ultima_em).getTime() < 120e3) {
    return json({ ok: ult.ok, msg: ult.msg, pulou: true });
  }
  const key = Deno.env.get("CARDAPIOWEB_API_KEY");
  if (!key) { await marca(false, "sem chave"); return json({ ok: false, msg: "sem chave" }); }
  const H = { "X-API-KEY": key.trim(), Accept: "application/json" };
  const get = async (path: string) => {
    for (let t = 0; t < 3; t++) {
      const r = await fetch(BASE + path, { headers: H });
      if (r.status === 429) { await sleep(2000 * (t + 1)); continue; }
      if (!r.ok) throw new Error(`HTTP ${r.status} em ${path.split("?")[0]}`);
      return await r.json();
    }
    throw new Error("limite de requisições");
  };

  try {
    const agora = new Date();
    const loc = new Date(agora.getTime() - 3 * 3600e3);
    const ini = new Date(Date.UTC(loc.getUTCFullYear(), loc.getUTCMonth() - 1, 1, 3, 0, 0));
    // 1) histórico (fechados e cancelados) desde o dia 1 do mês passado: 4 páginas por rodada, continuando de onde parou
    const ids = new Map<number, string>();
    const p0 = Math.max(1, Number(ult?.pagina) || 1);
    let page = p0, pages = p0;
    do {
      const q = `/orders/history?start_date=${encodeURIComponent(fmt(ini))}&end_date=${encodeURIComponent(fmt(agora))}&status[]=closed&status[]=canceled&per_page=100&page=${page}`;
      const j = await get(q);
      for (const o of j.orders || []) ids.set(Number(o.id), o.status);
      pages = j.pagination?.total_pages || 1;
      page++;
    } while (page <= pages && page < p0 + 4);
    let prox = page > pages ? 1 : page;
    // 2) pedidos mexidos nas últimas 8 horas (ainda abertos)
    try {
      const j = await get(`/orders?updated_since=${encodeURIComponent(fmt(new Date(agora.getTime() - 7.5 * 3600e3)))}`);
      for (const o of Array.isArray(j) ? j : []) ids.set(Number(o.id), o.status);
    } catch (_) { /* segue só com o histórico */ }

    // 3) o que já temos e com o mesmo status não precisa de detalhe
    // a API do banco devolve no máximo 1000 linhas por vez: lê em páginas
    const have = new Map<number, string>();
    for (let k = 0; k < 50; k++) {
      const { data: tem, error: et } = await sb.from("vendas").select("pedido_id,status").eq("cnpj", CNPJ)
        .gte("criado_em", ini.toISOString()).order("pedido_id").range(k * 1000, k * 1000 + 999);
      if (et) throw new Error("erro ao ler as vendas salvas");
      for (const r of tem || []) have.set(Number(r.pedido_id), r.status);
      if (!tem || tem.length < 1000) break;
    }
    const falta = [...ids.entries()].filter(([id, st]) => have.get(id) !== st).map(([id]) => id).slice(0, 280);
    // 3b) pedidos salvos antes de existirem as colunas de desconto: relê o detalhe aos poucos (iFood primeiro)
    if (falta.length < 280) {
      const ja = new Set(falta);
      for (const ifd of [true, false]) {
        if (falta.length >= 280) break;
        let q = sb.from("vendas").select("pedido_id").eq("cnpj", CNPJ).is("desc_ifood", null).gte("criado_em", ini.toISOString());
        q = ifd ? q.eq("canal", "ifood") : q.neq("canal", "ifood");
        const { data: sem } = await q.order("criado_em", { ascending: false }).limit(280 - falta.length);
        for (const r of sem || []) { const id = Number(r.pedido_id); if (!ja.has(id)) { ja.add(id); falta.push(id); } }
      }
    }

    const rows: Record<string, unknown>[] = [];
    for (let i = 0; i < falta.length; i += 5) {
      const lote = await Promise.all(falta.slice(i, i + 5).map((id) => get(`/orders/${id}`).catch(() => null)));
      for (const d of lote) {
        if (!d || !d.id) continue;
        rows.push({
          cnpj: CNPJ, pedido_id: d.id, criado_em: d.created_at, status: d.status, tipo: d.order_type, canal: d.sales_channel,
          total: Number(d.total) || 0, taxa_entrega: Number(d.delivery_fee) || 0,
          // descontos: sponsorship 'ifood' = o iFood paga (o restaurante recebe esse valor); 'merchant' = a loja paga
          desc_ifood: (d.discounts || []).filter((x: { sponsorship?: string }) => x.sponsorship === "ifood").reduce((a: number, x: { total?: number }) => a + (Number(x.total) || 0), 0),
          desc_loja: (d.discounts || []).filter((x: { sponsorship?: string }) => x.sponsorship !== "ifood").reduce((a: number, x: { total?: number }) => a + (Number(x.total) || 0), 0),
          itens: (d.items || []).map((x: { name: string; quantity: number; total_price: number }) => ({ n: x.name, q: x.quantity, v: x.total_price })),
          atualizado_em: new Date().toISOString(),
        });
      }
    }
    for (let i = 0; i < rows.length; i += 200) {
      const { error } = await sb.from("vendas").upsert(rows.slice(i, i + 200), { onConflict: "cnpj,pedido_id" });
      if (error) throw new Error("erro ao salvar");
    }
    const resto = Math.max(0, [...ids.entries()].filter(([id, st]) => have.get(id) !== st).length - 280);
    if (resto > 0) prox = p0; // termina estas páginas antes de seguir
    const { count: semDesc } = await sb.from("vendas").select("pedido_id", { count: "exact", head: true }).eq("cnpj", CNPJ).is("desc_ifood", null);
    const msg = `${rows.length} pedidos lidos${semDesc ? `, ${semDesc} ainda sem os cupons` : ""}${resto ? `, faltam ${resto}` : ""}${prox > 1 ? `, histórico na página ${prox} de ${pages}` : ""}`;
    await marca(true, msg, prox);
    return json({ ok: true, msg, achados: ids.size });
  } catch (e) {
    const m = String((e as Error).message || e);
    await marca(false, m);
    return json({ ok: false, msg: m });
  }
});
