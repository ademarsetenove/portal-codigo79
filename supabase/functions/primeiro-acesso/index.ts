// Primeiro acesso: valida CNPJ + código de convite e cria (ou troca) a senha do dono ou de um sócio.
// Cada sócio tem o próprio login no mesmo CNPJ: o titular usa <cnpj>@..., o sócio N usa <cnpj>-sN@...
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

async function sha256(t: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
// Senha forte (pedido do Ademar, 08/12): 8 ou mais caracteres, com letra maiúscula, minúscula, número e símbolo.
const senhaErro = (s: string) =>
  s.length < 8 ? "A senha precisa ter pelo menos 8 caracteres."
  : !/[A-Z]/.test(s) ? "A senha precisa ter uma letra maiúscula."
  : !/[a-z]/.test(s) ? "A senha precisa ter uma letra minúscula."
  : !/[0-9]/.test(s) ? "A senha precisa ter um número."
  : !/[^A-Za-z0-9]/.test(s) ? "A senha precisa ter um símbolo, como ! @ # * ou $."
  : s.length > 72 ? "A senha pode ter no máximo 72 caracteres." : "";
const EMAIL_CONS = "consultor@clientes.codigo79.app";
const emailDe = (cnpj: string, n: number) => n > 1 ? `${cnpj}-s${n}@clientes.codigo79.app` : `${cnpj}@clientes.codigo79.app`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Método não permitido." }, 405);
  let body: { cnpj?: string; codigo?: string; senha?: string; consultor?: boolean };
  try { body = await req.json(); } catch { return json({ erro: "Pedido inválido." }, 400); }
  if (body.consultor === true) return consultor(body);
  if (/^G79-/i.test(String(body.codigo || "").trim())) return gerente(body);
  const cnpj = String(body.cnpj || "").replace(/\D/g, "");
  const codigo = String(body.codigo || "").trim().toUpperCase();
  const senha = String(body.senha || "");
  if (!/^\d{14}$/.test(cnpj)) return json({ erro: "CNPJ inválido." }, 400);
  if (!/^C79-[A-Z0-9]{4}$/.test(codigo)) return json({ erro: "Código de acesso incorreto. Confira o código que você recebeu." }, 400);
  { const e = senhaErro(senha); if (e) return json({ erro: e }, 400); }

  const url = Deno.env.get("SUPABASE_URL")!;
  const sb = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const hash = await sha256(`${cnpj}:${codigo}`);
  const { data: conv } = await sb.from("convites").select("id,socio,nome").eq("cnpj", cnpj).eq("papel", "dono")
    .eq("codigo_hash", hash).is("usado_em", null).maybeSingle();
  if (!conv) return json({ erro: "Código de acesso incorreto ou já usado. Peça um código novo." }, 400);
  const n = Math.max(1, Number(conv.socio) || 1);
  const email = emailDe(cnpj, n);

  // Sócios do mesmo CNPJ entram com o CNPJ e a própria senha: duas pessoas não podem ter a mesma senha.
  const { data: outros } = await sb.from("perfis").select("socio").eq("cnpj", cnpj).eq("papel", "dono").eq("ativo", true).neq("socio", n);
  if (outros && outros.length) {
    const anon = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false } });
    for (const o of outros) {
      const { data: t } = await anon.auth.signInWithPassword({ email: emailDe(cnpj, Number(o.socio) || 1), password: senha });
      if (t?.session) {
        await anon.auth.signOut().catch(() => {});
        return json({ erro: "Esta senha já é usada por outro sócio desta empresa. Escolha outra." }, 400);
      }
    }
  }

  const { data: cli } = await sb.from("clientes").select("dono").eq("cnpj", cnpj).maybeSingle();
  const nome = n > 1 ? (conv.nome || `Sócio ${n}`) : (cli?.dono ?? null);
  const { data: perfil } = await sb.from("perfis").select("user_id").eq("cnpj", cnpj).eq("papel", "dono").eq("socio", n).maybeSingle();
  if (perfil) {
    const { error } = await sb.auth.admin.updateUserById(perfil.user_id, { password: senha });
    if (error) return json({ erro: "Não foi possível trocar a senha. Tente de novo." }, 500);
    await sb.from("perfis").update(n > 1 && conv.nome ? { ativo: true, nome: conv.nome } : { ativo: true }).eq("user_id", perfil.user_id);
  } else {
    const { data: u, error } = await sb.auth.admin.createUser({ email, password: senha, email_confirm: true });
    if (error || !u.user) return json({ erro: "Não foi possível criar o acesso. Tente de novo." }, 500);
    const { error: e2 } = await sb.from("perfis").insert({ user_id: u.user.id, cnpj, papel: "dono", nome, socio: n });
    if (e2) return json({ erro: "Não foi possível criar o acesso. Tente de novo." }, 500);
  }
  await sb.from("convites").update({ usado_em: new Date().toISOString() }).eq("id", conv.id);
  return json({ ok: true, email, socio: n, nome });
});

