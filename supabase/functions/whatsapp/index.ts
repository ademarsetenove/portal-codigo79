// WhatsApp da Código 79 (Cloud API oficial da Meta).
// Público: GET ?t=<token> e POST {t, resp} para a pessoa aceitar ou recusar receber mensagens.
// Dono (login): POST {acao:'status'} e POST {acao:'enviar', ids, tipo, texto}.
// Agendador (de hora em hora): POST {acao:'lembretes'} com o header x-c79-cron. Cada pessoa recebe no horário dela (hora, de Fortaleza); se uma rodada falhar, as 2 horas seguintes ainda mandam.
import { createClient } from "npm:@supabase/supabase-js@2";
import { webhook } from "./gastos.ts";
declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };

const APP_SECRET = Deno.env.get("WHATSAPP_APP_SECRET") || "";
const VERIFY = Deno.env.get("WHATSAPP_VERIFY_TOKEN") || "";
async function assinaturaOk(raw: string, sig: string) {
  if (!APP_SECRET || !sig.startsWith("sha256=")) return false;
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(APP_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const h = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(raw)));
  const hex = [...h].map((b) => b.toString(16).padStart(2, "0")).join("");
  const a = sig.slice(7);
  if (a.length !== hex.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ hex.charCodeAt(i);
  return d === 0;
}

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-c79-cron, x-hub-signature-256",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

const TOKEN = Deno.env.get("WHATSAPP_TOKEN") || "";
const PHONE = Deno.env.get("WHATSAPP_PHONE_ID") || "";
const WABA = Deno.env.get("WHATSAPP_WABA_ID") || "";
const VER = Deno.env.get("WHATSAPP_API_VERSION") || "v23.0";
const G = `https://graph.facebook.com/${VER}`;
const SITE = "portalcodigo79.com.br";
const configurado = () => !!(TOKEN && PHONE && WABA);

