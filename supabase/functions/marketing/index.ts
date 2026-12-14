// Gestor de tráfego (aba Marketing do Backstage, pedido do Ademar em 14/12/2026). É um agente de IA:
//   {acao:'plano', pg, objetivo, verba_dia, dias, canal, regiao, ajuste?, anterior?, info, sobre}
//     monta a campanha (objetivo do anúncio, público, verba, 3 textos, 3 ideias de criativo, meta de leads, passo a passo).
//   {acao:'revisar', camps:[{id, nome, gasto, leads, cpl_alvo, ...}]}
//     lê gasto x leads de cada campanha e sugere manter, aumentar, diminuir, pausar ou trocar criativo/público.
// Nada sobe sozinho no Meta ou no Google: o Ademar aprova e sobe. A IA usa o segredo ANTHROPIC_API_KEY.
// Só o consultor logado (eh_consultor) chama.
import { createClient } from "npm:@supabase/supabase-js@2";
import Anthropic from "npm:@anthropic-ai/sdk";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
// deno-lint-ignore no-explicit-any
type Any = any;
const t = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, n);

const SOBRE = "Ademar, da Código 79 (Campina Grande, PB): consultoria e mentoria para donos de restaurante (gestão, CMV, fichas técnicas, equipe, finanças e a cabeça do dono). " +
  "Mentoria em planos Silver, Black e Elite. Evento presencial \"Produto bom não salva negócio\" em várias cidades do Nordeste. Loja de materiais digitais. " +
  "Frases dele: \"O próximo nível exige uma nova versão sua\", \"Não existe CNPJ forte com CPF fraco\", \"Se você não está bem, não vai conseguir cuidar de ninguém\". " +
  "Tom acolhedor, de quem cuida do parceiro: nada de tom de venda agressivo, promessa milagrosa ou urgência falsa.";

const SCHEMA_PLANO = {
  type: "object", additionalProperties: false,
  required: ["nome", "resumo", "objetivo_anuncio", "publico", "orcamento", "textos", "criativos", "meta_leads", "cpl_alvo", "checklist", "cuidado"],
  properties: {
    nome: { type: "string" }, resumo: { type: "string" }, objetivo_anuncio: { type: "string" },
    publico: { type: "object", additionalProperties: false, required: ["idade", "locais", "interesses", "observacao"],
      properties: { idade: { type: "string" }, locais: { type: "string" }, interesses: { type: "array", items: { type: "string" } }, observacao: { type: "string" } } },
    orcamento: { type: "object", additionalProperties: false, required: ["por_dia", "dias", "total", "divisao"],
      properties: { por_dia: { type: "number" }, dias: { type: "integer" }, total: { type: "number" }, divisao: { type: "string" } } },
    textos: { type: "array", items: { type: "object", additionalProperties: false, required: ["titulo", "texto", "chamada"],
      properties: { titulo: { type: "string" }, texto: { type: "string" }, chamada: { type: "string" } } } },
    criativos: { type: "array", items: { type: "object", additionalProperties: false, required: ["formato", "ideia", "roteiro"],
      properties: { formato: { type: "string" }, ideia: { type: "string" }, roteiro: { type: "string" } } } },
    meta_leads: { type: "integer" }, cpl_alvo: { type: "number" },
    checklist: { type: "array", items: { type: "string" } }, cuidado: { type: "string" },
  },
};
const ACOES = ["manter", "aumentar", "diminuir", "pausar", "trocar_criativo", "trocar_publico"];
const SCHEMA_REV = {
  type: "object", additionalProperties: false, required: ["geral", "acoes"],
  properties: {
    geral: { type: "string" },
    acoes: { type: "array", items: { type: "object", additionalProperties: false, required: ["id", "acao", "porque", "detalhe"],
      properties: { id: { type: "string" }, acao: { type: "string", enum: ACOES }, porque: { type: "string" }, detalhe: { type: "string" } } } },
  },
};

async function claude(prompt: string, schema: unknown, effort: string) {
  const client = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY")! });
  const r = await client.beta.messages.create({
    model: "claude-opus-5-5",
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: "Você é o gestor de tráfego pago da Código 79. " + SOBRE +
      " Escreva sempre em português do Brasil, simples e direto, para um dono de restaurante que não é especialista em anúncios. Valores em reais. Seja realista com números do Meta Ads e do Google Ads no Nordeste.",
    output_config: { effort, format: { type: "json_schema", schema } },
    messages: [{ role: "user", content: prompt }],
  } as never);
  if ((r as Any).stop_reason === "refusal") throw new Error("recusou");
  const txt = (r as Any).content?.find((b: { type: string }) => b.type === "text")?.text || "";
  return JSON.parse(txt);
}

