// Equipe pelo eSocial: ficha de cada colaborador e FGTS de cada mês, por CPF.
// Quem assina e fala com o eSocial é a ponte no Vercel (api/esocial-ponte.js), porque o eSocial pede o certificado
// por renegociação TLS e o Deno daqui não faz isso. Esta função decide o que consultar, respeita os limites e guarda.
// Limites do eSocial (manual do desenvolvedor v1.16): 10 acessos por dia por empregador (consulta + download somados),
// nada do dia 1 ao 7, janela de no máximo 31 dias, 50 eventos por resposta, data final até 1 hora antes de agora.
// Ações:
//   cron (header x-c79-cron, mesmo segredo do WhatsApp): roda para todo CNPJ ligado.
//   dono logado: {acao:'teste'} confere o certificado na ponte; {acao:'agora'} liga e roda já para o CNPJ dele;
//   {acao:'ligar', ligado} liga ou desliga.
// Segredos no Supabase: ESOCIAL_PONTE_SEGREDO (o mesmo do Vercel) e, se mudar o endereço, ESOCIAL_PONTE_URL.
import { createClient } from "npm:@supabase/supabase-js@2";
import { XMLParser } from "npm:fast-xml-parser@4.5.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-c79-cron",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

const PONTE = Deno.env.get("ESOCIAL_PONTE_URL") || "https://portalcodigo79.com.br/api/esocial-ponte";
const SEG = Deno.env.get("ESOCIAL_PONTE_SEGREDO") || "";
const LIM = 10;        // por dia, por empregador
const AUTO = 8;        // o agendador usa até 8 e deixa 2 para o botão "Buscar agora"
const H = 3600e3, D = 24 * H;

// hora de Brasília/Fortaleza (UTC-3, sem horário de verão)
const loc = (t: number) => new Date(t - 3 * H);
const hoje = () => loc(Date.now()).toISOString().slice(0, 10);
const dtEs = (t: number) => loc(t).toISOString().slice(0, 19); // formato xs:dateTime sem fuso, hora local
const deEs = (s: string) => Date.parse(s.slice(0, 19) + "-03:00");

const xp = new XMLParser({ removeNSPrefix: true, ignoreAttributes: false, attributeNamePrefix: "@", parseTagValue: false, trimValues: true });
// deno-lint-ignore no-explicit-any
type A = any;
const arr = (x: A) => (x == null ? [] : Array.isArray(x) ? x : [x]);
function acha(o: A, nome: string): A {
  if (!o || typeof o !== "object") return undefined;
  if (nome in o) return o[nome];
  for (const k of Object.keys(o)) { const r = acha(o[k], nome); if (r !== undefined) return r; }
  return undefined;
}
function todos(o: A, nome: string, out: A[] = []): A[] {
  if (!o || typeof o !== "object") return out;
  for (const k of Object.keys(o)) {
    if (k === nome) out.push(...arr(o[k]));
    else todos(o[k], nome, out);
  }
  return out;
}
const txt = (x: A) => (x == null ? undefined : typeof x === "object" ? (x["#text"] ?? undefined) : String(x));
const num = (x: A) => { const v = Number(txt(x)); return Number.isFinite(v) ? v : undefined; };
const limpa = (o: Record<string, A>) => { for (const k of Object.keys(o)) if (o[k] === undefined || o[k] === "") delete o[k]; return o; };

async function ponte(b: Record<string, unknown>) {
  if (!SEG) return { ok: false, erro: "A ponte do eSocial ainda não foi configurada (falta o segredo ESOCIAL_PONTE_SEGREDO no Supabase)." };
  try {
    const r = await fetch(PONTE, { method: "POST", headers: { "Content-Type": "application/json", "x-c79-ponte": SEG }, body: JSON.stringify(b) });
    if (r.status === 401) return { ok: false, erro: "A ponte recusou o segredo: confira se ESOCIAL_PONTE_SEGREDO é igual no Vercel e no Supabase." };
    if (r.status === 404) return { ok: false, erro: "A ponte do eSocial ainda não está publicada no site." };
    const j = await r.json();
    return j;
  } catch (e) {
    return { ok: false, erro: "Não consegui falar com a ponte: " + String(e).slice(0, 120) };
  }
}