// 19/12 (pedido do Ademar): textos no tom caloroso e "do restaurante [nome]" no lugar de "da/na [nome]", que não serve para todo nome.
// Nome com _v2 porque a Meta não deixa editar um modelo em análise nem reaproveitar o nome de um apagado.
const MODELOS: { name: string; text: string; ex: string[] }[] = [
  // 19/12: a Meta recusou o "teste" puro (sem finalidade de utilidade); virou a confirmação do cadastro.
  { name: "c79_cadastro", text: "Oi, {{1}}, tudo bem? Seu cadastro para receber os avisos do restaurante {{2}} por este WhatsApp está confirmado. Por aqui chegam os lembretes de contagem do estoque e os recados da equipe. Se não quiser mais receber, é só avisar o responsável. Obrigado!", ex: ["Maria", "Burgueria Sete Nove"] },
  { name: "c79_recado_v2", text: "Oi, {{1}}, tudo bem? Tem um recado do restaurante {{2}} para você: {{3}}. Qualquer dúvida, por favor, fale com a equipe. Obrigado!", ex: ["Maria", "Burgueria Sete Nove", "a contagem do estoque de hoje fica para as 15h"] },
  { name: "c79_contagem_v2", text: "Oi, {{1}}, tudo bem? Hoje é dia de contar o estoque do restaurante {{2}}: {{3}}. É com a contagem em dia que a gente sabe o que comprar e o custo real dos pratos. Por favor, faça pelo portal em " + SITE + ". Muito obrigado!", ex: ["Maria", "Burgueria Sete Nove", "Curva A e Bebidas"] },
  { name: "c79_zerados_v2", text: "Oi, {{1}}, tudo bem? No estoque do restaurante {{2}}, {{3}} itens estão zerados e {{4}} estão abaixo do mínimo. Por favor, confira no portal em " + SITE + " o que precisa comprar, para não faltar nada. Obrigado!", ex: ["Maria", "Burgueria Sete Nove", "5", "12"] },
  // Véspera do inventário do dia 1º (17/12, pedido do Ademar): vai no último dia do mês para quem recebe avisos de contagem
  { name: "c79_inv_mes_v2", text: "Oi, {{1}}, tudo bem? Amanhã é dia 1º e é dia de fazer o inventário do restaurante {{2}} para começar o mês. É com ele que o CMV e o resultado do mês fecham certinho. Por favor, reserve um tempinho amanhã e faça a contagem pelo portal em " + SITE + ". Muito obrigado!", ex: ["Davi", "Burgueria Sete Nove"] },
  // Alerta de nota baixa do NPS da Sete9 Cozinhas (enviado pela função nps para quem cuida do salão ou da cozinha)
  { name: "c79_nps_alerta_v2", text: "Oi, {{1}}, tudo bem? Chegou uma avaliação baixa no restaurante {{2}}, canal {{3}}: nota {{4}}, motivo {{5}}. O cliente escreveu: {{6}}. Por favor, entre em contato com ele e registre o que foi feito na plataforma, na aba Clientes. Obrigado!", ex: ["Marcos", "Burgueria 79", "Delivery próprio", "3", "Temperatura", "chegou frio e demorou"] },
  // 20/12 (pedido do Ademar): avisos ligados em cada página pelo dono ("Avisar no WhatsApp?"), sempre desligados até ele ligar.
  { name: "c79_pedido", text: "Oi, {{1}}, tudo bem? Hoje chega o pedido de {{2}} no restaurante {{3}}. Por favor, confira e dê entrada no portal em " + SITE + ". Obrigado!", ex: ["Davi", "Distribuidora Litoral", "Burgueria Sete Nove"] },
  { name: "c79_checklist", text: "Oi, {{1}}, tudo bem? Hoje tem o checklist {{2}} no restaurante {{3}}, até {{4}}. Por favor, faça pelo portal em " + SITE + ". Obrigado!", ex: ["Clara", "Abertura da cozinha", "Burgueria Sete Nove", "10h"] },
  { name: "c79_escala", text: "Oi, {{1}}, tudo bem? Sua escala da semana no restaurante {{2}} está pronta: {{3}}. Qualquer dúvida, fale com o responsável. Obrigado!", ex: ["Rita", "Burgueria Sete Nove", "seg manhã, ter folga, qua noite"] },
  // 20/12: texto novo pedido pelo Ademar (o c79_caixa ficou em análise na Meta e não pode ser editado).
  { name: "c79_caixa_v2", text: "Oi, {{1}}, tudo bem? Não esqueça de fazer o fechamento do caixa de hoje no restaurante {{2}}, lançando todas as saídas no portal em " + SITE + ". Obrigado!", ex: ["Rita", "Burgueria Sete Nove"] },
  { name: "c79_desperdicio", text: "Oi, {{1}}, tudo bem? Ainda não tem o desperdício de hoje no restaurante {{2}}. Por favor, lance pelo portal em " + SITE + ", ou toque em \"Não teve\". Obrigado!", ex: ["Rita", "Burgueria Sete Nove"] },
  // 21/12 (pedido do Ademar): convite e lembrete da cotação para os fornecedores, pelo número oficial.
  { name: "c79_cotacao", text: "Oi, {{1}}, tudo bem? O restaurante {{2}} abriu uma nova cotação ({{3}}) e gostaria muito de receber os seus preços. Por favor, preencha até {{4}} pelo link {{5}} . É rapidinho e ajuda a gente a fechar as compras da semana. Obrigado!", ex: ["Henrique", "Burgueria Sete Nove", "Hortifruti da semana", "terça, 23/12, às 18h", "https://portalcodigo79.com.br/#forn/exemplo"] },
  { name: "c79_cotacao_lembrete", text: "Oi, {{1}}, tudo bem? A cotação {{2}} do restaurante {{3}} fecha {{4}} e ainda não recebemos os seus preços. Se puder, por favor, preencha pelo link {{5}} . Obrigado!", ex: ["Henrique", "Hortifruti da semana", "Burgueria Sete Nove", "hoje às 18h", "https://portalcodigo79.com.br/#forn/exemplo"] },
];
const TIPO_MODELO: Record<string, string> = { teste: "c79_cadastro", recado: "c79_recado_v2", contagem: "c79_contagem_v2", zerados: "c79_zerados_v2", inv_mes: "c79_inv_mes_v2", nps: "c79_nps_alerta_v2", pedido: "c79_pedido", checklist: "c79_checklist", escala: "c79_escala", caixa: "c79_caixa_v2", desperdicio: "c79_desperdicio", cotacao: "c79_cotacao", cotacao_lembrete: "c79_cotacao_lembrete" };

const limpa = (s: unknown, n = 400) => String(s ?? "").replace(/[\r\n\t]+/g, " ").replace(/ {4,}/g, "   ").trim().slice(0, n);

