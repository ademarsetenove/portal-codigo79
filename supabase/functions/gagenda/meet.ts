// Depois da reunião no Meet: transcrição -> diagnóstico com os 5 próximos passos (Claude) -> PDF da Código 79
// no bucket 'materiais' (<cnpj>/encontros/...) + gravação do Drive com link para o cliente assistir.
// Tudo fica em public.encontro_relatorios; o cliente vê pela RPC materiais_cliente (junto com os materiais).
import Anthropic from "npm:@anthropic-ai/sdk";
import { PDFDocument, StandardFonts, rgb } from "npm:pdf-lib@1.17.1";

type Sb = any;
const MODELO = "claude-opus-5-5";
const H = (at: string) => ({ Authorization: "Bearer " + at, "Content-Type": "application/json" });
const MEET = "https://meet.googleapis.com/v2/";

async function gget(at: string, url: string) {
  const r = await fetch(url, { headers: H(at) });
  const t = await r.text();
  if (!r.ok) throw new Error(`Google ${r.status}: ${t.slice(0, 200)}`);
  return t ? JSON.parse(t) : {};
}
async function todas(at: string, url: string, campo: string) {
  const out: any[] = [];
  let tk = "";
  for (let i = 0; i < 50; i++) {
    const j = await gget(at, url + (url.includes("?") ? "&" : "?") + "pageSize=100" + (tk ? "&pageToken=" + encodeURIComponent(tk) : ""));
    out.push(...(j[campo] || []));
    tk = j.nextPageToken || "";
    if (!tk) break;
  }
  return out;
}

// liga gravação e transcrição automáticas na sala do Meet do evento (melhor esforço)
export async function autoArtefatos(at: string, codigo: string) {
  try {
    const sp = await gget(at, MEET + "spaces/" + encodeURIComponent(codigo));
    const mask = "config.artifactConfig.recordingConfig.autoRecordingGeneration,config.artifactConfig.transcriptionConfig.autoTranscriptionGeneration";
    const r = await fetch(MEET + sp.name + "?updateMask=" + encodeURIComponent(mask), {
      method: "PATCH", headers: H(at),
      body: JSON.stringify({ config: { artifactConfig: { recordingConfig: { autoRecordingGeneration: "ON" }, transcriptionConfig: { autoTranscriptionGeneration: "ON" } } } }),
    });
    return r.ok ? "" : `auto ${r.status}: ${(await r.text()).slice(0, 160)}`;
  } catch (e) { return String((e as Error).message || e).slice(0, 200); }
}

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["resumo", "diagnostico", "pontos_fortes", "atencao", "passos", "frase"],
  properties: {
    resumo: { type: "string", description: "2 a 4 frases: onde o restaurante está hoje, em linguagem simples" },
    diagnostico: {
      type: "array", description: "3 a 6 áreas avaliadas (ex.: Vendas, CMV, Financeiro, Equipe, Gestão do dono)",
      items: { type: "object", additionalProperties: false, required: ["area", "situacao", "nivel"], properties: { area: { type: "string" }, situacao: { type: "string" }, nivel: { type: "string", enum: ["bom", "atencao", "critico"] } } },
    },
    pontos_fortes: { type: "array", items: { type: "string" } },
    atencao: { type: "array", items: { type: "string" } },
    passos: {
      type: "array", description: "Exatamente 5 próximos passos, do mais importante para o menos",
      items: { type: "object", additionalProperties: false, required: ["titulo", "como", "prazo"], properties: { titulo: { type: "string" }, como: { type: "string" }, prazo: { type: "string" } } },
    },
    frase: { type: "string", description: "Uma frase curta de incentivo para fechar, no tom do mentor" },
  },
};

