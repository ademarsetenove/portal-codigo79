// Lê a foto de uma nota fiscal (NF-e/DANFE ou cupom) e devolve os itens no mesmo formato do XML,
// para a conferência e a conciliação de nomes do estoque. Pedido do Ademar em 12/12.
// Precisa do segredo ANTHROPIC_API_KEY. Só aceita usuário logado (verify_jwt).
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    ok: { type: "boolean", description: "false se a imagem não for uma nota fiscal legível" },
    forn: { type: "string", description: "nome do emitente (fornecedor)" },
    cnpj: { type: "string", description: "CNPJ do emitente, só números, ou vazio" },
    num: { type: "string", description: "número da nota, ou vazio" },
    dt: { type: "string", description: "data de emissão AAAA-MM-DD, ou vazio" },
    it: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          cp: { type: "string", description: "código do produto na nota, ou vazio" },
          n: { type: "string", description: "descrição do produto exatamente como na nota" },
          q: { type: "number", description: "quantidade" },
          u: { type: "string", description: "unidade comercial em minúsculas (un, kg, cx, fd, pct, l...)" },
          vu: { type: "number", description: "valor unitário" },
          vt: { type: "number", description: "valor total do item" },
        },
        required: ["cp", "n", "q", "u", "vu", "vt"],
      },
    },
  },
  required: ["ok", "forn", "cnpj", "num", "dt", "it"],
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "método" }, 405);
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) return json({ erro: "sem_chave" }, 503);
  // só quem está logado no portal (a chave anon sozinha não basta)
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
  });
  const { data: u } = await sb.auth.getUser();
  if (!u?.user) return json({ erro: "login" }, 401);
  let body: { img?: string; mt?: string };
  try { body = await req.json(); } catch { return json({ erro: "corpo" }, 400); }
  const img = String(body.img || "");
  const mt = ["image/jpeg", "image/png", "image/webp"].includes(String(body.mt)) ? String(body.mt) : "image/jpeg";
  if (!img || img.length > 7_000_000) return json({ erro: "imagem" }, 400);
  // cota do mês (plano) e pacote extra, decisão do Ademar em 12/12
  const { data: tipo } = await sb.rpc("nota_foto_reservar");
  if (!tipo) return json({ erro: "login" }, 401);
  if (tipo === "fim") {
    const { data: sd } = await sb.rpc("nota_foto_saldo");
    return json({ erro: "limite", saldo: sd }, 402);
  }
  try {
    const client = new Anthropic({ apiKey: key });
    const r = await client.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: mt, data: img } },
          { type: "text", text: "Esta é a foto de uma nota fiscal de compra de um restaurante no Brasil. Leia o emitente e cada item da tabela de produtos. Copie a descrição como está escrita, sem corrigir. Números com vírgula decimal viram número normal (12,50 = 12.5). Se um valor não estiver legível, use 0 ou vazio. Se a imagem não for uma nota, devolva ok false e a lista vazia." },
        ],
      }],
    } as never);
    // deno-lint-ignore no-explicit-any
    const t = (r as any).content?.find((b: { type: string }) => b.type === "text")?.text || "";
    const o = JSON.parse(t);
    if (!o.ok) await sb.rpc("nota_foto_estornar", { t: tipo });
    const { data: sd } = await sb.rpc("nota_foto_saldo");
    return json({ ...o, saldo: sd });
  } catch (e) {
    await sb.rpc("nota_foto_estornar", { t: tipo });
    return json({ erro: "falha", msg: String((e as Error)?.message || e).slice(0, 200) }, 502);
  }
});