async function graph(path: string, init?: RequestInit) {
  const r = await fetch(G + path, { ...init, headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json", ...(init?.headers || {}) } });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, j };
}

async function modelos(criar: boolean) {
  const { ok, j } = await graph(`/${WABA}/message_templates?fields=name,status,language,category&limit=200`);
  if (!ok) return { erro: (j as { error?: { message?: string } })?.error?.message || "Não consegui ler os modelos.", lista: [] as unknown[] };
  const lista = ((j as { data?: { name: string; status: string; language: string }[] }).data || []).filter((m) => MODELOS.some((x) => x.name === m.name));
  if (criar) {
    for (const m of MODELOS) {
      if (lista.some((x) => x.name === m.name)) continue;
      const r = await graph(`/${WABA}/message_templates`, {
        method: "POST",
        body: JSON.stringify({ name: m.name, language: "pt_BR", category: "UTILITY", components: [{ type: "BODY", text: m.text, example: { body_text: [m.ex] } }] }),
      });
      lista.push({ name: m.name, status: r.ok ? "PENDING" : "ERRO", language: "pt_BR" });
    }
  }
  return { lista };
}

type Sb = ReturnType<typeof createClient>;
// Pacotes de mensagens (19/12): sem saldo, não envia (decisão do Ademar: parar na hora).
const SEM_SALDO = "O saldo de mensagens do WhatsApp acabou. Compre um pacote em WhatsApp da equipe para voltar a enviar.";
async function temSaldo(sb: Sb, cnpj: string, n = 1) {
  const { data, error } = await sb.rpc("wa_pode", { p_cnpj: cnpj, p_n: n });
  return !error && data === true;
}
async function enviar(sb: Sb, cnpj: string, ct: { id: string | null; telefone: string }, tipo: string, params: string[], chave?: string, rotulo?: string) {
  const name = TIPO_MODELO[tipo];
  if (!(await temSaldo(sb, cnpj))) return { ok: false, semSaldo: true, erro: SEM_SALDO };
  const texto = rotulo || params.join(" | ");
  if (chave) {
    const { error } = await sb.from("wa_envios").insert({ cnpj, contato_id: ct.id, tipo, chave, status: "enviando", texto });
    if (error) return { ok: false, pulado: true };
  }
  const { ok, j } = await graph(`/${PHONE}/messages`, {
    method: "POST",
    body: JSON.stringify({
      messaging_product: "whatsapp", to: ct.telefone, type: "template",
      template: { name, language: { code: "pt_BR" }, components: [{ type: "body", parameters: params.map((t) => ({ type: "text", text: limpa(t) || "-" })) }] },
    }),
  });
  const erro = ok ? null : ((j as { error?: { message?: string } })?.error?.message || "Falha ao enviar");
  const wamid = ok ? (j as { messages?: { id: string }[] }).messages?.[0]?.id || null : null;
  const reg = { status: ok ? "enviado" : "erro", erro, wamid };
  if (chave) await sb.from("wa_envios").update(reg).eq("chave", chave);
  else await sb.from("wa_envios").insert({ cnpj, contato_id: ct.id, tipo, texto, ...reg });
  return { ok, erro };
}

// Data e dia da semana em Fortaleza (UTC-3, sem horário de verão).
function hojeFor() {
  const d = new Date(Date.now() - 3 * 3600e3);
  const ymd = d.toISOString().slice(0, 10);
  const t0 = Date.parse(ymd + "T00:00:00-03:00");
  const fimMes = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  return { ymd, dow: d.getUTCDay(), t0, hora: d.getUTCHours(), dia: d.getUTCDate(), fimMes };
}
type Grp = { n?: string; fr?: string; dias?: number[]; last?: number; hr?: string };
// 26/12 (pedido do Ademar), igual ao portal: até as 5h ainda é a contagem da noite anterior, e a contagem feita mais de 6 h antes do horário não fecha o dia.
function valeDesde(g: Grp, h: ReturnType<typeof hojeFor>) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(g.hr || "")), v = m ? (+m[1]! * 60 + +m[2]!) * 6e4 : 0;
  return h.hora < 5 ? h.t0 : h.t0 + Math.max(5 * 36e5, v - 6 * 36e5);
}
function devida(g: Grp, h: ReturnType<typeof hojeFor>) {
  const last = g.last || 0;
  if (g.fr === "dia") return last < valeDesde(g, h);
  if (g.fr === "sem") return (g.dias && g.dias.length ? g.dias : [1]).includes(h.dow) && last < valeDesde(g, h);
  if (g.fr === "quinz" || g.fr === "mes") { if (!last) return true; return last + (g.fr === "quinz" ? 15 : 30) * 864e5 <= Date.now(); }
  return false;
}
// 02/01/2027 (pedido do Ademar): "Loja fechada até o dia X" (est.fch no portal, dias incluídos). Nesses dias nenhum lembrete sai, e o que caiu num dia fechado não é cobrado depois.
type Fch = { de?: string; ate?: string }[];
const fechada = (F: Fch | undefined, ymd: string) => Array.isArray(F) && F.some((x) => !!x?.de && !!x?.ate && x.de <= ymd && ymd <= x.ate);
const ymdFor = (t: number) => new Date(t - 3 * 3600e3).toISOString().slice(0, 10);
type Inv = { fr?: string; dia?: number; last?: number };
function invDevido(v: Inv | undefined, h: ReturnType<typeof hojeFor>, F?: Fch) {
  const i = v || { fr: "sem", dia: 1, last: 0 }, last = i.last || 0;
  if ((i.fr || "sem") === "sem") { const d0 = h.t0 - ((h.dow - (i.dia ?? 1) + 7) % 7) * 864e5; return last < d0 && !fechada(F, ymdFor(d0)); }
  if (!last) return true;
  return last + (i.fr === "quinz" ? 15 : 30) * 864e5 <= Date.now();
}
const lista = (a: string[]) => a.length <= 1 ? (a[0] || "") : a.slice(0, -1).join(", ") + " e " + a[a.length - 1];

