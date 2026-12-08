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
const emailDe = (cnpj: string, n: number) => n > 1 ? `${cnpj}-s${n}@clientes.codigo79.app` : `${cnpj}@clientes.codigo79.app`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Método não permitido." }, 405);
  let body: { cnpj?: string; codigo?: string; senha?: string };
  try { body = await req.json(); } catch { return json({ erro: "Pedido inválido." }, 400); }
  const cnpj = String(body.cnpj || "").replace(/\D/g, "");
  const codigo = String(body.codigo || "").trim().toUpperCase();
  const senha = String(body.senha || "");
  if (!/^\d{14}$/.test(cnpj)) return json({ erro: "CNPJ inválido." }, 400);
  if (!/^C79-[A-Z0-9]{4}$/.test(codigo)) return json({ erro: "Código de acesso incorreto. Confira o código que você recebeu." }, 400);
  if (senha.length < 8) return json({ erro: "A senha precisa ter pelo menos 8 caracteres." }, 400);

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
