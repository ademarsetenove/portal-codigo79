// 02/01/2027 (pedido do Ademar): a agenda do dia no WhatsApp do consultor, ligada no botão WhatsApp do Calendário. Começa DESLIGADA.
// Separada da função whatsapp (que cuida dos clientes): não usa o saldo de mensagens de nenhum restaurante.
// Agendador (de hora em hora): POST {acao:'rodar'} com o header x-c79-cron. Consultor (login): {acao:'status'} e {acao:'testar', p: id da pessoa}.
// Outras pessoas (dados.pes, pedido do Ademar no mesmo dia): cada uma com a sua chave liga e desliga e só com as categorias escolhidas.
import { createClient } from "npm:@supabase/supabase-js@2";
import { type Ev, fone, type Item, naHora, para, type Pes, resumo, type Wa } from "./resumo.ts";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-c79-cron", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const TOKEN = Deno.env.get("WHATSAPP_TOKEN") || "", PHONE = Deno.env.get("WHATSAPP_PHONE_ID") || "", WABA = Deno.env.get("WHATSAPP_WABA_ID") || "";
const G = `https://graph.facebook.com/${Deno.env.get("WHATSAPP_API_VERSION") || "v23.0"}`;
// Texto fixo, aprovado pela Meta. Para mudar o texto é preciso um nome novo (_v2).
const MODELO = {
  name: "c79_agenda_dia",
  text: "Oi, tudo bem? Esta é a sua agenda de {{1}}: {{2}}. Você ligou este aviso no calendário do portal Código 79 e pode mudar o horário ou desligar por lá quando quiser. Bom trabalho!",
  ex: ["hoje, segunda, 11 de janeiro", "9h às 10h Reunião com fornecedor, João Pessoa • 14h às 15h30 Aula da mentoria em grupo"],
};
const MODELO2 = {
  name: "c79_agenda_equipe",
  text: "Oi, {{1}}, tudo bem? Esta é a agenda de {{2}} para {{3}}: {{4}}. Este aviso vem do calendário do portal Código 79. Se não quiser mais receber, é só avisar quem cuida da agenda. Obrigado!",
  ex: ["Davi", "Ademar", "hoje, segunda, 11 de janeiro", "9h às 10h Reunião com fornecedor, João Pessoa • 14h às 15h30 Aula da mentoria em grupo"],
};
type Sb = ReturnType<typeof createClient>;
type Erro = { error?: { message?: string } };
async function graph(path: string, body?: unknown) {
  const r = await fetch(G + path, { method: body ? "POST" : "GET", headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { ok: r.ok, j: await r.json().catch(() => ({})) };
}
// Situação do texto na Meta; se ainda não existe lá, envia para análise.
async function modelo(MODELO: { name: string; text: string; ex: string[] }) {
  const r = await graph(`/${WABA}/message_templates?fields=name,status&name=${MODELO.name}`);
  if (!r.ok) return { st: "ERRO", erro: (r.j as Erro).error?.message };
  const m = ((r.j as { data?: { name: string; status: string }[] }).data || []).find((x) => x.name === MODELO.name);
  if (m) return { st: m.status };
  const c = await graph(`/${WABA}/message_templates`, { name: MODELO.name, language: "pt_BR", category: "UTILITY", components: [{ type: "BODY", text: MODELO.text, example: { body_text: [MODELO.ex] } }] });
  return c.ok ? { st: (c.j as { status?: string }).status || "PENDING" } : { st: "ERRO", erro: (c.j as Erro).error?.message };
}
const agora = () => { const d = new Date(Date.now() - 3 * 3600e3); return { hoje: d.toISOString().slice(0, 10), hora: d.getUTCHours() }; }; // Paraíba, UTC-3
async function encontros(sb: Sb): Promise<Ev[]> {
  const { data } = await sb.from("consultor_dados").select("enc:dados->enc").eq("k", "cons").maybeSingle();
  const E = ((data as { enc?: Record<string, { d?: string; h?: string; dur?: number; modo?: string; onde?: string }> } | null)?.enc) || {}, ks = Object.keys(E);
  if (!ks.length) return [];
  const [{ data: cl }, { data: ex }] = await Promise.all([sb.from("clientes").select("cnpj,nome").in("cnpj", ks), sb.from("clientes_excluidos").select("cnpj").in("cnpj", ks)]);
  const fora = new Set((ex || []).map((x) => x.cnpj)), hm = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
  return (cl || []).filter((c) => !fora.has(c.cnpj) && E[c.cnpj]?.d).map((c) => {
    const e = E[c.cnpj]!, [h, m] = String(e.h || "15:00").split(":"), a = +h! * 60 + (+m! || 0);
    return { t: "Encontro: " + c.nome, d: e.d!, d2: e.d!, h: hm(a), h2: hm(Math.min(1439, a + (+(e.dur || 0) || 60))), loc: e.modo === "presencial" ? (e.onde || "Presencial") : "Online" };
  });
}
async function itens(sb: Sb, dono: string) {
  const L: Item[] = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await sb.from("cal_itens").select("id,tipo,dados").eq("dono", dono).is("apagado_em", null).order("id").range(i, i + 999);
    if (error) throw error;
    L.push(...(data as Item[])); if (data.length < 1000) return L;
  }
}
async function mandar(sb: Sb, dono: string, tel: string, chave: string, quem: string, name: string, params: string[]) {
  const { error } = await sb.from("cal_avisos").insert({ dono, chave, quem, status: "enviando" });
  if (error) return { ok: false, pulado: true, erro: "" }; // já foi
  const x = await graph(`/${PHONE}/messages`, { messaging_product: "whatsapp", to: tel, type: "template", template: { name, language: { code: "pt_BR" }, components: [{ type: "body", parameters: params.map((text) => ({ type: "text", text })) }] } });
  const erro = x.ok ? null : (x.j as Erro).error?.message || "Falha ao enviar";
  // Texto ainda em análise: apaga o registro para tentar de novo na próxima hora.
  if (erro && /13200[01]/.test(erro)) await sb.from("cal_avisos").delete().eq("dono", dono).eq("chave", chave);
  else await sb.from("cal_avisos").update({ status: x.ok ? "enviado" : "erro", erro }).eq("dono", dono).eq("chave", chave);
  return { ok: x.ok, erro: erro || "" };
}

// O dono do calendário (id "") e as outras pessoas, no mesmo formato.
const pessoas = (w: Wa): Pes[] => [{ id: "", tel: w.tel, on: w.on }, ...(Array.isArray(w.pes) ? w.pes : []).filter((p) => p && p.id).slice(0, 20)];
function montar(p: Pes, L: Item[], enc: Ev[], alvo: string, hoje: string) {
  if (!p.id) { const r = resumo(L, enc, alvo, hoje); return { n: r.n, name: MODELO.name, params: [r.quando, r.texto] }; }
  const f = para(p, L, enc), r = resumo(f.itens, f.enc, alvo, hoje), nome = String(p.n || "").trim().split(/\s+/)[0]!.slice(0, 40);
  return { n: r.n, name: MODELO2.name, params: [nome || "amigo", "Ademar", r.quando, r.texto] };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Método não permitido." }, 405);
  const url = Deno.env.get("SUPABASE_URL")!, sb = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  let b: { acao?: string; p?: string }; try { b = await req.json(); } catch { return json({ erro: "Pedido inválido." }, 400); }
  const conf = !!(TOKEN && PHONE && WABA), { hoje, hora } = agora();

  if (b.acao === "rodar" || b.acao === "modelo") {
    const { data: ok } = await sb.rpc("wa_cron_ok", { p: req.headers.get("x-c79-cron") || "" });
    if (!ok) return json({ erro: "Não autorizado." }, 401);
    if (!conf) return json({ ok: false, erro: "WhatsApp não configurado" });
    if (b.acao === "modelo") return json({ eu: await modelo(MODELO), outros: await modelo(MODELO2) });
    const { data: W, error } = await sb.from("cal_itens").select("dono,dados").eq("id", "wa").eq("tipo", "cfg").is("apagado_em", null);
    if (error) return json({ erro: error.message }, 500);
    let env = 0, err = 0, enc: Ev[] | null = null;
    for (const w of (W || []) as { dono: string; dados: Wa }[]) {
      try {
        const P = pessoas(w.dados).filter((p) => p.on && fone(p.tel)), A = naHora({ ...w.dados, on: P.length > 0 }, hora, hoje); if (!A.length) continue;
        const { data: p } = await sb.from("perfis").select("ativo").eq("user_id", w.dono).eq("papel", "consultor").maybeSingle();
        if (!p || p.ativo === false) continue;
        const L = await itens(sb, w.dono); enc ||= await encontros(sb);
        for (const p of P) for (const a of A) { const m = montar(p, L, enc, a.alvo, hoje); if (!m.n && !w.dados.livre) continue; const x = await mandar(sb, w.dono, fone(p.tel), `${a.quem}:${a.alvo}${p.id ? ":" + p.id : ""}`, a.quem + (p.id ? ":" + p.id : ""), m.name, m.params); if (x.ok) env++; else if (!("pulado" in x)) err++; }
      } catch (e) { console.error("agenda", e); err++; }
    }
    return json({ ok: true, enviados: env, erros: err });
  }

  const auth = req.headers.get("Authorization") || ""; if (!auth.startsWith("Bearer ")) return json({ erro: "Entre no portal primeiro." }, 401);
  const us = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false }, global: { headers: { Authorization: auth } } });
  const [{ data: u }, { data: eh }] = await Promise.all([us.auth.getUser(auth.slice(7)), us.rpc("eh_consultor")]);
  if (!u?.user || !eh) return json({ erro: "Só o consultor pode fazer isso." }, 403);
  const dono = u.user.id; if (!conf) return json({ conf: false, st: "" });
  if (b.acao === "status") {
    const [m, m2, { data: ul }] = await Promise.all([modelo(MODELO), modelo(MODELO2), sb.from("cal_avisos").select("quem,status,erro,criado_em").eq("dono", dono).in("quem", ["dia", "vesp", "teste"]).order("criado_em", { ascending: false }).limit(1).maybeSingle()]);
    return json({ conf: true, st: m.st, st2: m2.st, ultimo: ul });
  }
  if (b.acao === "testar") {
    const { count } = await sb.from("cal_avisos").select("chave", { count: "exact", head: true }).eq("dono", dono).like("quem", "teste%").gte("criado_em", new Date(Date.now() - 864e5).toISOString());
    if ((count || 0) >= 10) return json({ erro: "Você já mandou 10 testes nas últimas 24 horas." }, 429);
    const L = await itens(sb, dono), p = pessoas((L.find((i) => i.id === "wa")?.dados || {}) as Wa).find((x) => x.id === String(b.p || "")), tel = fone(p?.tel); if (!p || !tel) return json({ erro: "Escreva o número primeiro." }, 400);
    const m = montar(p, L, await encontros(sb), hoje, hoje);
    const x = await mandar(sb, dono, tel, "teste:" + Date.now(), p.id ? "teste:" + p.id : "teste", m.name, m.params);
    return x.ok ? json({ ok: true }) : json({ erro: /13200[01]/.test(x.erro) ? "A Meta ainda está analisando o texto. Tente de novo mais tarde." : "O WhatsApp recusou o envio: " + x.erro }, 400);
  }
  return json({ erro: "Ação desconhecida." }, 400);
});