// 20/12 (pedido do Ademar): cada aviso é ligado pelo dono na página dele (estado.dados.wav) e começa DESLIGADO.
// wav = { contagem: {on, ids, hr}, zerados: {on, ids, hr}, pedido: {on, ids, hr}, checklist: {on, ids, hr}, escala: {on, ids, hr, dia} }
// ids = contatos que recebem (quando a página não tem a pessoa certa). Pedido e checklist vão para quem recebe / o responsável, se essa pessoa estiver no WhatsApp.
type GrpW = Grp & { id?: string; wa?: boolean; resp?: string; hr?: string };
type Av = { on?: boolean; ids?: string[]; hr?: number; dia?: number };
type Ct = { id: string; cnpj: string; nome: string; telefone: string; tipos: string[] };
const DS = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];
const TN: Record<string, string> = { F: "folga", M: "manhã", T: "tarde", N: "noite", D: "dobra", "1": "turma 1", "2": "turma 2", "3": "turma 3" };
const nrm = (s: unknown) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
const mesmo = (a: unknown, b: unknown) => { const x = nrm(a), y = nrm(b); return !!x && !!y && (x === y || x.split(" ")[0] === y.split(" ")[0]); };
const tel8 = (t: unknown) => String(t ?? "").replace(/\D/g, "").slice(-8);