const MSG: Record<string, string> = {
  "401": "O eSocial não reconheceu o certificado.",
  "405": "O eSocial já recebeu as 10 consultas de hoje desta empresa. Continuo amanhã.",
  "411": "Falta a procuração: o certificado da Código 79 ainda não tem procuração eletrônica desta empresa no e-CAC.",
};
function statusResp(doc: A) {
  const st = acha(doc, "status") || {};
  const cd = txt(st.cdResposta) || "";
  const desc = txt(st.descResposta) || "";
  return { cd, desc, ok: /^2\d\d$/.test(cd) };
}

// ---------- leitura dos eventos ----------
function endereco(e: A) {
  const b = e?.brasil || e?.exterior;
  if (!b) return undefined;
  const p = [[txt(b.tpLograd), txt(b.dscLograd)].filter(Boolean).join(" "), txt(b.nrLograd), txt(b.complemento), txt(b.bairro),
    [txt(b.cidade) || txt(b.nmCid), txt(b.uf)].filter(Boolean).join("/"), txt(b.cep) ? "CEP " + txt(b.cep) : ""].filter(Boolean);
  return p.join(", ");
}
function contrato(ic: A) {
  if (!ic) return {};
  return limpa({
    cargo: txt(ic.nmCargo), cbo: txt(ic.CBOCargo), funcao: txt(ic.nmFuncao), categoria: txt(ic.codCateg),
    salario: num(ic.remuneracao?.vrSalFx), unidSal: txt(ic.remuneracao?.undSalFixo),
    hrsSem: num(ic.horContratual?.qtdHrsSem), tpContr: txt(ic.duracao?.tpContr),
  });
}
function pessoais(t: A) {
  if (!t) return {};
  return limpa({
    nome: txt(t.nmTrab), nomeSocial: txt(t.nmSoc), sexo: txt(t.sexo), nasc: txt(t.nascimento?.dtNascto),
    estCivil: txt(t.estCiv), instrucao: txt(t.grauInstr), racaCor: txt(t.racaCor),
    endereco: endereco(t.endereco), fone: txt(t.contato?.fonePrinc), email: txt(t.contato?.emailPrinc),
  });
}

