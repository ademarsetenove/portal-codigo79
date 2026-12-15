// Radar de fornecedores, parte da Receita Federal (pedido do Ademar em 12/12, plano grátis da CNPJá).
// Busca empresas ativas, com telefone, na cidade do cliente, por atividade (CNAE).
// Precisa do segredo CNPJA_API_KEY. Guarda o resultado por 30 dias (radar_receita_cache) para gastar pouca cota.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

// 14/12: o Ademar reclamou de fornecedor aleatório. As categorias ficaram mais finas e só com CNAE principal
// de atacado ou fábrica que vende para restaurante (o antigo "emb" trazia sucata, CNAE 4687703).
// A ordem é pelo capital social, do maior para o menor: distribuidoras de verdade aparecem primeiro.
const CATS: Record<string, string[]> = {
  alim: ["4639701", "4639702", "4691500", "4637199"], // mercearia / secos em geral
  graos: ["4632001", "4632002", "4632003", "4637105"], // grãos, farinhas, massas
  oleo: ["4637101", "4637102", "4637103"], // café, açúcar, óleos e gorduras
  carne: ["4634601", "4634699", "1013901"], // bovina, suína e fábrica de produtos de carne
  frango: ["4634602", "1012101"],
  peixe: ["4634603"],
  horti: ["4633801"],
  ovos: ["4633802"],
  lat: ["4631100", "1052000"],
  paes: ["4637104", "1091101"], // pão de hambúrguer, pão de forma (padaria industrial)
  doces: ["4637106", "4637107"], // sorvetes, chocolates e confeitos
  beb: ["4635401", "4635402", "4635403", "4635499"],
  emb: ["4686902", "2222600", "1732000"], // embalagens (atacado e fábrica)
  limp: ["4649408", "4649409"],
  gas: ["4682600", "4784900"],
};
// Nome que nunca é fornecedor de restaurante, mesmo com CNAE parecido.
const FORA = /sucata|ferro velho|recicla|residuo|metais|bar e restaurante|lanchonete/;
const nrm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "método" }, 405);
  const key = Deno.env.get("CNPJA_API_KEY");
  if (!key) return json({ erro: "sem_chave" }, 503);
  const url = Deno.env.get("SUPABASE_URL")!;
  const sbU = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
  });
  const { data: u } = await sbU.auth.getUser();
  if (!u?.user) return json({ erro: "login" }, 401);
  const adm = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  let body: { cat?: string };
  try { body = await req.json(); } catch { return json({ erro: "corpo" }, 400); }
  const cat = String(body.cat || "");
  if (!CATS[cat]) return json({ erro: "cat" }, 400);
  const { data: pf } = await adm.from("perfis").select("cnpj").eq("user_id", u.user.id).eq("ativo", true).in("papel", ["dono", "gerente"]).limit(1).maybeSingle();
  if (!pf?.cnpj) return json({ erro: "login" }, 401);
  const { data: cl } = await adm.from("clientes").select("cidade,uf").eq("cnpj", pf.cnpj).maybeSingle();
  const cidade = String(cl?.cidade || "").split(",")[0], uf = String(cl?.uf || "").toUpperCase();
  if (!cidade || !uf) return json({ erro: "cidade" }, 400);
  // código IBGE da cidade
  let ibge = "";
  try {
    const r = await fetch(`https://servicodados.ibge.gov.br/api/v1/localidades/estados/${uf}/municipios`);
    const L = await r.json() as { id: number; nome: string }[];
    ibge = String(L.find((m) => nrm(m.nome) === nrm(cidade))?.id || "");
  } catch { /* sem IBGE */ }
  if (!ibge) return json({ erro: "cidade" }, 400);
  const ck = `v2:${ibge}:${cat}`;
  const { data: cache } = await adm.from("radar_receita_cache").select("dados,em").eq("chave", ck).maybeSingle();
  if (cache && Date.now() - new Date(cache.em).getTime() < 30 * 864e5) return json({ cidade, rows: cache.dados });
  const q = new URLSearchParams({
    "status.code.in": "ACTIVE",
    "address.municipality.in": ibge,
    "primaryActivity.code.in": CATS[cat].join(","),
    "phones.gte": "1",
    "sort": "company.shareCapital",
    "order": "DESC",
    "limit": "25",
  });
  let r = await fetch(`https://api.cnpja.com/v2/establishments?${q}`, { headers: { Authorization: key } });
  if (r.status === 400) { // se a ordenação não for aceita, busca sem ela
    q.delete("sort"); q.delete("order");
    r = await fetch(`https://api.cnpja.com/v2/establishments?${q}`, { headers: { Authorization: key } });
  }
  if (!r.ok) return json({ erro: "cnpja", status: r.status }, 502);
  // deno-lint-ignore no-explicit-any
  const d: any = await r.json();
  // deno-lint-ignore no-explicit-any
  const tel = (p: any) => typeof p === "string" ? p : `${p?.area || ""}${p?.number || ""}`;
  // deno-lint-ignore no-explicit-any
  const rows = (d.records || []).filter((x: any) => !FORA.test(nrm(`${x.tradeName || ""} ${x.company?.legalName || ""}`))).map((x: any) => ({
    cnpj: x.taxId,
    nome: x.tradeName || x.company?.legalName || "",
    razao: x.company?.legalName || "",
    tel: String(tel((x.phones || [])[0])).replace(/\D/g, ""),
    bairro: x.address?.district || "",
    ativ: x.primaryActivity?.label || "",
  // deno-lint-ignore no-explicit-any
  })).filter((r: any, i: number, A: any[]) => r.tel && A.findIndex((o) => o.cnpj === r.cnpj) === i);
  await adm.from("radar_receita_cache").upsert({ chave: ck, dados: rows, em: new Date().toISOString() });
  return json({ cidade, rows });
});
