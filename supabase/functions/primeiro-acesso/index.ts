// Primeiro acesso: valida CNPJ + código de convite e cria (ou troca) a senha do dono.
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

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const hash = await sha256(`${cnpj}:${codigo}`);
  const { data: conv } = await sb.from("convites").select("id").eq("cnpj", cnpj).eq("papel", "dono")
    .eq("codigo_hash", hash).is("usado_em", null).maybeSingle();
  if (!conv) return json({ erro: "Código de acesso incorreto ou já usado. Peça um código novo à equipe Código 79." }, 400);

  const { data: cli } = await sb.from("clientes").select("dono").eq("cnpj", cnpj).maybeSingle();
  const email = `${cnpj}@clientes.codigo79.app`;
  const { data: perfil } = await sb.from("perfis").select("user_id").eq("cnpj", cnpj).eq("papel", "dono").maybeSingle();
  if (perfil) {
    const { error } = await sb.auth.admin.updateUserById(perfil.user_id, { password: senha });
    if (error) return json({ erro: "Não foi possível trocar a senha. Tente de novo." }, 500);
  } else {
    const { data: u, error } = await sb.auth.admin.createUser({ email, password: senha, email_confirm: true });
    if (error || !u.user) return json({ erro: "Não foi possível criar o acesso. Tente de novo." }, 500);
    const { error: e2 } = await sb.from("perfis").insert({ user_id: u.user.id, cnpj, papel: "dono", nome: cli?.dono ?? null });
    if (e2) return json({ erro: "Não foi possível criar o acesso. Tente de novo." }, 500);
  }
  await sb.from("convites").update({ usado_em: new Date().toISOString() }).eq("id", conv.id);
  return json({ ok: true, email });
});