// deno-lint-ignore no-explicit-any
async function processa(sb: any, cnpj: string, id: string, esoc: A) {
  const tipoK = Object.keys(esoc || {}).find((k) => k.startsWith("evt"));
  if (!tipoK) return null;
  const ev = esoc[tipoK];
  const cpf = (txt(acha(ev, "cpfTrab")) || "").replace(/\D/g, "");
  const tipo = ({ evtAdmissao: "S-2200", evtAltCadastral: "S-2205", evtAltContratual: "S-2206", evtDeslig: "S-2299", evtBasesFGTS: "S-5003", evtRemun: "S-1200", evtTSVInicio: "S-2300" } as Record<string, string>)[tipoK] || tipoK;
  if (cpf.length !== 11) return tipo;
  const { data: p } = await sb.from("esocial_pessoas").select("ficha,adm,nome").eq("cnpj", cnpj).eq("cpf", cpf).maybeSingle();
  const ficha = { ...(p?.ficha || {}) };
  let mexeu = false;
  if (tipoK === "evtAdmissao" || tipoK === "evtTSVInicio") {
    const v = ev.vinculo || {};
    Object.assign(ficha, pessoais(ev.trabalhador), contrato(v.infoContrato || ev.infoTSVInicio?.infoComplementares?.cargoFuncao), limpa({
      matricula: txt(v.matricula) || txt(ev.infoTSVInicio?.matricula),
      adm: txt(v.infoRegimeTrab?.infoCeletista?.dtAdm) || txt(v.infoRegimeTrab?.infoEstatutario?.dtExercicio) || txt(ev.infoTSVInicio?.dtInicio),
    }));
    ficha.temAdmissao = true; mexeu = true;
  } else if (tipoK === "evtAltCadastral") {
    Object.assign(ficha, pessoais(ev.alteracao?.dadosTrabalhador)); mexeu = true;
  } else if (tipoK === "evtAltContratual") {
    const a = ev.altContratual || {};
    const dt = txt(a.altContratual?.dtAlteracao) || txt(a.dtAlteracao) || txt(acha(a, "dtAlteracao")) || "";
    if (!ficha.altEm || dt >= ficha.altEm) { Object.assign(ficha, contrato(a.infoContrato)); ficha.altEm = dt; mexeu = true; }
  } else if (tipoK === "evtDeslig") {
    ficha.deslig = txt(ev.infoDeslig?.dtDeslig); ficha.motivoDeslig = txt(ev.infoDeslig?.mtvDeslig); mexeu = true;
  } else if (tipoK === "evtBasesFGTS") {
    const per = txt(acha(ev.ideEvento, "perApur")) || "";
    if (/^\d{4}-\d{2}$/.test(per)) {
      let rem = 0, dps = 0, tem = false;
      for (const b of todos(ev, "basePerApur")) {
        const r = num(b.remFGTS), d = num(b.dpsFGTS);
        if (r != null) { rem += r; tem = true; }
        if (d != null) { dps += d; tem = true; }
      }
      if (tem) {
        await sb.from("esocial_fgts").upsert({
          cnpj, cpf, per, remuneracao: Math.round(rem * 100) / 100, deposito: Math.round(dps * 100) / 100,
          vencimento: txt(acha(ev, "dtVenc")) || null, evt_id: id, atualizado_em: new Date().toISOString(),
        });
      }
    }
  }
  if (mexeu) {
    const upd: Record<string, unknown> = { ficha, ficha_em: new Date().toISOString() };
    if (ficha.nome && !p?.nome) upd.nome = ficha.nome;
    if (ficha.adm && /^\d{4}-\d\d-\d\d$/.test(ficha.adm)) upd.adm = ficha.adm;
    if (p) await sb.from("esocial_pessoas").update(upd).eq("cnpj", cnpj).eq("cpf", cpf);
    else await sb.from("esocial_pessoas").insert({ cnpj, cpf, ...upd });
  }
  return tipo;
}