async function diagnostico(nome: string, tipo: string, data: string, texto: string, pdf?: string) {
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) throw new Error("sem-ia");
  const client = new Anthropic({ apiKey: key });
  const r: any = await client.beta.messages.create({
    model: MODELO, max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
    output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
    system: "Você é o assistente da Código 79, mentoria e consultoria de gestão para donos de restaurante (o mentor é o Ademar). " +
      "Você recebe a transcrição de um encontro e escreve um DIAGNÓSTICO do mentorado, não um resumo da conversa. " +
      "Diga onde o restaurante está, o que vai bem, o que pede atenção, e termine SEMPRE com exatamente 5 próximos passos práticos para o dono fazer, cada um com como fazer e um prazo. " +
      "Tom: acolhedor, direto, de parceiro; nada de tom de venda. Português do Brasil, frases curtas, sem jargão. " +
      "Use só o que aparece na transcrição; quando faltar número, não invente. Não use emojis.",
    messages: [{ role: "user", content: pdf
      ? [{ type: "document", source: { type: "base64", media_type: "application/pdf", data: pdf } }, { type: "text", text: `Cliente: ${nome} (${tipo}). Encontro de ${data}. O PDF acima é a transcrição do encontro (gravada no Plaud).` }]
      : `Cliente: ${nome} (${tipo}). Encontro de ${data}.\n\nTranscrição:\n${texto}` }],
  });
  if (r.stop_reason === "refusal") throw new Error("A IA não conseguiu escrever o relatório deste encontro.");
  const bloco = (r.content || []).find((b: any) => b.type === "text");
  const j = JSON.parse(bloco?.text || "{}");
  j.passos = (j.passos || []).slice(0, 5);
  return j;
}

// ---------- PDF com a identidade da Código 79 ----------
const NAVY = rgb(0.122, 0.169, 0.239), TEAL = rgb(0.27, 0.49, 0.55), BEGE = rgb(0.957, 0.937, 0.906), CINZA = rgb(0.35, 0.38, 0.42);
const NIV: Record<string, [string, any]> = { bom: ["Bom", rgb(0.18, 0.55, 0.34)], atencao: ["Atenção", rgb(0.8, 0.55, 0.1)], critico: ["Precisa de ajuda", rgb(0.75, 0.22, 0.2)] };
// as fontes padrão do PDF só têm WinAnsi: troca o que não cabe
const limpa = (s: string) => String(s || "").replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/[\u2013\u2014]/g, "-").replace(/\u2026/g, "...").replace(/[^\x20-\x7E\xA0-\xFF\n]/g, "");

