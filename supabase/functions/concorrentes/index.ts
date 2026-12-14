// Concorrentes do consultor (aba Concorrentes do Backstage, pedido do Ademar em 14/12/2026).
// Fonte dos posts: ator apify/instagram-post-scraper da Apify (dados básicos, pago por post).
// Resumos e ideias de conteúdo: Claude (segredo ANTHROPIC_API_KEY). Sem a chave, os posts aparecem sem resumo.
// Segredos: APIFY_TOKEN. Limite do mês: CONC_LIMITE_USD (padrão 1) e no máximo US$ 0,10 por coleta.
// Ações (POST):
//   {acao:'ciclo'}   agendador 1x por dia (header x-c79-cron): dispara a coleta dos perfis.
//   {acao:'coletar'} agendador a cada 15 min: junta os posts das coletas que terminaram e resume com a IA.
//   {acao:'buscar'}  o consultor logado pede uma coleta agora.
//   {acao:'pautas'}  o consultor logado pede novas ideias de conteúdo.
//   {acao:'diag', perfil} o consultor logado pede o diagnóstico de um concorrente (comparado com o perfil dele, consS().conc.meu).
import { createClient } from "npm:@supabase/supabase-js@2";
import Anthropic from "npm:@anthropic-ai/sdk";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-c79-cron",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const ATOR = "apify~instagram-post-scraper";
const USD_POR_POST = 0.0027; // preço do plano grátis (conservador)
const MAX_PERFIS = 20;
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const hojeFor = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
type Sb = ReturnType<typeof createClient>;
// deno-lint-ignore no-explicit-any
type Any = any;

const SOBRE_PADRAO = "Ademar, da Código 79: consultoria e mentoria para donos de restaurante (gestão, CMV, fichas técnicas, equipe, finanças e a cabeça do dono). Frases dele: \"O próximo nível exige uma nova versão sua\" e \"Não existe CNPJ forte com CPF fraco\". Tom acolhedor, nada de tom de venda.";