// ---------- uma rodada para um CNPJ ----------
// deno-lint-ignore no-explicit-any
async function roda(sb: any, cnpj: string, teto: number, maxChamadas: number) {
  const dia = hoje();
  if (+dia.slice(8, 10) <= 7) {
    const msg = "O eSocial não deixa consultar do dia 1 ao 7 de cada mês. Volto no dia 8.";
    await sb.from("esocial_sync").upsert({ cnpj, msg, ok: true, ultima_em: new Date().toISOString() });
    return { ok: true, msg, chamadas: 0 };
  }
  if (!SEG) {
    const msg = "A ligação com o eSocial ainda não foi configurada.";
    await sb.from("esocial_sync").upsert({ cnpj, msg, ok: false, ultima_em: new Date().toISOString() });
    return { ok: false, msg, chamadas: 0 };
  }
  const { data: s0 } = await sb.from("esocial_sync").select("*").eq("cnpj", cnpj).maybeSingle();
  let usados = s0 && s0.dia === dia ? s0.usados : 0;
  let chamadas = 0, msg = "", ok = true, baixados = 0;
  const gasta = async () => { usados++; chamadas++; await sb.from("esocial_sync").upsert({ cnpj, dia, usados }); };
  const fim = Date.now() + 110e3;

  while (usados < teto && chamadas < maxChamadas && Date.now() < fim) {
    // 1) baixar eventos já achados
    const { data: pend } = await sb.from("esocial_evt").select("id,tentativas").eq("cnpj", cnpj).eq("baixado", false).lt("tentativas", 3).order("criado_em").limit(50);
    if (pend && pend.length) {
      await gasta();
      const r = await ponte({ acao: "download", cnpj, ids: pend.map((x: A) => x.id) });
      if (!r.ok) { ok = false; msg = r.erro; break; }
      const doc = xp.parse(r.xml || "");
      const st = statusResp(acha(doc, "retornoSolicDownloadEvts") || doc);
      if (!st.ok) { ok = false; msg = MSG[st.cd] || `eSocial: ${st.desc || "resposta " + st.cd}`; await sb.from("esocial_evt").update({ tentativas: (pend[0].tentativas || 0) + 1 }).eq("cnpj", cnpj).in("id", pend.map((x: A) => x.id)); break; }
      const vistos = new Set<string>();
      for (const a of todos(doc, "arquivo")) {
        const esoc = acha(a.evt, "eSocial");
        const ev = esoc && Object.values(esoc).find((v: A) => v && typeof v === "object" && v["@Id"]) as A;
        const id = ev?.["@Id"] || "";
        if (!id) continue;
        vistos.add(id);
        const tipo = await processa(sb, cnpj, id, esoc);
        await sb.from("esocial_evt").update({ baixado: true, tipo }).eq("cnpj", cnpj).eq("id", id);
        baixados++;
      }
      for (const x of pend) if (!vistos.has(x.id)) await sb.from("esocial_evt").update({ tentativas: (x.tentativas || 0) + 1 }).eq("cnpj", cnpj).eq("id", x.id);
      continue;
    }

    // 2) escolher a próxima consulta
    const { data: P } = await sb.from("esocial_pessoas").select("cpf,adm,ficha,ate,busca_adm").eq("cnpj", cnpj);
    if (!P || !P.length) { msg = "Coloque o CPF das pessoas da equipe para eu buscar no eSocial."; break; }
    const agora = Date.now() - H - 60e3;
    let alvo: A = null, ini = 0, fimJ = 0, modo = "";
    // 2a) eventos recentes (FGTS do mês, mudanças de salário), de 3 em 3 dias por pessoa
    const rec = P.filter((p: A) => !p.ate || Date.parse(p.ate) < agora - 3 * D).sort((a: A, b: A) => (a.ate ? Date.parse(a.ate) : 0) - (b.ate ? Date.parse(b.ate) : 0));
    if (rec.length) {
      alvo = rec[0]; modo = "rec";
      ini = alvo.ate ? Date.parse(alvo.ate) : agora - 62 * D;
      fimJ = Math.min(ini + 31 * D - 1000, agora);
    } else {
      // 2b) ficha: procurar a admissão (S-2200), pela data informada ou andando para trás de 31 em 31 dias (até 15 anos)
      const sem = P.filter((p: A) => !(p.ficha && p.ficha.temAdmissao) && !(p.ficha && p.ficha.semAdmissao));
      if (sem.length) {
        alvo = sem[0]; modo = "adm";
        if (alvo.busca_adm) fimJ = Date.parse(alvo.busca_adm + "T23:59:59-03:00");
        else if (alvo.adm) fimJ = Math.min(Date.parse(alvo.adm + "T23:59:59-03:00") + 5 * D, agora);
        else fimJ = agora - 62 * D;
        ini = fimJ - 31 * D + 1000;
        if (fimJ < Date.now() - 15 * 365 * D) {
          await sb.from("esocial_pessoas").update({ ficha: { ...(alvo.ficha || {}), semAdmissao: true } }).eq("cnpj", cnpj).eq("cpf", alvo.cpf);
          continue;
        }
      }
    }
    if (!alvo) { msg = msg || "Tudo em dia."; break; }
    if (fimJ - ini < H) { await sb.from("esocial_pessoas").update({ ate: new Date(fimJ).toISOString() }).eq("cnpj", cnpj).eq("cpf", alvo.cpf); continue; }

    await gasta();
    const r = await ponte({ acao: "consulta", cnpj, cpf: alvo.cpf, dtIni: dtEs(ini), dtFim: dtEs(fimJ) });
    if (!r.ok) { ok = false; msg = r.erro; break; }
    const doc = xp.parse(r.xml || "");
    const st = statusResp(acha(doc, "retornoConsultaIdentificadoresEvts") || doc);
    if (!st.ok) { ok = false; msg = MSG[st.cd] || `eSocial: ${st.desc || "resposta " + st.cd}`; break; }
    const ids = todos(doc, "identificadorEvt").map((x: A) => ({ id: txt(x.id), nr: txt(x.nrRec) })).filter((x) => x.id);
    if (ids.length) {
      await sb.from("esocial_evt").upsert(ids.map((x) => ({ cnpj, id: x.id, cpf: alvo.cpf, nr_rec: x.nr || null })), { onConflict: "cnpj,id", ignoreDuplicates: true });
    }
    const tot = num(acha(doc, "qtdeTotEvtsConsulta")) || ids.length;
    const ult = txt(acha(doc, "dhUltimoEvtRetornado"));
    if (modo === "rec") {
      const ate = tot > ids.length && ult ? deEs(ult) : fimJ;
      await sb.from("esocial_pessoas").update({ ate: new Date(ate).toISOString() }).eq("cnpj", cnpj).eq("cpf", alvo.cpf);
    } else {
      // continua para trás na próxima vez (se a admissão aparecer no download, a busca para sozinha)
      const prox = tot > ids.length && ult ? deEs(ult) + 31 * D : ini - 1000;
      await sb.from("esocial_pessoas").update({ busca_adm: dtEs(Math.min(prox, ini - 1000)).slice(0, 10) }).eq("cnpj", cnpj).eq("cpf", alvo.cpf);
    }
  }
  if (!msg) msg = usados >= teto ? (teto >= LIM ? "Usei as 10 consultas de hoje. Continuo amanhã." : "Usei as consultas automáticas de hoje. Continuo amanhã.") : "Atualizado.";
  if (baixados) msg += ` ${baixados} ${baixados > 1 ? "registros lidos" : "registro lido"}.`;
  await sb.from("esocial_sync").upsert({ cnpj, dia, usados, ok, msg: msg.trim(), ultima_em: new Date().toISOString() });
  return { ok, msg: msg.trim(), chamadas, usados };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Método não permitido." }, 405);
  const url = Deno.env.get("SUPABASE_URL")!;
  const sb = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  let b: Record<string, unknown> = {};
  try { b = await req.json(); } catch { /* corpo vazio */ }

  if (b.acao === "cron") {
    const { data: ok } = await sb.rpc("wa_cron_ok", { p: req.headers.get("x-c79-cron") || "" });
    if (!ok) return json({ erro: "Não autorizado." }, 401);
    const h = loc(Date.now()).getUTCHours();
    if (h < 7 || h > 22) return json({ ok: true, msg: "fora do horário" });
    const { data: L } = await sb.from("esocial_sync").select("cnpj").eq("ligado", true);
    const out: A[] = [];
    for (const x of L || []) out.push({ cnpj: x.cnpj, ...(await roda(sb, x.cnpj, AUTO, 3)) });
    return json({ ok: true, out });
  }

  const auth = req.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return json({ erro: "Entre no portal primeiro." }, 401);
  const us = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false }, global: { headers: { Authorization: auth } } });
  const { data: cnpj } = await us.rpc("cnpj_dono");
  if (!cnpj) return json({ erro: "Só o dono do restaurante pode fazer isso." }, 403);

  if (b.acao === "teste") {
    const r = await ponte({ acao: "teste" });
    return json(r.ok ? { ok: true, titular: r.titular, validade: r.validade } : { ok: false, erro: r.erro });
  }
  if (b.acao === "ligar") {
    await sb.from("esocial_sync").upsert({ cnpj, ligado: !!b.ligado });
    return json({ ok: true });
  }
  if (b.acao === "agora") {
    await sb.from("esocial_sync").upsert({ cnpj, ligado: true });
    return json(await roda(sb, cnpj, LIM, 4));
  }
  return json({ erro: "Ação desconhecida." }, 400);
});