export async function gerarPdf(nome: string, tipo: string, data: string, R: any) {
  const doc = await PDFDocument.create();
  const F = await doc.embedFont(StandardFonts.Helvetica), B = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = 595, Ht = 842, M = 48;
  let pg = doc.addPage([W, Ht]), y = 0;
  const topo = (primeira: boolean) => {
    const h = primeira ? 120 : 44;
    pg.drawRectangle({ x: 0, y: Ht - h, width: W, height: h, color: NAVY });
    pg.drawText("[CÓDIGO79]", { x: M, y: Ht - (primeira ? 46 : 28), size: primeira ? 20 : 12, font: B, color: rgb(0.97, 0.96, 0.93) });
    if (primeira) {
      pg.drawText("do caos ao controle", { x: M, y: Ht - 62, size: 9, font: F, color: rgb(0.75, 0.82, 0.86) });
      pg.drawText(limpa("Relatório do encontro"), { x: M, y: Ht - 92, size: 16, font: B, color: rgb(1, 1, 1) });
      pg.drawText(limpa(`${nome} · ${tipo} · ${data}`), { x: M, y: Ht - 108, size: 10, font: F, color: rgb(0.8, 0.86, 0.9) });
    }
    y = Ht - h - 28;
  };
  const novaPg = () => { pg = doc.addPage([W, Ht]); topo(false); };
  const quebra = (txt: string, font: any, size: number, larg: number) => {
    const out: string[] = [];
    for (const par of limpa(txt).split("\n")) {
      let l = "";
      for (const w of par.split(/\s+/)) {
        const t = l ? l + " " + w : w;
        if (font.widthOfTextAtSize(t, size) > larg && l) { out.push(l); l = w; } else l = t;
      }
      out.push(l);
    }
    return out;
  };
  const texto = (txt: string, o: { size?: number; font?: any; color?: any; x?: number; larg?: number; gap?: number } = {}) => {
    const size = o.size || 10.5, font = o.font || F, x = o.x ?? M, larg = o.larg ?? W - M - x;
    for (const l of quebra(txt, font, size, larg)) {
      if (y < 60) novaPg();
      pg.drawText(l, { x, y, size, font, color: o.color || CINZA });
      y -= size * 1.45;
    }
    y -= o.gap ?? 4;
  };
  const titulo = (t: string) => {
    if (y < 110) novaPg();
    y -= 6;
    pg.drawRectangle({ x: M, y: y - 4, width: 4, height: 18, color: TEAL });
    pg.drawText(limpa(t), { x: M + 12, y, size: 13, font: B, color: NAVY });
    y -= 26;
  };
  topo(true);
  titulo("Onde você está hoje");
  texto(R.resumo || "", { size: 11, gap: 10 });
  if ((R.diagnostico || []).length) {
    titulo("Diagnóstico");
    for (const d of R.diagnostico) {
      if (y < 90) novaPg();
      const [lb, cor] = NIV[d.nivel] || NIV.atencao;
      pg.drawText(limpa(d.area), { x: M, y, size: 11, font: B, color: NAVY });
      const lw = B.widthOfTextAtSize(limpa(lb), 8.5);
      pg.drawRectangle({ x: W - M - lw - 14, y: y - 3, width: lw + 14, height: 15, color: cor });
      pg.drawText(limpa(lb), { x: W - M - lw - 7, y: y + 1, size: 8.5, font: B, color: rgb(1, 1, 1) });
      y -= 16;
      texto(d.situacao, { gap: 8 });
    }
  }
  const lista = (t: string, L: string[]) => { if (!L || !L.length) return; titulo(t); for (const x of L) { if (y < 70) novaPg(); pg.drawText("•", { x: M, y, size: 11, font: B, color: TEAL }); texto(x, { x: M + 14 }); } y -= 6; };
  lista("O que está indo bem", R.pontos_fortes);
  lista("O que pede atenção", R.atencao);
  titulo("Seus próximos 5 passos");
  (R.passos || []).forEach((p: any, i: number) => {
    if (y < 120) novaPg();
    const linhas = quebra(p.como, F, 10, W - 2 * M - 52).length;
    const alt = 40 + linhas * 14.5;
    pg.drawRectangle({ x: M, y: y - alt + 16, width: W - 2 * M, height: alt, color: BEGE });
    pg.drawCircle({ x: M + 20, y: y + 2, size: 12, color: NAVY });
    pg.drawText(String(i + 1), { x: M + 16.5, y: y - 2, size: 11, font: B, color: rgb(1, 1, 1) });
    pg.drawText(limpa(p.titulo).slice(0, 80), { x: M + 42, y, size: 11.5, font: B, color: NAVY });
    y -= 18;
    texto(p.como, { x: M + 42, larg: W - 2 * M - 52, size: 10, gap: 0 });
    pg.drawText(limpa("Prazo: " + p.prazo), { x: M + 42, y, size: 9, font: B, color: TEAL });
    y -= 26;
  });
  if (R.frase) { y -= 4; texto(R.frase, { font: B, size: 11, color: NAVY, gap: 10 }); }
  const n = doc.getPageCount();
  doc.getPages().forEach((p, i) => p.drawText(limpa(`Código 79 · Mentoria e Consultoria · ${i + 1}/${n}`), { x: M, y: 26, size: 8, font: F, color: rgb(0.55, 0.58, 0.62) }));
  return await doc.save();
}

// ---------- ciclo: procura encontros online que já terminaram ----------
const hojeISO = (ms: number) => new Date(ms - 3 * 3600e3).toISOString().slice(0, 10);
const inicioMs = (d: string, h: string) => Date.parse(`${d}T${h || "15:00"}:00-03:00`);
const dBR = (d: string) => d.slice(8, 10) + "/" + d.slice(5, 7) + "/" + d.slice(0, 4);