const limpaPerfil = (s: string) => String(s || "").trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@/, "").split(/[/?#\s]/)[0].toLowerCase();

async function apify(path: string, init: RequestInit = {}) {
  const tk = Deno.env.get("APIFY_TOKEN");
  if (!tk) throw new Error("sem-chave");
  const r = await fetch("https://api.apify.com/v2" + path, { ...init, headers: { Authorization: "Bearer " + tk, "Content-Type": "application/json", ...(init.headers || {}) } });
  const t = await r.text();
  if (!r.ok) throw new Error(`Apify ${r.status}: ${t.slice(0, 200)}`);
  return t ? JSON.parse(t) : null;
}

async function status(sb: Sb, msg: string, extra: Record<string, unknown> = {}) {
  await sb.from("conc_sync").upsert({ k: "ig", msg, ...extra });
}

async function config(sb: Sb) {
  const { data: cd } = await sb.from("consultor_dados").select("dados").eq("k", "cons").maybeSingle();
  const C = (cd?.dados as Any)?.conc || {};
  const perfis: string[] = [];
  for (const p of (C.perf || [])) {
    const u = limpaPerfil(p.u);
    if (u && !p.off && !perfis.includes(u)) perfis.push(u);
  }
  const meu = limpaPerfil(C.meu ?? "ademarsetenove"); // padrão: o Instagram do Ademar (rodapé do portal)
  return { perfis: perfis.filter((p) => p !== meu).slice(0, MAX_PERFIS), meu, sobre: String(C.sobre || "").trim() || SOBRE_PADRAO };
}

async function ciclo(sb: Sb) {
  if (!Deno.env.get("APIFY_TOKEN")) { await status(sb, "Esperando a chave da Apify"); return { ok: false, msg: "sem chave" }; }
  const cfg = await config(sb);
  // o perfil do consultor entra na coleta para o diagnóstico comparar
  const perfis = cfg.meu ? [...cfg.perfis, cfg.meu] : cfg.perfis;
  if (!cfg.perfis.length) { await status(sb, "Nenhum perfil cadastrado", { ultima_em: new Date().toISOString() }); return { ok: true, perfis: 0 }; }
  const mes = hojeFor().slice(0, 7);
  const { data: s } = await sb.from("conc_sync").select("mes,posts_mes").eq("k", "ig").maybeSingle();
  const usados = s?.mes === mes ? (s?.posts_mes || 0) : 0;
  const limUsd = +(Deno.env.get("CONC_LIMITE_USD") || 1);
  const sobra = limUsd - usados * USD_POR_POST;
  if (sobra < 0.01) { await status(sb, `Limite do mês atingido (US$ ${limUsd}). Volto a coletar no mês que vem.`, { mes, posts_mes: usados }); return { ok: true, perfis: 0, limite: true }; }
  // perfis novos: últimos 30 dias (até 12 posts); os já vistos: últimos 3 dias (até 6 posts)
  const { data: st } = await sb.from("conc_perfil_st").select("perfil,ultimo_post").in("perfil", perfis);
  const vistos = new Set((st || []).filter((x: Any) => x.ultimo_post).map((x: Any) => x.perfil));
  const grupos = [
    { lista: perfis.filter((p) => !vistos.has(p)), desde: "30 days", lim: 12 },
    { lista: perfis.filter((p) => vistos.has(p)), desde: "3 days", lim: 6 },
  ];
  let n = 0, erro = "";
  let cap = Math.min(0.10, sobra);
  for (const g of grupos) {
    if (!g.lista.length || cap < 0.01) continue;
    const input = { username: g.lista, resultsLimit: g.lim, onlyPostsNewerThan: g.desde, skipPinnedPosts: true, dataDetailLevel: "basicData" };
    try {
      const r = await apify(`/acts/${ATOR}/runs?maxTotalChargeUsd=${cap.toFixed(2)}`, { method: "POST", body: JSON.stringify(input) });
      const id = r?.data?.id;
      if (!id) throw new Error("sem id");
      await sb.from("conc_runs").insert({ run_id: id, perfis: g.lista });
      n += g.lista.length;
      cap = Math.min(0.10, sobra - 0.10);
    } catch (e) { erro = String((e as Error).message || e); }
  }
  await status(sb, erro ? `Erro ao coletar: ${erro}` : `Coletando ${n} perfi${n !== 1 ? "s" : "l"}`, { ultima_em: new Date().toISOString() });
  return { ok: !erro, perfis: n, erro };
}

const tipoDe = (x: Any) => {
  const t = String(x.type || "").toLowerCase(), pt = String(x.productType || "").toLowerCase();
  if (pt === "clips" || pt === "reels") return "reels";
  if (t === "sidecar") return "carrossel";
  if (t === "video") return "video";
  return "foto";
};

async function coletar(sb: Sb) {
  const { data: R } = await sb.from("conc_runs").select("*").eq("status", "rodando").order("iniciado_em").limit(10);
  let feitos = 0, novos = 0;
  const mes = hojeFor().slice(0, 7);
  for (const r of R || []) {
    try {
      const run = (await apify(`/actor-runs/${r.run_id}`))?.data;
      const stt = run?.status;
      if (stt === "READY" || stt === "RUNNING") {
        if (Date.now() - Date.parse(r.iniciado_em) > 3 * 3600e3) await sb.from("conc_runs").update({ status: "erro", msg: "demorou demais" }).eq("run_id", r.run_id);
        continue;
      }
      const items: Any[] = stt === "SUCCEEDED" || stt === "ABORTED" || stt === "TIMED-OUT" ? (await apify(`/datasets/${run.defaultDatasetId}/items?clean=true&limit=500`)) || [] : [];
      if (!items.length && stt !== "SUCCEEDED") { await sb.from("conc_runs").update({ status: "erro", msg: stt }).eq("run_id", r.run_id); continue; }
      const rows: Any[] = [], errosPerfil: Record<string, string> = {}, nomes: Record<string, string> = {}, ult: Record<string, string> = {};
      for (const x of items) {
        const dono = limpaPerfil(x.ownerUsername || x.inputUrl || x.url || "");
        if (x.error || !x.shortCode) { if (dono) errosPerfil[dono] = String(x.errorDescription || x.error || "sem posts"); continue; }
        if (!dono) continue;
        const quando = x.timestamp ? new Date(x.timestamp).toISOString() : null;
        rows.push({
          id: String(x.shortCode), perfil: dono, tipo: tipoDe(x), legenda: String(x.caption || "").slice(0, 2200),
          url: x.url || `https://www.instagram.com/p/${x.shortCode}/`, curtidas: Math.max(0, +x.likesCount || 0), comentarios: Math.max(0, +x.commentsCount || 0),
          views: +(x.videoPlayCount || x.videoViewCount || 0) || null, postado_em: quando, coletado_em: new Date().toISOString(),
        });
        if (x.ownerFullName) nomes[dono] = String(x.ownerFullName).slice(0, 120);
        if (quando && (!ult[dono] || quando > ult[dono])) ult[dono] = quando;
      }
      if (rows.length) {
        // não apaga o resumo de quem já tinha: só atualiza números
        const ids = rows.map((x) => x.id);
        const { data: ja } = await sb.from("conc_posts").select("id").in("id", ids);
        const tem = new Set((ja || []).map((x: Any) => x.id));
        novos += rows.filter((x) => !tem.has(x.id)).length;
        const { error } = await sb.from("conc_posts").upsert(rows);
        if (error) throw error;
      }
      const now = new Date().toISOString();
      for (const p of r.perfis as string[]) {
        const up: Any = { perfil: p, atualizado_em: now, erro: ult[p] ? null : (errosPerfil[p] || null) };
        if (nomes[p]) up.nome = nomes[p];
        if (ult[p]) up.ultimo_post = ult[p];
        else {
          const { data: o } = await sb.from("conc_perfil_st").select("ultimo_post").eq("perfil", p).maybeSingle();
          // perfil sem post novo, mas que já foi coletado: marca como visto para a próxima coleta ser curta
          up.ultimo_post = o?.ultimo_post || (errosPerfil[p] ? null : now);
        }
        await sb.from("conc_perfil_st").upsert(up);
      }
      const { data: s } = await sb.from("conc_sync").select("mes,posts_mes").eq("k", "ig").maybeSingle();
      await sb.from("conc_sync").upsert({ k: "ig", mes, posts_mes: (s?.mes === mes ? s.posts_mes || 0 : 0) + rows.length });
      await sb.from("conc_runs").update({ status: "ok", msg: rows.length + " posts" }).eq("run_id", r.run_id);
      feitos++;
    } catch (e) {
      const m = String((e as Error).message || e);
      if (m === "sem-chave") throw e;
      await sb.from("conc_runs").update({ status: "erro", msg: m.slice(0, 300) }).eq("run_id", r.run_id);
    }
  }
  // posts com mais de 90 dias saem; coletas com mais de 7 dias também
  await sb.from("conc_posts").delete().lt("postado_em", new Date(Date.now() - 90 * 864e5).toISOString());
  await sb.from("conc_runs").delete().lt("iniciado_em", new Date(Date.now() - 7 * 864e5).toISOString());
  if (feitos) await status(sb, novos ? `${novos} post${novos !== 1 ? "s" : ""} novo${novos !== 1 ? "s" : ""}` : "Nada novo desde a última coleta", { ultima_em: new Date().toISOString() });
  const ia = await resumir(sb, novos > 0);
  const dg = feitos ? await diagAuto(sb) : 0;
  return { ok: true, feitos, novos, ia, diag: dg };
}

// ---------- IA ----------
const SCHEMA_POSTS = {
  type: "object", additionalProperties: false, required: ["posts"],
  properties: { posts: { type: "array", items: { type: "object", additionalProperties: false, required: ["id", "resumo", "tema", "gancho"],
    properties: { id: { type: "string" }, resumo: { type: "string" }, tema: { type: "string" }, gancho: { type: "string" } } } } },
};
const SCHEMA_PAUTAS = {
  type: "object", additionalProperties: false, required: ["semana", "pautas"],
  properties: {
    semana: { type: "string" },
    pautas: { type: "array", items: { type: "object", additionalProperties: false, required: ["titulo", "formato", "roteiro", "porque", "inspirado"],
      properties: { titulo: { type: "string" }, formato: { type: "string" }, roteiro: { type: "string" }, porque: { type: "string" }, inspirado: { type: "array", items: { type: "string" } } } } },
  },
};

async function claude(prompt: string, schema: unknown, effort = "low") {
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) throw new Error("sem-ia");
  const client = new Anthropic({ apiKey: key });
  const r = await client.messages.create({
    model: "claude-opus-5-5",
    max_tokens: 16000,
    output_config: { effort, format: { type: "json_schema", schema } },
    messages: [{ role: "user", content: prompt }],
  } as never);
  if ((r as Any).stop_reason === "refusal") throw new Error("recusou");
  const t = (r as Any).content?.find((b: { type: string }) => b.type === "text")?.text || "";
  return JSON.parse(t);
}

const linhaPost = (p: Any) => `- id ${p.id} | @${p.perfil} | ${p.tipo} | ${p.postado_em ? String(p.postado_em).slice(0, 10) : "?"} | ${p.curtidas} curtidas, ${p.comentarios} comentários${p.views ? ", " + p.views + " views" : ""}\n  Legenda: ${String(p.legenda || "(sem legenda)").replace(/\s+/g, " ").slice(0, 700)}`;

async function resumir(sb: Sb, temNovo: boolean, forcarPautas = false) {
  if (!Deno.env.get("ANTHROPIC_API_KEY")) return "sem chave";
  const { data: s } = await sb.from("conc_sync").select("ia_erro_em,pautas_em").eq("k", "ig").maybeSingle();
  if (!forcarPautas && s?.ia_erro_em && Date.now() - Date.parse(s.ia_erro_em) < 6 * 3600e3) return "esperando depois de erro";
  try {
    const { data: P } = await sb.from("conc_posts").select("id,perfil,tipo,legenda,curtidas,comentarios,views,postado_em").is("resumo", null).order("postado_em", { ascending: false }).limit(30);
    let feitos = 0;
    if (P && P.length) {
      const o = await claude(
        "Você ajuda um consultor de restaurantes a acompanhar o Instagram dos concorrentes. Para cada post abaixo, escreva em português do Brasil:\n" +
        "- resumo: uma frase curta (até 20 palavras) dizendo do que o post fala;\n- tema: uma ou duas palavras (ex.: bastidores, dica de gestão, depoimento, promoção, curso, prato, humor, motivacional, evento);\n- gancho: o que prende a atenção (abertura, formato, promessa), em até 12 palavras.\n" +
        "Devolva o mesmo id de cada post. Posts:\n" + P.map(linhaPost).join("\n"),
        SCHEMA_POSTS,
      );
      for (const x of (o.posts || [])) {
        if (!P.some((p: Any) => p.id === x.id)) continue;
        await sb.from("conc_posts").update({ resumo: String(x.resumo).slice(0, 300), tema: String(x.tema).slice(0, 40).toLowerCase(), gancho: String(x.gancho).slice(0, 200) }).eq("id", x.id);
        feitos++;
      }
      // o que a IA não devolveu não volta para a fila (evita gastar de novo a cada 15 min)
      const volt = new Set((o.posts || []).map((x: Any) => x.id));
      const falt = P.filter((p: Any) => !volt.has(p.id)).map((p: Any) => p.id);
      if (falt.length) await sb.from("conc_posts").update({ resumo: "" }).in("id", falt);
    }
    const velho = !s?.pautas_em || Date.now() - Date.parse(s.pautas_em) > 3 * 864e5;
    if (forcarPautas || (temNovo && velho) || (feitos && !s?.pautas_em)) await pautas(sb);
    await sb.from("conc_sync").upsert({ k: "ig", ia_erro: null, ia_erro_em: null });
    return `resumi ${feitos}`;
  } catch (e) {
    const m = String((e as Error).message || e).slice(0, 300);
    await sb.from("conc_sync").upsert({ k: "ig", ia_erro: m, ia_erro_em: new Date().toISOString() });
    return "erro: " + m;
  }
}

async function pautas(sb: Sb) {
  const { sobre, meu } = await config(sb);
  const desde = new Date(Date.now() - 14 * 864e5).toISOString();
  const { data: P0 } = await sb.from("conc_posts").select("id,perfil,tipo,legenda,curtidas,comentarios,views,postado_em").gte("postado_em", desde).limit(400);
  const P = (P0 || []).filter((p: Any) => p.perfil !== meu);
  if (!P || !P.length) return;
  const eng = (p: Any) => (p.curtidas || 0) + 3 * (p.comentarios || 0) + (p.views || 0) / 20;
  const top = P.sort((a: Any, b: Any) => eng(b) - eng(a)).slice(0, 20);
  const o = await claude(
    `Quem vai postar: ${sobre}\n\nAbaixo estão os posts que mais engajaram nos perfis dos concorrentes nas últimas duas semanas. ` +
    "Em português do Brasil, escreva:\n- semana: duas frases sobre o que está funcionando para eles (temas e formatos);\n" +
    "- pautas: 5 ideias de conteúdo ORIGINAIS para quem vai postar, inspiradas no que funcionou mas sem copiar. Cada uma com titulo (a frase de abertura do post), formato (reels, carrossel, foto ou stories), roteiro (3 a 5 passos curtos, separados por ' / '), porque (uma frase) e inspirado (os ids dos posts que inspiraram).\n" +
    "Tom: acolhedor, de quem ajuda o dono de restaurante, nada de tom de venda.\n\nPosts:\n" + top.map(linhaPost).join("\n"),
    SCHEMA_PAUTAS,
  );
  const ids = new Set(top.map((p: Any) => p.id));
  const lim = (o.pautas || []).slice(0, 6).map((x: Any) => ({ ...x, inspirado: (x.inspirado || []).filter((i: string) => ids.has(i)).slice(0, 3) }));
  await sb.from("conc_sync").upsert({ k: "ig", pautas: { semana: String(o.semana || ""), pautas: lim }, pautas_em: new Date().toISOString() });
}

// ---------- Diagnóstico por concorrente (pedido do Ademar em 14/12) ----------
const DIAS_FOR = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
function stats(P: Any[]) {
  const desde = Date.now() - 30 * 864e5;
  const L = P.filter((p) => p.postado_em && Date.parse(p.postado_em) >= desde);
  const n = L.length, eng = (p: Any) => (p.curtidas || 0) + (p.comentarios || 0);
  const fm: Record<string, number> = {}, dia: Record<string, number> = {}, hora: Record<string, number> = {};
  for (const p of L) {
    fm[p.tipo || "foto"] = (fm[p.tipo || "foto"] || 0) + 1;
    const d = new Date(Date.parse(p.postado_em) - 3 * 3600e3);
    dia[DIAS_FOR[d.getUTCDay()]] = (dia[DIAS_FOR[d.getUTCDay()]] || 0) + 1;
    const h = d.getUTCHours(), f = h < 12 ? "manhã" : h < 18 ? "tarde" : "noite";
    hora[f] = (hora[f] || 0) + 1;
  }
  const top = (o: Record<string, number>) => Object.entries(o).sort((a, b) => b[1] - a[1])[0]?.[0] || "";
  const reels = L.filter((p) => p.tipo === "reels" && p.views);
  const pct = (k: string) => n ? Math.round(100 * (fm[k] || 0) / n) : 0;
  return {
    posts30: n, porSemana: +(n / 30 * 7).toFixed(1),
    reels: pct("reels"), carrossel: pct("carrossel"), foto: pct("foto") + pct("video"),
    engMedio: n ? Math.round(L.reduce((s, p) => s + eng(p), 0) / n) : 0,
    comentMedio: n ? Math.round(L.reduce((s, p) => s + (p.comentarios || 0), 0) / n) : 0,
    viewsReels: reels.length ? Math.round(reels.reduce((s, p) => s + (p.views || 0), 0) / reels.length) : 0,
    diaMais: top(dia), periodo: top(hora),
  };
}
const SCHEMA_DIAG = {
  type: "object", additionalProperties: false,
  required: ["resumo", "estrategia", "ganchos", "onde_ele_ganha", "onde_voce_ganha", "plano", "meta"],
  properties: {
    resumo: { type: "string" },
    estrategia: { type: "array", items: { type: "string" } },
    ganchos: { type: "array", items: { type: "string" } },
    onde_ele_ganha: { type: "array", items: { type: "string" } },
    onde_voce_ganha: { type: "array", items: { type: "string" } },
    plano: { type: "array", items: { type: "object", additionalProperties: false, required: ["acao", "como", "quando"], properties: { acao: { type: "string" }, como: { type: "string" }, quando: { type: "string" } } } },
    meta: { type: "string" },
  },
};
async function diag(sb: Sb, perfil: string) {
  const { sobre, meu } = await config(sb);
  const desde = new Date(Date.now() - 30 * 864e5).toISOString();
  const sel = "id,perfil,tipo,legenda,curtidas,comentarios,views,postado_em,resumo,tema,gancho";
  const { data: E } = await sb.from("conc_posts").select(sel).eq("perfil", perfil).gte("postado_em", desde).order("postado_em", { ascending: false }).limit(40);
  if (!E || E.length < 2) return { ok: false, msg: "poucos posts" };
  const { data: M } = meu ? await sb.from("conc_posts").select(sel).eq("perfil", meu).gte("postado_em", desde).order("postado_em", { ascending: false }).limit(40) : { data: [] as Any[] };
  const se = stats(E), sm = stats(M || []);
  const lin = (p: Any) => `- ${String(p.postado_em || "").slice(0, 10)} | ${p.tipo} | ${p.curtidas} curtidas, ${p.comentarios} coment.${p.views ? ", " + p.views + " views" : ""}${p.tema ? " | tema: " + p.tema : ""}\n  ${String(p.legenda || "(sem legenda)").replace(/\s+/g, " ").slice(0, 400)}`;
  const st = (s: Any) => `${s.posts30} posts em 30 dias (${s.porSemana} por semana); formatos: reels ${s.reels}%, carrossel ${s.carrossel}%, foto/vídeo ${s.foto}%; engajamento médio ${s.engMedio} por post; ${s.comentMedio} comentários por post; views médias dos reels ${s.viewsReels}; posta mais na ${s.diaMais} e de ${s.periodo}.`;
  const o = await claude(
    "Você é um estrategista de conteúdo para Instagram, experiente em marcas pessoais de consultores e mentores de negócios. Faça um diagnóstico profissional e honesto, em português do Brasil, comparando o perfil do cliente com um concorrente.\n\n" +
    `CLIENTE (quem vai melhorar): ${meu ? "@" + meu : "perfil ainda não cadastrado"}. Sobre ele: ${sobre}\n` +
    (meu && (M || []).length ? `Números do cliente: ${st(sm)}\nPosts do cliente:\n${(M || []).slice(0, 25).map(lin).join("\n")}\n\n` : "Ainda não temos os posts do cliente: compare com boas práticas e deixe isso claro.\n\n") +
    `CONCORRENTE: @${perfil}. Números: ${st(se)}\nPosts do concorrente:\n${E.slice(0, 25).map(lin).join("\n")}\n\n` +
    "Escreva:\n- resumo: 2 ou 3 frases sobre quem é esse concorrente no Instagram e por que ele engaja (ou não);\n" +
    "- estrategia: 3 a 5 itens sobre o que ele está fazendo (pilares de conteúdo, formatos, frequência, tom, chamadas para ação), cada um com um exemplo concreto dos posts;\n" +
    "- ganchos: 3 aberturas ou formatos que funcionaram para ele, descritos para servir de referência (sem copiar);\n" +
    "- onde_ele_ganha: 2 a 4 pontos em que ele está na frente do cliente, com números quando houver;\n" +
    "- onde_voce_ganha: 1 a 3 pontos em que o cliente já é melhor (se não houver dados, diga o diferencial que o cliente pode ocupar);\n" +
    "- plano: 5 ações práticas para o cliente ter um perfil melhor que o desse concorrente. Cada uma com acao (curta), como (passo a passo em uma ou duas frases) e quando (ex.: esta semana, toda terça, nos próximos 30 dias);\n" +
    "- meta: uma meta de 30 dias com número (ex.: 3 reels por semana e 20 comentários por post).\n" +
    "Seja específico, nada genérico. Tom direto e acolhedor, sem tom de venda.",
    SCHEMA_DIAG, "medium",
  );
  const dados = { ...o, ele: se, voce: meu ? sm : null, meu: meu || null };
  await sb.from("conc_diag").upsert({ perfil, dados, feito_em: new Date().toISOString() });
  return { ok: true };
}
// uma vez por semana por concorrente, no máximo 3 por coleta (custo baixo)
async function diagAuto(sb: Sb) {
  if (!Deno.env.get("ANTHROPIC_API_KEY")) return 0;
  const { perfis } = await config(sb);
  if (!perfis.length) return 0;
  const { data: D } = await sb.from("conc_diag").select("perfil,feito_em").in("perfil", perfis);
  const feito = Object.fromEntries((D || []).map((x: Any) => [x.perfil, Date.parse(x.feito_em)]));
  const fila = perfis.filter((p) => !feito[p] || Date.now() - feito[p] > 7 * 864e5).slice(0, 3);
  let n = 0;
  for (const p of fila) { try { if ((await diag(sb, p)).ok) n++; } catch (_) { /* tenta na próxima */ } }
  return n;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erro: "use POST" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!;
  const sb = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  let body: Any = {};
  try { body = await req.json(); } catch { /* vazio */ }
  const acao = body.acao || "coletar";
  const cron = req.headers.get("x-c79-cron");
  let ok = false;
  if (cron) { const { data } = await sb.rpc("wa_cron_ok", { p: cron }); ok = !!data; }
  else {
    const auth = req.headers.get("Authorization") || "";
    if (auth) {
      const us = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false }, global: { headers: { Authorization: auth } } });
      const { data } = await us.rpc("eh_consultor");
      ok = !!data;
    }
  }
  if (!ok) return json({ erro: "sem acesso" }, 401);
  try {
    if (acao === "pautas") {
      if (!Deno.env.get("ANTHROPIC_API_KEY")) return json({ ok: false, msg: "sem ia" });
      const r = await resumir(sb, true, true);
      return json({ ok: !String(r).startsWith("erro"), msg: r });
    }
    if (acao === "diag") {
      if (!Deno.env.get("ANTHROPIC_API_KEY")) return json({ ok: false, msg: "sem ia" });
      const p = limpaPerfil(body.perfil || "");
      if (!p) return json({ ok: false, msg: "perfil" }, 400);
      return json(await diag(sb, p));
    }
    if (acao === "ciclo" || acao === "buscar") {
      const { data: rod } = await sb.from("conc_runs").select("run_id").eq("status", "rodando").limit(1);
      if (rod && rod.length) return json({ ok: true, msg: "Já estou coletando" });
      return json(await ciclo(sb));
    }
    // coletar: sai rápido quando não há coleta rodando nem post esperando resumo
    const { data: rod } = await sb.from("conc_runs").select("run_id").eq("status", "rodando").limit(1);
    if (!rod?.length) {
      const { count } = await sb.from("conc_posts").select("id", { count: "exact", head: true }).is("resumo", null);
      if (!count) return json({ ok: true, nada: true });
      return json({ ok: true, ia: await resumir(sb, false) });
    }
    return json(await coletar(sb));
  } catch (e) {
    const m = String((e as Error).message || e);
    if (m === "sem-chave") { await status(sb, "Esperando a chave da Apify"); return json({ ok: false, msg: "sem chave" }); }
    return json({ ok: false, erro: m }, 500);
  }
});
