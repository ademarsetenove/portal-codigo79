// Tela de meta do Fecha Ano (sete9cozinhas.com.br/meta): faturamento ao vivo da loja principal da Sete Nove.
// POST {codigo, agora?}. A TV chama a cada 10 s; aqui, no máximo uma vez a cada 9 s (somando todas as telas), pergunta ao
// Cardápio Web só o que mudou nos últimos 15 minutos, grava em vendas e devolve os totais de meta_fecha_ano.
// Com agora=true (botão Atualizar), esse intervalo mínimo cai para 2 s.
// Não troca o cardapio-sync, que segue a cada 3 minutos com o histórico completo. A linha de vendas tem que
// ficar igual à dele: se mudar lá, mude aqui.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });

const BASE = "https://integracao.cardapioweb.com/api/partner/v1";
const CNPJ = "59139633000128";
const LOJA = "p";
const fmt = (d: Date) => new Date(d.getTime() - 3 * 3600e3).toISOString().slice(0, 19) + "-03:00";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

// Sem insistir em caso de limite (429): a próxima chamada vem em 10 s.
async function get(path: string) {
  const r = await fetch(BASE + path, {
    headers: { "X-API-KEY": Deno.env.get("CARDAPIOWEB_API_KEY")!.trim(), Accept: "application/json" }, signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status} em ${path.split("?")[0]}`);
  return await r.json();
}

type Desc = { sponsorship?: string; total?: number };
type Pag = { payment_method?: string; payment_type?: string; total?: number; payment_fee?: number };
// deno-lint-ignore no-explicit-any
const linha = (d: any) => ({
  cnpj: CNPJ, loja: LOJA, pedido_id: d.id, criado_em: d.created_at, status: d.status, tipo: d.order_type, canal: d.sales_channel,
  total: Number(d.total) || 0, taxa_entrega: Number(d.delivery_fee) || 0,
  desc_ifood: (d.discounts || []).filter((x: Desc) => x.sponsorship === "ifood").reduce((a: number, x: Desc) => a + (Number(x.total) || 0), 0),
  desc_loja: (d.discounts || []).filter((x: Desc) => x.sponsorship !== "ifood").reduce((a: number, x: Desc) => a + (Number(x.total) || 0), 0),
  pagamentos: (d.payments || []).map((x: Pag) => ({ m: x.payment_method || "", t: x.payment_type || "", v: Number(x.total) || 0, tx: Number(x.payment_fee) || 0 })),
  motivo: d.cancellation_reason || null,
  cli_id: d.customer?.id ?? null,
  cli_nome: d.customer?.name ?? null,
  cli_tel: d.customer?.phone ? String(d.customer.ddi || "") + String(d.customer.phone) : null,
  origem: d.customer_origin || null,
  entregador: d.driver_id ?? null,
  itens: (d.items || []).map((x: { name: string; quantity: number; total_price: number }) => ({ n: x.name, q: x.quantity, v: x.total_price })),
  atualizado_em: new Date().toISOString(),
});

async function lerNovos() {
  const lista = await get(`/orders?updated_since=${encodeURIComponent(fmt(new Date(Date.now() - 15 * 60e3)))}`);
  const arr = (Array.isArray(lista) ? lista : []) as { id: number; status: string; updated_at?: string }[];
  if (arr.length) {
    const { data: tem, error } = await sb.from("vendas").select("pedido_id,status,atualizado_em").eq("cnpj", CNPJ).eq("loja", LOJA).in("pedido_id", arr.map((o) => o.id));
    if (error) throw new Error("erro ao ler as vendas salvas");
    const ja = new Map((tem || []).map((r) => [Number(r.pedido_id), r]));
    // novo, com outro status, ou mexido depois da nossa leitura (item a mais, desconto)
    const falta = arr.filter((o) => {
      const v = ja.get(Number(o.id));
      return !v || v.status !== o.status || (!!o.updated_at && new Date(o.updated_at) > new Date(v.atualizado_em));
    }).slice(0, 30);
    const rows = [];
    for (let i = 0; i < falta.length; i += 5) {
      const lote = await Promise.all(falta.slice(i, i + 5).map((o) => get(`/orders/${o.id}`).catch(() => null)));
      for (const d of lote) if (d?.id) rows.push(linha(d));
    }
    if (rows.length) {
      const { error: e } = await sb.from("vendas").upsert(rows, { onConflict: "cnpj,pedido_id" });
      if (e) throw new Error("erro ao salvar");
    }
  }
  await sb.from("integracao_sync").update({ vivo_ok_em: new Date().toISOString() }).eq("cnpj", CNPJ);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "use POST" }, 405);
  const b = await req.json().catch(() => ({}));
  const totais = async () => {
    const { data, error } = await sb.rpc("meta_fecha_ano", { p_codigo: String(b?.codigo || "").slice(0, 40) });
    if (error) throw new Error(error.message);
    return data && { ...data, agora: Date.now() }; // hora certa para o relógio da TV
  };
  // mesas abertas e itens vendidos: se falhar, a tela segue só com o faturamento
  const extras = async () => {
    try {
      const { data, error } = await sb.rpc("meta_extras").abortSignal(AbortSignal.timeout(4000));
      if (error) throw new Error(error.message);
      return data;
    } catch (e) { console.error("extras:", (e as Error).message); return null; }
  };
  const responde = async (t: unknown) => json({ ...(t as object), extras: await extras() });
  try {
    const antes = await totais();
    if (!antes) return json(null); // código errado
    // a vez é disputada no próprio banco: só uma tela por vez chama o Cardápio Web
    const { data: vez } = await sb.from("integracao_sync").update({ vivo_em: new Date().toISOString() }).eq("cnpj", CNPJ)
      .or(`vivo_em.is.null,vivo_em.lt.${new Date(Date.now() - (b?.agora === true ? 2000 : 9000)).toISOString()}`).select("cnpj");
    if (!vez?.length) return responde(antes);
    try { await lerNovos(); } catch (e) { console.error("ao vivo:", (e as Error).message); return responde(antes); }
    return responde(await totais());
  } catch (e) {
    console.error((e as Error).message);
    return json({ erro: "não consegui ler agora" }, 500);
  }
});