// Primeiro acesso do consultor: código C79 de uso único em convites_consultor, guardado em sha256("consultor:<código>").
async function consultor(body: { codigo?: string; senha?: string }) {
  const codigo = String(body.codigo || "").trim().toUpperCase();
  const senha = String(body.senha || "");
  if (!/^C79-[A-Z0-9]{8}$/.test(codigo)) return json({ erro: "Código incorreto. Confira o código que você recebeu." }, 400);
  { const e = senhaErro(senha); if (e) return json({ erro: e }, 400); }
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const hash = await sha256(`consultor:${codigo}`);
  const { data: conv } = await sb.from("convites_consultor").select("id,login,nome").eq("codigo_hash", hash).is("usado_em", null).maybeSingle();
  if (!conv) return json({ erro: "Código incorreto ou já usado." }, 400);
  // Equipe do Backstage (14/12): convite com login vira <login>@equipe.codigo79.app; sem login é o consultor principal.
  const login = conv.login ? String(conv.login) : null;
  if (login && !/^[a-z][a-z0-9.]{1,23}$/.test(login)) return json({ erro: "Convite inválido." }, 400);
  const email = login ? `${login}@equipe.codigo79.app` : EMAIL_CONS;
  let q = sb.from("perfis").select("user_id").eq("papel", "consultor");
  q = login ? q.eq("login", login) : q.is("login", null);
  const { data: perfil } = await q.limit(1).maybeSingle();
  if (perfil) {
    const { error } = await sb.auth.admin.updateUserById(perfil.user_id, { password: senha });
    if (error) return json({ erro: "Não foi possível trocar a senha. Tente de novo." }, 500);
    if (login) await sb.from("perfis").update({ ativo: true }).eq("user_id", perfil.user_id);
  } else {
    const { data: u, error } = await sb.auth.admin.createUser({ email, password: senha, email_confirm: true });
    if (error || !u.user) return json({ erro: "Não foi possível criar o acesso. Tente de novo." }, 500);
    const { error: e2 } = await sb.from("perfis").insert({ user_id: u.user.id, cnpj: null, papel: "consultor", nome: login ? (conv.nome || login) : "Código 79", socio: 1, login });
    if (e2) return json({ erro: "Não foi possível criar o acesso. Tente de novo." }, 500);
  }
  await sb.from("convites_consultor").update({ usado_em: new Date().toISOString() }).eq("id", conv.id);
  return json({ ok: true, email, login, nome: login ? (conv.nome || login) : null });
}

// Primeiro acesso do gerente (11/12): código G79-XXXX gerado pelo dono (RPC convite_gerente), de uso único.
// Cada gerente tem o próprio login: <cnpj>-gN@clientes.codigo79.app. Ele entra com o CNPJ e a senha.
async function gerente(body: { cnpj?: string; codigo?: string; senha?: string }) {
  const cnpj = String(body.cnpj || "").replace(/\D/g, "");
  const codigo = String(body.codigo || "").trim().toUpperCase();
  const senha = String(body.senha || "");
  if (!/^\d{14}$/.test(cnpj)) return json({ erro: "CNPJ inválido." }, 400);
  if (!/^G79-[A-Z0-9]{4}$/.test(codigo)) return json({ erro: "Código de gerente incorreto. Confira com o dono do restaurante." }, 400);
  { const e = senhaErro(senha); if (e) return json({ erro: e }, 400); }
  const url = Deno.env.get("SUPABASE_URL")!;
  const sb = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const hash = await sha256(`${cnpj}:${codigo}`);
  const { data: conv } = await sb.from("convites").select("id,socio,nome").eq("cnpj", cnpj).eq("papel", "gerente")
    .eq("codigo_hash", hash).is("usado_em", null).maybeSingle();
  if (!conv) return json({ erro: "Código de gerente incorreto ou já usado. Peça um código novo ao dono." }, 400);
  const n = Math.max(1, Number(conv.socio) || 1);
  const email = `${cnpj}-g${n}@clientes.codigo79.app`;
  const { data: outros } = await sb.from("perfis").select("socio").eq("cnpj", cnpj).eq("papel", "gerente").eq("ativo", true).neq("socio", n);
  if (outros && outros.length) {
    const anon = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false } });
    for (const o of outros) {
      const { data: t } = await anon.auth.signInWithPassword({ email: `${cnpj}-g${Number(o.socio) || 1}@clientes.codigo79.app`, password: senha });
      if (t?.session) { await anon.auth.signOut().catch(() => {}); return json({ erro: "Esta senha já é usada por outro gerente desta empresa. Escolha outra." }, 400); }
    }
  }
  const { data: perfil } = await sb.from("perfis").select("user_id").eq("cnpj", cnpj).eq("papel", "gerente").eq("socio", n).maybeSingle();
  if (perfil) {
    const { error } = await sb.auth.admin.updateUserById(perfil.user_id, { password: senha });
    if (error) return json({ erro: "Não foi possível trocar a senha. Tente de novo." }, 500);
    await sb.from("perfis").update({ ativo: true, nome: conv.nome || null, senha_prov_em: null }).eq("user_id", perfil.user_id);
  } else {
    const { data: u, error } = await sb.auth.admin.createUser({ email, password: senha, email_confirm: true });
    if (error || !u.user) return json({ erro: "Não foi possível criar o acesso. Tente de novo." }, 500);
    const { error: e2 } = await sb.from("perfis").insert({ user_id: u.user.id, cnpj, papel: "gerente", nome: conv.nome || null, socio: n });
    if (e2) return json({ erro: "Não foi possível criar o acesso. Tente de novo." }, 500);
  }
  await sb.from("convites").update({ usado_em: new Date().toISOString() }).eq("id", conv.id);
  return json({ ok: true, email, gerente: n, nome: conv.nome || null });
}
