// Puxa as vendas do Cardápio Web para a tabela vendas.
// Fontes: a loja principal da Sete Nove (chave em CARDAPIOWEB_API_KEY, loja 'p') e cada loja conectada
// pelo portal (tabela cw_lojas; a chave fica no Vault e só o servidor lê, pela função cw_fontes).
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

type Fonte = {
  cnpj: string; loja: string; key: string; pagina: number; ultima?: string | null;
  marca: (ok: boolean, msg: string, pagina?: number) => Promise<unknown>;
};

// deno-lint-ignore no-explicit-any
async function syncFonte(sb: any, f: Fonte, cap: number) {
  const H = { "X-API-KEY": f.key.trim(), Accept: "application/json" };
  const get = async (path: string) => {
    for (let t = 0; t < 3; t++) {
      const r = await fetch(BASE + path, { headers: H });
      if (r.status === 429) { await sleep(2000 * (t + 1)); continue; }
      if (r.status === 401 || r.status === 403) throw new Error("chave recusada pelo Cardápio Web");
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
    const p0 = Math.max(1, Number(f.pagina) || 1);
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

    // 3) o que já temos e com o mesmo status não precisa de detalhe (lê em páginas de 1000)
    const have = new Map<number, string>();
    for (let k = 0; k < 50; k++) {
      const { data: tem, error: et } = await sb.from("vendas").select("pedido_id,status").eq("cnpj", f.cnpj).eq("loja", f.loja)
        .gte("criado_em", ini.toISOString()).order("pedido_id").range(k * 1000, k * 1000 + 999);
      if (et) throw new Error("erro ao ler as vendas salvas");
      for (const r of tem || []) have.set(Number(r.pedido_id), r.status);
      if (!tem || tem.length < 1000) break;
    }
    const falta = [...ids.entries()].filter(([id, st]) => have.get(id) !== st).map(([id]) => id).slice(0, cap);
    // 3b) pedidos sem as colunas de desconto: relê o detalhe aos poucos (iFood primeiro)
    if (falta.length < cap) {
      const ja = new Set(falta);
      for (const ifd of [true, false]) {
        if (falta.length >= cap) break;
        // 17/12: também os que ainda não têm pagamentos/cliente (colunas novas)
        let q = sb.from("vendas").select("pedido_id").eq("cnpj", f.cnpj).eq("loja", f.loja).is("pagamentos", null).gte("criado_em", ini.toISOString());
        q = ifd ? q.eq("canal", "ifood") : q.neq("canal", "ifood");
        const { data: sem } = await q.order("criado_em", { ascending: false }).limit(cap - falta.length);
        for (const r of sem || []) { const id = Number(r.pedido_id); if (!ja.has(id)) { ja.add(id); falta.push(id); } }
      }
    }

    const rows: Record<string, unknown>[] = [];
    for (let i = 0; i < falta.length; i += 5) {
      const lote = await Promise.all(falta.slice(i, i + 5).map((id) => get(`/orders/${id}`).catch(() => null)));
      for (const d of lote) {
        if (!d || !d.id) continue;
        rows.push({
          cnpj: f.cnpj, loja: f.loja, pedido_id: d.id, criado_em: d.created_at, status: d.status, tipo: d.order_type, canal: d.sales_channel,
          total: Number(d.total) || 0, taxa_entrega: Number(d.delivery_fee) || 0,
          // descontos: sponsorship 'ifood' = o iFood paga (o restaurante recebe esse valor); 'merchant' = a loja paga
          desc_ifood: (d.discounts || []).filter((x: { sponsorship?: string }) => x.sponsorship === "ifood").reduce((a: number, x: { total?: number }) => a + (Number(x.total) || 0), 0),
          desc_loja: (d.discounts || []).filter((x: { sponsorship?: string }) => x.sponsorship !== "ifood").reduce((a: number, x: { total?: number }) => a + (Number(x.total) || 0), 0),
          // 17/12: formas de pagamento, motivo do cancelamento, cliente, origem e entregador
          pagamentos: (d.payments || []).map((x: { payment_method?: string; payment_type?: string; total?: number; payment_fee?: number }) => ({ m: x.payment_method || "", t: x.payment_type || "", v: Number(x.total) || 0, tx: Number(x.payment_fee) || 0 })),
          motivo: d.cancellation_reason || null,
          cli_id: d.customer?.id ?? null,
          cli_nome: d.customer?.name ?? null,
          cli_tel: d.customer?.phone ? String(d.customer.ddi || "") + String(d.customer.phone) : null,
          origem: d.customer_origin || null,
          entregador: d.driver_id ?? null,
          itens: (d.items || []).map((x: { name: string; quantity: number; total_price: number }) => ({ n: x.name, q: x.quantity, v: x.total_price })),
          atualizado_em: new Date().toISOString(),
        });
      }
    }
    for (let i = 0; i < rows.length; i += 200) {
      const { error } = await sb.from("vendas").upsert(rows.slice(i, i + 200), { onConflict: "cnpj,pedido_id" });
      if (error) throw new Error("erro ao salvar");
    }
    const resto = Math.max(0, [...ids.entries()].filter(([id, st]) => have.get(id) !== st).length - cap);
    if (resto > 0) prox = p0; // termina estas páginas antes de seguir
    // 17/12: avaliações dos últimos 30 dias (uma página por rodada)
    try {
      const rv = await get(`/merchant/reviews?start_date=${encodeURIComponent(fmt(new Date(agora.getTime() - 30 * 864e5)))}&end_date=${encodeURIComponent(fmt(agora))}&per_page=100&page=1`);
      const av = (rv.reviews || []).map((x: { id: number; order_id?: number; customer_id?: number; rating?: number; comment?: string; answers?: unknown; created_at?: string }) => ({
        cnpj: f.cnpj, loja: f.loja, id: x.id, pedido_id: x.order_id ?? null, cli_id: x.customer_id ?? null,
        nota: x.rating ?? null, comentario: x.comment || null, respostas: x.answers || null, criado_em: x.created_at || null,
      }));
      if (av.length) await sb.from("cw_avaliacoes").upsert(av, { onConflict: "cnpj,loja,id" });
    } catch (_) { /* avaliações são extra: não param a sincronização */ }
    const { count: semDesc } = await sb.from("vendas").select("pedido_id", { count: "exact", head: true }).eq("cnpj", f.cnpj).eq("loja", f.loja).is("desc_ifood", null);
    const msg = `${rows.length} pedidos lidos${semDesc ? `, ${semDesc} ainda sem os cupons` : ""}${resto ? `, faltam ${resto}` : ""}${prox > 1 ? `, histórico na página ${prox} de ${pages}` : ""}`;
    await f.marca(true, msg, prox);
    return { loja: f.loja, ok: true, msg, achados: ids.size };
  } catch (e) {
    const m = String((e as Error).message || e);
    await f.marca(false, m);
    return { loja: f.loja, ok: false, msg: m };
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const u = new URL(req.url);
  const forcar = u.searchParams.get("forcar") === "1";
  const soLoja = u.searchParams.get("loja");
  const recente = (t?: string | null) => !!t && Date.now() - new Date(t).getTime() < 120e3;
  const fontes: Fonte[] = [];

  // loja principal da Sete Nove (chave antiga, nos segredos)
  const { data: ult } = await sb.from("integracao_sync").select("ultima_em,ok,msg,pagina").eq("cnpj", CNPJ).maybeSingle();
  const key = Deno.env.get("CARDAPIOWEB_API_KEY");
  const marcaP = async (ok: boolean, msg: string, pagina?: number) =>
    await sb.from("integracao_sync").upsert({ cnpj: CNPJ, ultima_em: new Date().toISOString(), ok, msg, ...(pagina ? { pagina } : {}) });
  if (key && (!soLoja || soLoja === "p") && (forcar || !recente(ult?.ultima_em))) {
    fontes.push({ cnpj: CNPJ, loja: "p", key, pagina: Number(ult?.pagina) || 1, marca: marcaP });
  } else if (!key && !soLoja) await marcaP(false, "sem chave");

  // lojas conectadas pelo portal
  const { data: outras, error: eo } = await sb.rpc("cw_fontes");
  if (!eo) {
    for (const o of outras || []) {
      if (soLoja && soLoja !== o.loja) continue;
      if (!forcar && recente(o.sync_em)) continue;
      fontes.push({
        cnpj: o.cnpj, loja: o.loja, key: o.chave, pagina: Number(o.pagina) || 1,
        marca: async (ok: boolean, msg: string, pagina?: number) =>
          await sb.from("cw_lojas").update({ sync_em: new Date().toISOString(), ok, msg, ...(pagina ? { pagina } : {}) }).eq("id", o.id),
      });
    }
  }
  if (!fontes.length) return json({ ok: ult?.ok ?? true, msg: ult?.msg || "nada a fazer", pulou: true });
  const cap = fontes.length > 2 ? 150 : 250;
  const res = await Promise.all(fontes.map((f) => syncFonte(sb, f, cap)));
  return json({ ok: res.every((r) => r.ok), lojas: res });
});