async function lembretes(sb: Sb) {
  if (!configurado()) return { ok: false, erro: "WhatsApp não configurado" };
  const h = hojeFor();
  const hrOk = (a?: Av) => { const x = Number(a?.hr ?? 8); return !!a?.on && x <= h.hora && x >= h.hora - 2; };
  const { data: todos } = await sb.from("wa_contatos").select("id,cnpj,nome,telefone,tipos").not("aceite_em", "is", null).is("recusa_em", null);
  const porCnpj: Record<string, Ct[]> = {};
  (todos || []).forEach((c) => { (porCnpj[c.cnpj] ||= []).push(c as Ct); });
  let env = 0, err = 0, semSaldo = 0;
  const conta = (r: { ok: boolean }) => { if (r.ok) env++; else if ("semSaldo" in r) semSaldo++; else if (!("pulado" in r)) err++; };
  for (const cnpj of Object.keys(porCnpj)) {
    const cts = porCnpj[cnpj]!;
    const { data: est } = await sb.from("estado").select("dados").eq("cnpj", cnpj).maybeSingle();
    const D = (est?.dados || {}) as Record<string, unknown>;
    const W = (D.wav || {}) as Record<string, Av>;
    const E = (D.est || {}) as { it?: { q?: number; min?: number }[]; grp?: GrpW[]; inv?: Inv; fch?: Fch };
    // Antes das 5h ainda é o dia anterior, como nas contagens.
    if (fechada(E.fch, ymdFor(h.hora < 5 ? h.t0 - 1 : h.t0))) continue;
    // 20/12 (pedido do Ademar): cada grupo de contagem tem o seu "Avisar no WhatsApp?" (g.wa), para quem conta (g.resp), no horário da contagem (g.hr).
    const hrG = (g: GrpW) => { const x = parseInt(String(g.hr || "08"), 10); return isFinite(x) && x <= h.hora && x >= h.hora - 2; };
    const gWa = (E.grp || []).filter((g) => g.wa && g.resp && devida(g, h) && hrG(g));
    if (!gWa.length && !Object.keys(W).some((k) => hrOk(W[k]))) continue;
    if (!(await temSaldo(sb, cnpj))) { semSaldo++; continue; }
    const { data: cli } = await sb.from("clientes").select("nome").eq("cnpj", cnpj).maybeSingle();
    const rest = cli?.nome || "sua empresa";
    const doPainel = (a?: Av) => cts.filter((c) => (a?.ids || []).includes(c.id));
    const eq = (((D.gx as { eq?: { id: string; n: string; f?: string; tel?: string }[] })?.eq) || []);
    const porPessoa = (p?: { n?: string; tel?: string }) => p ? cts.find((c) => (p.tel && tel8(c.telefone) === tel8(p.tel)) || mesmo(c.nome, p.n)) : undefined;
    const pri = (c: Ct) => String(c.nome).split(" ")[0];

    for (const g of gWa) {
      const c = porPessoa({ n: g.resp, tel: eq.find((p) => mesmo(p.n, g.resp))?.tel });
      if (c) conta(await enviar(sb, cnpj, c, "contagem", [pri(c), rest, g.n || "Contagem"], `${c.id}:contagem:${g.id || g.n}:${h.ymd}`));
    }
    if (hrOk(W.contagem)) {
      const dia1 = h.dia === 1 && ((E.inv?.last || 0) < h.t0);
      const grupos = [...(dia1 ? ["Inventário do início do mês (todos os itens)"] : invDevido(E.inv, h, E.fch) ? ["Inventário (todos os itens)"] : []), ...(E.grp || []).filter((g) => !g.wa && devida(g, h)).map((g) => g.n || "Contagem")];
      for (const c of doPainel(W.contagem)) {
        if (grupos.length) conta(await enviar(sb, cnpj, c, "contagem", [pri(c), rest, lista(grupos.slice(0, 6))], `${c.id}:contagem:${h.ymd}`));
        if (h.dia === h.fimMes && (E.it || []).length && !fechada(E.fch, ymdFor(h.t0 + 864e5))) conta(await enviar(sb, cnpj, c, "inv_mes", [pri(c), rest], `${c.id}:inv_mes:${h.ymd}`));
      }
    }
    if (hrOk(W.zerados)) {
      const it = E.it || [];
      const zer = it.filter((x) => !((x.q || 0) > 0)).length, bx = it.filter((x) => (x.q || 0) > 0 && (x.min || 0) > 0 && (x.q || 0) < (x.min || 0)).length;
      if (zer || bx) for (const c of doPainel(W.zerados)) conta(await enviar(sb, cnpj, c, "zerados", [pri(c), rest, String(zer), String(bx)], `${c.id}:zerados:${h.ymd}`));
    }
    if (hrOk(W.pedido)) {
      type Pd = { id?: string; f?: string; ent?: string; rcb?: string; chg?: unknown; fz?: unknown };
      const peds: Pd[] = [...((D.pedD as Pd[]) || [])];
      ((D.cot as { id?: string; ped?: Record<string, Pd> }[]) || []).forEach((Q) => Object.entries(Q.ped || {}).forEach(([k, pd]) => peds.push({ ...pd, id: pd.id || `${Q.id}-${k}` })));
      for (const pd of peds.filter((x) => !x.chg && !x.fz && x.ent === h.ymd)) {
        const quem = porPessoa(eq.find((p) => mesmo(p.n, pd.rcb)) || { n: pd.rcb });
        for (const c of quem ? [quem] : doPainel(W.pedido)) conta(await enviar(sb, cnpj, c, "pedido", [pri(c), pd.f || "fornecedor", rest], `${c.id}:pedido:${pd.id || pd.f}:${h.ymd}`));
      }
    }
    if (hrOk(W.checklist)) {
      type Ck = { id: string; n?: string; hr?: string; dias?: number[]; resp?: string; on?: boolean };
      const seg0 = (h.dow + 6) % 7;
      for (const k of (((D.ckl as { L?: Ck[] })?.L) || []).filter((x) => x.on !== false && (x.dias || [0, 1, 2, 3, 4, 5, 6]).includes(seg0))) {
        const r = String(k.resp || "");
        const pes = r.startsWith("p:") ? eq.filter((p) => "p:" + p.id === r) : r ? eq.filter((p) => mesmo(p.f, r)) : [];
        const alvo = pes.map(porPessoa).filter((c): c is Ct => !!c);
        for (const c of alvo.length ? alvo : doPainel(W.checklist)) conta(await enviar(sb, cnpj, c, "checklist", [pri(c), k.n || "do dia", rest, k.hr ? k.hr.replace(":00", "h") : "o fim do turno"], `${c.id}:checklist:${k.id}:${h.ymd}`));
      }
    }
    if (hrOk(W.escala) && (W.escala!.dia ?? 6) === (h.dow + 6) % 7) {
      // A semana que começa na próxima segunda (ou nesta, se hoje for segunda a quinta).
      const d2 = new Date(h.t0 + 2 * 864e5 + 3 * 3600e3), m = new Date(d2.getTime() - ((d2.getUTCDay() + 6) % 7) * 864e5);
      const Wk = m.toISOString().slice(0, 10);
      const S = (((D.dia as { esc?: Record<string, Record<string, string[]>> })?.esc) || {})[Wk] || {};
      for (const p of eq) {
        const v = S[p.id]; const c = porPessoa(p);
        if (!c || !Array.isArray(v) || !v.some(Boolean)) continue;
        const dias = v.map((t, i) => `${DS[i]} ${TN[t] || "-"}`).join(", ");
        conta(await enviar(sb, cnpj, c, "escala", [pri(c), rest, dias], `${c.id}:escala:${Wk}`));
      }
    }
    // Fechamento de caixa e desperdício: só lembra se ainda não fizeram hoje.
    if (hrOk(W.caixa) && !((((D.cxd as { f?: Record<string, unknown[]> })?.f) || {})[h.ymd] || []).length)
      for (const c of doPainel(W.caixa)) conta(await enviar(sb, cnpj, c, "caixa", [pri(c), rest], `${c.id}:caixa:${h.ymd}`));
    if (hrOk(W.desperdicio)) {
      const fez = Object.keys(D).some((k) => k.startsWith("dsp:") && Array.isArray(D[k]) && (D[k] as { dia?: string }[]).some((x) => x.dia === h.ymd));
      if (!fez) for (const c of doPainel(W.desperdicio)) conta(await enviar(sb, cnpj, c, "desperdicio", [pri(c), rest], `${c.id}:desperdicio:${h.ymd}`));
    }
  }
  return { ok: true, enviados: env, erros: err, sem_saldo: semSaldo };
}