export async function ciclo(sb: Sb, at: string, cal: string, so?: string) {
  const { data: cd } = await sb.from("consultor_dados").select("dados").eq("k", "cons").maybeSingle();
  const C = (cd?.dados as any) || {}, E = C.enc || {}, agora = Date.now(), res: any[] = [];
  for (const cnpj of Object.keys(E)) {
    if (so && so !== cnpj) continue;
    const e = E[cnpj];
    if (!e || !e.gev || (e.modo || "online") === "presencial" || !/^\d{14}$/.test(cnpj)) continue;
    const ini = inicioMs(e.d, e.h), fim = ini + (e.dur || 60) * 6e4;
    if (agora < fim - 10 * 6e4 || agora > fim + 3 * 864e5) continue;
    const { data: ja } = await sb.from("encontro_relatorios").select("*").eq("cnpj", cnpj).eq("enc_d", e.d).eq("enc_h", e.h || "").maybeSingle();
    if (ja && (ja.status === "erro" || (ja.status === "pronto" && ja.video_url) || ja.status === "sem_transcricao")) continue;
    if (ja && ja.status === "pronto" && agora > fim + 864e5) continue; // vídeo não veio em 24 h: deixa
    try { res.push(await processa(sb, at, cal, cnpj, e, C, ja, fim)); }
    catch (x) {
      const m = String((x as Error).message || x).slice(0, 300);
      const t = (ja?.tentativas || 0) + 1;
      await sb.from("encontro_relatorios").upsert({ cnpj, enc_d: e.d, enc_h: e.h || "", status: m === "sem-ia" ? "aguardando" : t >= 6 ? "erro" : (ja?.status || "aguardando"), msg: m === "sem-ia" ? "Esperando a chave da IA (ANTHROPIC_API_KEY)" : m, tentativas: m === "sem-ia" ? 0 : t, atualizado_em: new Date().toISOString() }, { onConflict: "cnpj,enc_d,enc_h" });
      res.push({ cnpj, erro: m });
    }
  }
  return { ok: true, res };
}

