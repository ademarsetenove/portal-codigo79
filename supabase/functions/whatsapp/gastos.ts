// Gastos pelo WhatsApp: o dono (ou quem ele liberar) manda a foto do comprovante,
// o Tito lê valor, data e estabelecimento e pergunta a categoria numa lista.
import Anthropic from "npm:@anthropic-ai/sdk";
import type { createClient } from "npm:@supabase/supabase-js@2";
type Sb = ReturnType<typeof createClient>;

const TOKEN = Deno.env.get("WHATSAPP_TOKEN") || "";
const PHONE = Deno.env.get("WHATSAPP_PHONE_ID") || "";
const VER = Deno.env.get("WHATSAPP_API_VERSION") || "v23.0";
const G = `https://graph.facebook.com/${VER}`;
const AKEY = Deno.env.get("ANTHROPIC_API_KEY") || "";
const MODELO = "claude-haiku-5-5";

// Categorias padrão (iguais às do portal), usadas quando o restaurante ainda não abriu o financeiro.
const PADRAO: { n: string; g: string; t: string }[] = [
  ["Pessoal", "f", ["Salários", "Pró-labore", "Encargos (INSS, FGTS)", "Vale-transporte", "Alimentação da equipe", "Férias e 13º", "Rescisões"]],
  ["Pessoal extra", "v", ["Diaristas e freelancers", "Horas extras", "Motoboys próprios"]],
  ["Ocupação", "f", ["Aluguel", "Condomínio", "IPTU"]],
  ["Contas da casa", "f", ["Energia", "Água", "Gás", "Internet e telefone"]],
  ["Taxas de venda", "v", ["Taxas do iFood e apps", "Taxas de cartão e Pix", "Cupons pagos pela loja", "Entregas terceirizadas"]],
  ["Impostos", "v", ["Simples Nacional (DAS)", "Outros impostos"]],
  ["Administrativo", "f", ["Contador", "Sistemas", "Banco e tarifas", "Material de escritório"]],
  ["Manutenção", "f", ["Conserto de equipamentos", "Manutenção predial", "Dedetização"]],
  ["Veículos e deslocamento", "v", ["Combustível", "Manutenção do veículo", "Estacionamento e pedágio", "Uber"]],
  ["Marketing", "v", ["Tráfego pago", "Agência ou social media", "Brindes e ações"]],
  ["Limpeza e uniformes", "v", ["Material de limpeza", "Uniformes"]],
  ["Fora do resultado", "x", ["Empréstimos (parcela)", "Investimentos (equipamento, reforma)", "Retirada dos sócios"]],
  ["Insumos (vão para o CMV)", "c", ["Fornecedores de insumos"]],
].flatMap(([g, t, L]) => (L as string[]).map((n) => ({ n, g: g as string, t: t as string })));

const norm = (s: string) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
const brl = (v: number) => "R$ " + v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dBR = (d: string) => d.split("-").reverse().slice(0, 2).join("/");
const hoje = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const chave = (tel: string) => { const d = tel.replace(/\D/g, ""); return d.slice(0, 4) + d.slice(-8); }; // 55 + DDD + 8 últimos (o 9 extra some em alguns números)