// 21/12 (pedido do Ademar): a cotação automática vai sozinha pelo número oficial.
// Só quando o dono ligou "Mandar sozinho pelo WhatsApp da Código 79?" (est.inv.acwa = 1, desligado por padrão).
// Convite: na hora marcada (Q.envAt), para quem respondeu a cotação anterior (Q.prev), cada um com o link dele (Q.rt), que já mostra os preços dele.
// Lembrete: 3 horas antes do prazo, para quem recebeu e ainda não respondeu. Quem o dono já mandou à mão (Q.env) não recebe o convite de novo.
type RespF = { f?: { n?: string; v?: string; tel?: string; cnpj?: string } };
type CotQ = { id: string; t?: string; at?: number; lim?: number; auto?: number; envAt?: number; prev?: string; rt?: Record<string, string>; env?: Record<string, number>; resp?: RespF[] };
const DSL = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
function quando(t: number) {
  const d = new Date(t - 3 * 3600e3), h = d.getUTCHours(), m = d.getUTCMinutes();
  const hj = hojeFor(), dd = Math.round((Date.parse(d.toISOString().slice(0, 10) + "T00:00:00-03:00") - hj.t0) / 864e5);
  const hr = `${h}h${m ? String(m).padStart(2, "0") : ""}`;
  if (dd === 0) return `hoje às ${hr}`;
  if (dd === 1) return `amanhã às ${hr}`;
  return `${DSL[d.getUTCDay()]}, ${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}, às ${hr}`;
}
const fone = (t: unknown) => { const d = String(t ?? "").replace(/\D/g, ""); return d.length >= 10 && d.length <= 11 ? "55" + d : d.length >= 12 ? d : ""; };
// Modelo ainda em análise na Meta (#132001) ou sem saldo: apaga o registro para tentar de novo na próxima hora.
async function solta(sb: Sb, chave: string, erro?: string | null) {
  if (/132001|132000|saldo/i.test(String(erro || ""))) await sb.from("wa_envios").delete().eq("chave", chave);
}
async function cotacoes(sb: Sb) {
  if (!configurado()) return { ok: false };
  const { data: L } = await sb.from("estado").select("cnpj, cot:dados->cot, inv:dados->est->inv").eq("dados->est->inv->>acwa", "1");
  let env = 0, err = 0, lem = 0;
  const agora = Date.now();
  for (const row of (L || []) as { cnpj: string; cot: CotQ[] | null; inv: { acot?: number } | null }[]) {
    if (row.inv?.acot === 0) continue;
    const cots = Array.isArray(row.cot) ? row.cot : [];
    const abertas = cots.filter((Q) => Q.auto && Q.envAt && Q.envAt <= agora && (Q.lim || 0) > agora && agora - (Q.at || 0) < 8 * 864e5);
    if (!abertas.length) continue;
    const { data: cli } = await sb.from("clientes").select("nome").eq("cnpj", row.cnpj).maybeSingle();
    const rest = cli?.nome || "sua empresa";
    const doc = row.cnpj.replace(/\D/g, "");
    for (const Q of abertas) {
      const P = cots.find((q) => q.id === Q.prev);
      if (!P) continue;
      const vistos = new Set<string>();
      const alvo = (P.resp || []).filter((r) => {
        const cn = String(r.f?.cnpj || "").replace(/\D/g, "");
        if (!cn || vistos.has(cn) || !fone(r.f?.tel)) return false;
        vistos.add(cn); return true;
      });
      const lembrar = (Q.lim || 0) - agora <= 3 * 3600e3;
      const { data: ja } = await sb.from("cot_resp").select("forn_cnpj").eq("cnpj", row.cnpj).eq("cot_id", Q.id);
      const responderam = new Set((ja || []).map((x) => String(x.forn_cnpj).replace(/\D/g, "")));
      for (const r of alvo) {
        const f = r.f!, cn = String(f.cnpj).replace(/\D/g, "");
        if (responderam.has(cn)) continue;
        const tok = Object.keys(Q.rt || {}).find((k) => String(Q.rt![k]).replace(/\D/g, "") === cn);
        const link = `https://${SITE}/fornecedor.html#forn/${doc}-${Q.id}${tok ? "/p/" + tok : ""}`;
        const nome = String(f.v || f.n || "").trim().split(" ")[0] || "tudo certo";
        const rot = `${f.n || "Fornecedor"} · ${Q.t || "Cotação"}`;
        const tel = { id: null, telefone: fone(f.tel) };
        const aMao = !!(Q.env || {})[nrm(f.n)];
        let agoraFoi = false;
        if (!aMao) {
          const x = await enviar(sb, row.cnpj, tel, "cotacao", [nome, rest, Q.t || "da semana", quando(Q.lim || 0), link], `cot:${Q.id}:${cn}`, rot);
          if (x.ok) { env++; agoraFoi = true; } else if (!("pulado" in x)) { err++; await solta(sb, `cot:${Q.id}:${cn}`, x.erro); }
        }
        if (lembrar && !agoraFoi && (Q.lim || 0) - (Q.envAt || 0) >= 5 * 3600e3) {
          const x = await enviar(sb, row.cnpj, tel, "cotacao_lembrete", [nome, Q.t || "da semana", rest, quando(Q.lim || 0), link], `cotl:${Q.id}:${cn}`, rot);
          if (x.ok) lem++; else if (!("pulado" in x)) { err++; await solta(sb, `cotl:${Q.id}:${cn}`, x.erro); }
        }
      }
    }
  }
  return { ok: true, convites: env, lembretes: lem, erros: err };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = Deno.env.get("SUPABASE_URL")!;
  const sb = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  if (req.method === "GET") {
    const qs = new URL(req.url).searchParams;
    // Verificação do webhook pela Meta.
    if (qs.get("hub.mode") === "subscribe") {
      if (VERIFY && qs.get("hub.verify_token") === VERIFY) return new Response(qs.get("hub.challenge") || "", { status: 200 });
      return new Response("forbidden", { status: 403 });
    }
    const t = qs.get("t") || "";
    if (!/^[a-f0-9]{24}$/.test(t)) return json({ erro: "Link inválido." }, 404);
    const { data: c } = await sb.from("wa_contatos").select("nome,funcao,cnpj,tipos,aceite_em,recusa_em").eq("token", t).maybeSingle();
    if (!c) return json({ erro: "Link inválido." }, 404);
    const { data: cli } = await sb.from("clientes").select("nome").eq("cnpj", c.cnpj).maybeSingle();
    return json({ nome: c.nome, rest: cli?.nome || "", tipos: c.tipos, aceito: !!c.aceite_em && !c.recusa_em, recusado: !!c.recusa_em });
  }
  if (req.method !== "POST") return json({ erro: "Método não permitido." }, 405);
  const raw = await req.text();
  let b: Record<string, unknown>;
  try { b = JSON.parse(raw); } catch { return json({ erro: "Pedido inválido." }, 400); }

  // Mensagens que chegam no WhatsApp da Código 79 (webhook da Meta).
  if (b.object === "whatsapp_business_account") {
    if (!(await assinaturaOk(raw, req.headers.get("x-hub-signature-256") || ""))) return new Response("assinatura inválida", { status: 401 });
    EdgeRuntime.waitUntil(webhook(sb, b));
    return new Response("ok", { status: 200 });
  }

  if (b.t && b.resp) {
    const t = String(b.t);
    if (!/^[a-f0-9]{24}$/.test(t)) return json({ erro: "Link inválido." }, 404);
    const sim = b.resp === "sim";
    const { data, error } = await sb.from("wa_contatos")
      .update(sim ? { aceite_em: new Date().toISOString(), recusa_em: null } : { recusa_em: new Date().toISOString() })
      .eq("token", t).select("id").maybeSingle();
    if (error || !data) return json({ erro: "Link inválido." }, 404);
    return json({ ok: true, aceito: sim });
  }

  if (b.acao === "lembretes") {
    const k = req.headers.get("x-c79-cron") || "";
    const { data: ok } = await sb.rpc("wa_cron_ok", { p: k });
    if (!ok) return json({ erro: "Não autorizado." }, 401);
    const r = await lembretes(sb);
    let cot: unknown = null;
    try { cot = await cotacoes(sb); } catch (e) { console.error("cotacoes", e); cot = { erro: String(e) }; }
    return json({ ...r, cotacoes: cot });
  }

  // Ações do dono: precisa do login.
  const auth = req.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return json({ erro: "Entre no portal primeiro." }, 401);
  const us = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false }, global: { headers: { Authorization: auth } } });
  const { data: cnpj } = await us.rpc("cnpj_dono");
  if (!cnpj) return json({ erro: "Só o dono do restaurante pode fazer isso." }, 403);

  if (b.acao === "status") {
    if (!configurado()) return json({ configurado: false, modelos: [] });
    const m = await modelos(true);
    return json({ configurado: true, modelos: m.lista, erro: m.erro || null });
  }

  if (b.acao === "enviar") {
    if (!configurado()) return json({ erro: "O WhatsApp da Código 79 ainda não está ligado." }, 400);
    const tipo = b.tipo === "recado" ? "recado" : "teste";
    const texto = limpa(b.texto, 500);
    if (tipo === "recado" && texto.length < 3) return json({ erro: "Escreva o recado." }, 400);
    const ids = (Array.isArray(b.ids) ? b.ids : []).map(String).slice(0, 30);
    const { data: cts } = await us.from("wa_contatos").select("id,nome,telefone,aceite_em,recusa_em").in("id", ids);
    const ok = (cts || []).filter((c) => c.aceite_em && !c.recusa_em);
    if (!ok.length) return json({ erro: "Ninguém da lista aceitou receber ainda." }, 400);
    const desde = new Date(Date.now() - 864e5).toISOString();
    const { count } = await sb.from("wa_envios").select("id", { count: "exact", head: true }).eq("cnpj", cnpj).in("tipo", ["teste", "recado"]).gte("criado_em", desde);
    if ((count || 0) + ok.length > 60) return json({ erro: "Limite de 60 mensagens por dia atingido." }, 429);
    if (!(await temSaldo(sb, String(cnpj), ok.length))) return json({ erro: ok.length > 1 ? `O saldo de mensagens não dá para ${ok.length} pessoas. Compre um pacote para continuar.` : SEM_SALDO, sem_saldo: true }, 402);
    const { data: cli } = await sb.from("clientes").select("nome").eq("cnpj", cnpj).maybeSingle();
    const rest = cli?.nome || "sua empresa";
    let env = 0; const erros: string[] = [];
    for (const c of ok) {
      const nome = String(c.nome).split(" ")[0];
      const r = await enviar(sb, String(cnpj), c, tipo, tipo === "recado" ? [nome, rest, texto] : [nome, rest]);
      if (r.ok) env++; else { erros.push(`${c.nome}: ${r.erro}`); if ("semSaldo" in r) break; }
    }
    return json({ ok: true, enviados: env, erros, pulados: (cts || []).length - ok.length });
  }
  return json({ erro: "Ação desconhecida." }, 400);
});