async function processa(sb: Sb, at: string, cal: string, cnpj: string, e: any, C: any, ja: any, fim: number) {
  const base = { cnpj, enc_d: e.d, enc_h: e.h || "" };
  const salva = (o: any) => sb.from("encontro_relatorios").upsert({ ...base, ...o, atualizado_em: new Date().toISOString() }, { onConflict: "cnpj,enc_d,enc_h" });
  const ev = await gget(at, `https://www.googleapis.com/calendar/v3/calendars/${cal}/events/${encodeURIComponent(e.gev)}`);
  const codigo = ev.conferenceData?.conferenceId;
  if (!codigo) { await salva({ status: "sem_transcricao", msg: "O evento não tem sala do Meet" }); return { cnpj, msg: "sem meet" }; }
  const ini = inicioMs(e.d, e.h);
  const recs = (await todas(at, MEET + "conferenceRecords?filter=" + encodeURIComponent(`space.meeting_code = "${codigo}"`), "conferenceRecords"))
    .filter((r: any) => Date.parse(r.startTime) > ini - 3 * 3600e3).sort((a: any, b: any) => Date.parse(b.startTime) - Date.parse(a.startTime));
  const rec = recs[0];
  if (!rec || !rec.endTime) {
    if (Date.now() > fim + 12 * 3600e3) { await salva({ status: "sem_transcricao", msg: "Ninguém entrou na sala do Meet" }); return { cnpj, msg: "sem reunião" }; }
    await salva({ status: "aguardando", msg: "Esperando a reunião acontecer", conf: codigo }); return { cnpj, msg: "aguardando" };
  }
  // vídeo: deixa o link aberto para quem tem o link e usa o player do Drive
  let video = ja?.video_url || "";
  if (!video) {
    const gr = (await todas(at, MEET + rec.name + "/recordings", "recordings")).find((x: any) => x.state === "FILE_GENERATED" && x.driveDestination?.file);
    if (gr) {
      const fid = gr.driveDestination.file;
      await fetch(`https://www.googleapis.com/drive/v3/files/${fid}/permissions?supportsAllDrives=true`, { method: "POST", headers: H(at), body: JSON.stringify({ role: "reader", type: "anyone" }) });
      video = `https://drive.google.com/file/d/${fid}/preview`;
    }
  }
  if (ja?.status === "pronto") { if (video) await salva({ video_url: video }); return { cnpj, msg: video ? "vídeo" : "sem vídeo ainda" }; }
  const tr = (await todas(at, MEET + rec.name + "/transcripts", "transcripts")).find((x: any) => x.state === "FILE_GENERATED");
  if (!tr) {
    if (Date.now() > fim + 12 * 3600e3) { await salva({ status: "sem_transcricao", msg: "A transcrição não foi ligada nesta reunião", video_url: video || null }); return { cnpj, msg: "sem transcrição" }; }
    await salva({ status: "aguardando", msg: "Esperando o Google terminar a transcrição", conf: codigo, video_url: video || null }); return { cnpj, msg: "aguardando transcrição" };
  }
  const parts = await todas(at, MEET + rec.name + "/participants", "participants");
  const nomes: Record<string, string> = {};
  for (const p of parts) nomes[p.name] = p.signedinUser?.displayName || p.anonymousUser?.displayName || p.phoneUser?.displayName || "Participante";
  const ent = await todas(at, MEET + tr.name + "/entries", "transcriptEntries");
  let texto = "", ult = "";
  for (const x of ent) { const n = nomes[x.participant] || "Participante"; texto += (n !== ult ? `\n${n}: ` : " ") + (x.text || ""); ult = n; }
  texto = texto.trim();
  if (texto.length < 200) { await salva({ status: "sem_transcricao", msg: "Transcrição muito curta", video_url: video || null }); return { cnpj, msg: "curta" }; }
  const { data: cl } = await sb.from("clientes").select("nome").eq("cnpj", cnpj).maybeSingle();
  const nome = cl?.nome || "Cliente", tipo = (C.ctr?.[cnpj]?.tipo) || "Mentoria", data = dBR(e.d);
  const R = await diagnostico(nome, tipo, data, texto);
  const pdf = await gerarPdf(nome, tipo, data, R);
  const path = `${cnpj}/encontros/${e.d}-${(e.h || "").replace(":", "")}.pdf`;
  const up = await sb.storage.from("materiais").upload(path, pdf, { contentType: "application/pdf", upsert: true });
  if (up.error) throw new Error("Storage: " + up.error.message);
  const etapa = Number.isInteger(C.et?.[cnpj]) ? C.et[cnpj] : 0;
  await salva({ status: "pronto", msg: "", conf: codigo, transcricao: texto.slice(0, 200000), relatorio: R, pdf_path: path, video_url: video || null, etapa, tentativas: 0 });
  return { cnpj, msg: "pronto" };
}

// relatório a partir de uma transcrição colada pelo consultor (presencial gravado no celular, ou Meet sem transcrição)
export async function manual(sb: Sb, cnpj: string, d: string, h: string, texto: string, C: any, pdf?: string) {
  const { data: cl } = await sb.from("clientes").select("nome").eq("cnpj", cnpj).maybeSingle();
  const nome = cl?.nome || "Cliente", tipo = (C.ctr?.[cnpj]?.tipo) || "Mentoria", data = dBR(d);
  const R = await diagnostico(nome, tipo, data, texto, pdf);
  const arq = await gerarPdf(nome, tipo, data, R);
  const path = `${cnpj}/encontros/${d}-${(h || "").replace(":", "")}.pdf`;
  const up = await sb.storage.from("materiais").upload(path, arq, { contentType: "application/pdf", upsert: true });
  if (up.error) throw new Error("Storage: " + up.error.message);
  const etapa = Number.isInteger(C.et?.[cnpj]) ? C.et[cnpj] : 0;
  await sb.from("encontro_relatorios").upsert({ cnpj, enc_d: d, enc_h: h || "", status: "pronto", msg: "", transcricao: pdf ? "(PDF do Plaud)" : texto.slice(0, 200000), relatorio: R, pdf_path: path, etapa, tentativas: 0, atualizado_em: new Date().toISOString() }, { onConflict: "cnpj,enc_d,enc_h" });
  return { ok: true, path };
}