async function graph(path: string, body: unknown) {
  const r = await fetch(G + path, { method: "POST", headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return r.ok;
}
const texto = (to: string, t: string) => graph(`/${PHONE}/messages`, { messaging_product: "whatsapp", to, type: "text", text: { body: t } });

async function baixarMidia(id: string) {
  const r = await fetch(`${G}/${id}`, { headers: { Authorization: `Bearer ${TOKEN}` } });
  if (!r.ok) return null;
  const m = await r.json() as { url?: string; mime_type?: string };
  if (!m.url) return null;
  const f = await fetch(m.url, { headers: { Authorization: `Bearer ${TOKEN}` } });
  if (!f.ok) return null;
  const buf = new Uint8Array(await f.arrayBuffer());
  return { buf, mime: (m.mime_type || f.headers.get("content-type") || "image/jpeg").split(";")[0] };
}
function b64(u: Uint8Array) { let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); }

type Leitura = { valor: number | null; data: string | null; estab: string; categoria: string };
async function ler(buf: Uint8Array, mime: string, cats: string[]): Promise<Leitura | null> {
  if (!AKEY) return null;
  const client = new Anthropic({ apiKey: AKEY });
  const midia = mime === "application/pdf"
    ? { type: "document" as const, source: { type: "base64" as const, media_type: "application/pdf" as const, data: b64(buf) } }
    : { type: "image" as const, source: { type: "base64" as const, media_type: (["image/png", "image/webp", "image/gif"].includes(mime) ? mime : "image/jpeg") as "image/jpeg", data: b64(buf) } };
  try {
    const r = await client.messages.create({
      model: MODELO, max_tokens: 1024, output_config: { effort: "low" },
      system: "Você lê comprovantes de pagamento de restaurantes brasileiros (Pix, boleto, cupom fiscal, nota, recibo, comprovante de cartão). Responda só com um JSON.",
      messages: [{ role: "user", content: [midia, { type: "text", text:
        `Leia este comprovante e devolva só este JSON: {"valor": número total pago em reais (ex.: 180.5) ou null se não achar, "data": "AAAA-MM-DD" da data do pagamento ou null, "estab": nome curto de quem recebeu o dinheiro (empresa ou pessoa), "categoria": a categoria mais provável desta lista, escrita igual: ${cats.join(" | ")}}` }] }],
    });
    if (r.stop_reason === "refusal") return null;
    const t = r.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    const j = JSON.parse((t.match(/\{[\s\S]*\}/) || ["{}"])[0]);
    const v = typeof j.valor === "number" ? j.valor : parseFloat(String(j.valor ?? "").replace(/[^\d,.-]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
    const d = /^\d{4}-\d{2}-\d{2}$/.test(String(j.data)) ? String(j.data) : null;
    return { valor: isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : null, data: d, estab: String(j.estab || "").slice(0, 80), categoria: cats.includes(j.categoria) ? j.categoria : "" };
  } catch (e) { console.error("leitura", e); return null; }
}

async function categorias(sb: Sb, cnpj: string) {
  const { data: est } = await sb.from("estado").select("dados").eq("cnpj", cnpj).maybeSingle();
  const fz = (est?.dados as { fz?: { cats?: { n: string; g: string; t: string }[]; gas?: { cat: string }[] } })?.fz;
  const cats = fz?.cats?.length ? fz.cats.slice() : PADRAO.slice();
  PADRAO.filter((c) => c.g === "Veículos e deslocamento").forEach((c) => { if (!cats.some((x) => x.n === c.n)) cats.push(c); });
  const cnt: Record<string, number> = {};
  (fz?.gas || []).forEach((x) => { cnt[x.cat] = (cnt[x.cat] || 0) + 1; });
  return { cats, cnt };
}

// Lista do WhatsApp: no máximo 10 linhas, título até 24 letras.
async function perguntarCategoria(to: string, row: { id: string; valor: number; data: string; estab: string; sug: string }, cats: { n: string }[], cnt: Record<string, number>) {
  const usados = Object.keys(cnt).filter((n) => cats.some((c) => c.n === n)).sort((a, b) => cnt[b] - cnt[a]);
  const base = ["Combustível", "Diaristas e freelancers", "Energia", "Gás", "Material de limpeza", "Manutenção do veículo", "Conserto de equipamentos", "Água"];
  const op: string[] = [];
  [row.sug, ...usados, ...base].forEach((n) => { if (n && !op.includes(n) && cats.some((c) => c.n === n) && op.length < 9) op.push(n); });
  const linhas: { id: string; title: string; description?: string }[] = op.map((n, i) => ({ id: `g:${row.id}:${i}`, title: n.length > 24 ? n.slice(0, 23) + "…" : n, ...(n === row.sug ? { description: "Sugestão do Tito" } : {}) }));
  linhas.push({ id: `g:${row.id}:o`, title: "Outra categoria", description: "Você escreve o nome" });
  const corpo = `Achei ${brl(row.valor)}${row.estab ? ` em ${row.estab}` : ""}, no dia ${dBR(row.data)}.\nEm qual categoria do DRE eu lanço?`;
  await graph(`/${PHONE}/messages`, { messaging_product: "whatsapp", to, type: "interactive", interactive: { type: "list", body: { text: corpo }, footer: { text: "Para cancelar, escreva cancelar" }, action: { button: "Escolher categoria", sections: [{ title: "Categorias", rows: linhas }] } } });
  return op;
}

async function lancar(sb: Sb, to: string, id: string, cat: string) {
  const { data: r } = await sb.from("wa_gastos").update({ status: "lancado", cat, atualizado_em: new Date().toISOString() }).eq("id", id).in("status", ["categoria", "texto"]).select("valor,data,estab").maybeSingle();
  if (!r) return;
  await texto(to, cat
    ? `Lançado: ${brl(+r.valor)} em ${cat}, dia ${dBR(r.data)}. Já está no DRE do portal, com a foto do comprovante.`
    : `Lancei ${brl(+r.valor)} como "Para conferir". Escolha a categoria no portal, em Financeiro > Lançamentos.`);
}

export async function webhook(sb: Sb, body: Record<string, unknown>) {
  const entries = (body.entry as { changes?: { value?: { messages?: Record<string, unknown>[] } }[] }[]) || [];
  for (const e of entries) for (const ch of e.changes || []) for (const m of ch.value?.messages || []) {
    try { await mensagem(sb, m); } catch (err) { console.error("wa msg", err); }
  }
}

async function mensagem(sb: Sb, m: Record<string, unknown>) {
  const from = String(m.from || ""), tipo = String(m.type || ""), wamid = String(m.id || "");
  if (!from) return;
  // Só quem o dono liberou para lançar gastos (e que aceitou receber mensagens).
  const { data: cts } = await sb.from("wa_contatos").select("id,cnpj,nome,telefone,tipos,aceite_em,recusa_em").contains("tipos", ["gastos"]).not("aceite_em", "is", null).is("recusa_em", null);
  const ct = (cts || []).find((c) => chave(c.telefone) === chave(from));
  if (!ct) return; // número desconhecido: não responde
  const to = ct.telefone;

  if (tipo === "image" || tipo === "document") {
    const md = (m[tipo] as { id?: string; mime_type?: string }) || {};
    if (tipo === "document" && md.mime_type !== "application/pdf") { await texto(to, "Mande a foto do comprovante ou o PDF, por favor."); return; }
    const { data: row, error } = await sb.from("wa_gastos").insert({ cnpj: ct.cnpj, contato_id: ct.id, telefone: to, wamid, status: "lendo", quem: ct.nome }).select("id").single();
    if (error || !row) return; // repetida (a Meta reenviou)
    const mid = md.id ? await baixarMidia(md.id) : null;
    if (!mid) { await sb.from("wa_gastos").update({ status: "cancelado" }).eq("id", row.id); await texto(to, "Não consegui abrir a foto. Pode mandar de novo?"); return; }
    const path = `${ct.cnpj}/wa-${row.id}.${mid.mime === "application/pdf" ? "pdf" : "jpg"}`;
    await sb.storage.from("comprovantes").upload(path, mid.buf, { contentType: mid.mime, upsert: true });
    const { cats, cnt } = await categorias(sb, ct.cnpj);
    const L = await ler(mid.buf, mid.mime, cats.filter((c) => c.t !== "c").map((c) => c.n));
    const data = L?.data && L.data <= hoje() && L.data >= new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 10) ? L.data : hoje();
    await sb.from("wa_gastos").update({ media_path: path, data, estab: L?.estab || null, sug: L?.categoria || null, valor: L?.valor ?? null, status: L?.valor ? "categoria" : "valor", atualizado_em: new Date().toISOString() }).eq("id", row.id);
    if (!L?.valor) { await texto(to, AKEY ? "Recebi o comprovante, mas não consegui ler o valor. Me diga quanto foi (ex.: 180,50)." : "Recebi o comprovante. Me diga o valor (ex.: 180,50) e eu pergunto a categoria."); return; }
    const op = await perguntarCategoria(to, { id: row.id, valor: L.valor, data, estab: L.estab, sug: L.categoria }, cats, cnt);
    await sb.from("wa_gastos").update({ opcoes: op }).eq("id", row.id);
    return;
  }

  if (tipo === "interactive") {
    const it = m.interactive as { list_reply?: { id?: string } } | undefined;
    const mt = String(it?.list_reply?.id || "").match(/^g:([0-9a-f-]{36}):(\d+|o)$/);
    if (!mt) return;
    const { data: row } = await sb.from("wa_gastos").select("id,status,opcoes,cnpj").eq("id", mt[1]).eq("cnpj", ct.cnpj).maybeSingle();
    if (!row || row.status !== "categoria") { await texto(to, "Esse gasto já foi lançado."); return; }
    if (mt[2] === "o") { await sb.from("wa_gastos").update({ status: "texto" }).eq("id", row.id); await texto(to, "Escreva o nome da categoria (ex.: Contador, Gás, Uniformes)."); return; }
    const cat = (row.opcoes as string[] || [])[+mt[2]];
    if (cat) await lancar(sb, to, row.id, cat);
    return;
  }

  if (tipo === "text") {
    const t = String((m.text as { body?: string })?.body || "").trim();
    const desde = new Date(Date.now() - 864e5).toISOString();
    const { data: ab } = await sb.from("wa_gastos").select("id,status,valor,data,estab,sug").eq("telefone", to).in("status", ["valor", "categoria", "texto"]).gte("criado_em", desde).order("criado_em", { ascending: false }).limit(1);
    const row = ab?.[0];
    if (row && /^cancel/i.test(norm(t))) { await sb.from("wa_gastos").update({ status: "cancelado" }).eq("id", row.id); await texto(to, "Cancelado. Nada foi lançado."); return; }
    if (row?.status === "valor") {
      const s = t.replace(/[^\d,.]/g, ""), v = parseFloat(/,\d{1,2}$/.test(s) ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, ""));
      if (!(v > 0)) { await texto(to, "Não entendi o valor. Escreva só o número, por exemplo 180,50."); return; }
      const valor = Math.round(v * 100) / 100;
      await sb.from("wa_gastos").update({ valor, status: "categoria" }).eq("id", row.id);
      const { cats, cnt } = await categorias(sb, ct.cnpj);
      const op = await perguntarCategoria(to, { id: row.id, valor, data: row.data, estab: row.estab || "", sug: row.sug || "" }, cats, cnt);
      await sb.from("wa_gastos").update({ opcoes: op }).eq("id", row.id);
      return;
    }
    if (row?.status === "texto" || row?.status === "categoria") {
      const { cats } = await categorias(sb, ct.cnpj);
      const q = norm(t), achou = cats.find((c) => norm(c.n) === q) || cats.find((c) => norm(c.n).includes(q) && q.length >= 3) || cats.find((c) => q.includes(norm(c.n).split(" ")[0]) && norm(c.n).split(" ")[0].length >= 4);
      if (row.status === "categoria" && !achou) { await texto(to, "Toque em \"Escolher categoria\" na mensagem anterior, ou escreva o nome da categoria."); return; }
      if (row.status === "categoria") await sb.from("wa_gastos").update({ status: "texto" }).eq("id", row.id);
      await lancar(sb, to, row.id, achou ? achou.n : "");
      return;
    }
    await texto(to, "Oi! Para lançar um gasto no DRE, mande a foto do comprovante (ou o PDF). Eu leio o valor e pergunto a categoria.");
  }
}