function promptPlano(b: Any) {
  const info = b.info || {};
  const canal = b.canal === "google" ? "Google Ads (pesquisa)" : "Meta Ads (Instagram e Facebook)";
  let p = `Monte uma campanha de tráfego pago.\n\nPágina de destino: ${t(info.pagina, 80)}${info.link ? " (" + t(info.link, 200) + ")" : ""}\n` +
    `O que o Ademar quer: ${t(b.objetivo, 600)}\nOnde: ${canal}\nVerba: R$ ${Number(b.verba_dia) || 0} por dia, por ${Number(b.dias) || 0} dias\n` +
    (b.regiao ? `Região: ${t(b.regiao, 120)}\n` : "") +
    (info.sobre ? `Sobre a página: ${t(info.sobre, 1500)}\n` : "") +
    `Leads desta página nos últimos 30 dias: ${Number(info.leads_30d) || 0}` +
    ((info.interesses || []).length ? `. Interesses que mais aparecem: ${(info.interesses as string[]).map((x) => t(x, 60)).join(", ")}` : "") +
    ((info.cidades || []).length ? `. Cidades que mais aparecem: ${(info.cidades as string[]).map((x) => t(x, 60)).join(", ")}` : "") + ".\n" +
    (b.sobre ? `Sobre o conteúdo do Ademar: ${t(b.sobre, 800)}\n` : "") +
    `\nDevolva:\n- nome: curto, para ele achar a campanha (ex.: "Evento Produto Bom · Campina Grande");\n- resumo: uma ou duas frases com a ideia da campanha;\n` +
    `- objetivo_anuncio: qual objetivo escolher no gerenciador (ex.: Mensagens no WhatsApp, Cadastros, Vendas, Tráfego);\n- publico: idade, locais, até 6 interesses e uma observação (exclusões, remarketing);\n` +
    `- orcamento: por_dia, dias, total e como dividir;\n- textos: 3 opções (título até 40 caracteres, texto até 220, chamada do botão);\n` +
    `- criativos: 3 ideias (formato com proporção e duração, ideia, roteiro com os passos separados por " / ");\n` +
    `- meta_leads e cpl_alvo: quantos leads é razoável esperar e o custo por lead alvo em reais;\n- checklist: 4 a 6 passos para subir no gerenciador, citando o link rastreado como destino;\n- cuidado: um alerta curto.`;
  if (b.ajuste) p += `\n\nEste é um ajuste do plano anterior. O Ademar pediu: ${t(b.ajuste, 400)}\nPlano anterior: ${t(JSON.stringify(b.anterior || {}), 6000)}`;
  return p;
}

function promptRev(camps: Any[]) {
  return "Analise as campanhas no ar e diga o que fazer com cada uma. Regras: não mexa em campanha com menos de 3 dias no ar (manter); " +
    "compare o custo por lead (gasto dividido por leads + cliques no WhatsApp) com o cpl_alvo; considere também quantos fecharam. " +
    "Para cada campanha devolva o mesmo id, uma ação, o porquê em uma frase e um detalhe prático (quanto mudar, o que trocar). " +
    "Em geral, um parágrafo curto com o resumo.\n\nCampanhas:\n" +
    camps.slice(0, 20).map((c) => "- " + t(JSON.stringify(c), 1200)).join("\n");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Método não permitido." }, 405);
  const auth = req.headers.get("Authorization") || "";
  if (!auth) return json({ erro: "sem acesso" }, 401);
  const us = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false }, global: { headers: { Authorization: auth } } });
  const { data: ok } = await us.rpc("eh_consultor");
  if (!ok) return json({ erro: "sem acesso" }, 401);
  const raw = await req.text();
  if (raw.length > 60000) return json({ erro: "Pedido grande demais." }, 413);
  let b: Any = {};
  try { b = JSON.parse(raw); } catch { return json({ erro: "Pedido inválido." }, 400); }
  if (!Deno.env.get("ANTHROPIC_API_KEY")) return json({ ok: false, msg: "sem ia" });
  try {
    if (b.acao === "plano") {
      if (t(b.objetivo, 600).length < 5) return json({ erro: "Conte o objetivo da campanha." }, 400);
      const plano = await claude(promptPlano(b), SCHEMA_PLANO, "medium");
      return json({ ok: true, plano });
    }
    if (b.acao === "revisar") {
      const camps = Array.isArray(b.camps) ? b.camps : [];
      if (!camps.length) return json({ erro: "Coloque uma campanha no ar primeiro." }, 400);
      const rev = await claude(promptRev(camps), SCHEMA_REV, "medium");
      const ids = new Set(camps.map((c: Any) => String(c.id)));
      rev.acoes = (rev.acoes || []).filter((a: Any) => ids.has(String(a.id)) && ACOES.includes(a.acao));
      return json({ ok: true, rev });
    }
    return json({ erro: "Ação desconhecida." }, 400);
  } catch (e) {
    const m = String((e as Error).message || e);
    return json({ ok: false, erro: m === "recusou" ? "A IA não quis montar esta campanha. Tente reescrever o pedido." : "O gestor não conseguiu agora. Tente de novo, por favor." }, 500);
  }
});
