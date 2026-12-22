// Primeiro acesso do contador (22/12): código K79-XXXXXXXX gerado pelo dono (RPC contador_codigo), de uso único, vale 7 dias.
// Cada contador tem o próprio login no CNPJ do restaurante: <cnpj>-cN@clientes.codigo79.app. Ele entra com o CNPJ e a senha.
// O mesmo código troca a senha de quem já tinha acesso. Não mexe em perfis: o contador só existe na tabela contadores.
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
// A mesma regra de senha da função primeiro-acesso.
const senhaErro = (s: string) =>
  s.length < 8 ? "A senha precisa ter pelo menos 8 caracteres."
  : !/[A-Z]/.test(s) ? "A senha precisa ter uma letra maiúscula."
  : !/[a-z]/.test(s) ? "A senha precisa ter uma letra minúscula."
  : !/[0-9]/.test(s) ? "A senha precisa ter um número."
  : !/[^A-Za-z0-9]/.test(s) ? "A senha precisa ter um símbolo, como ! @ # * ou $."
  : s.length > 72 ? "A senha pode ter no máximo 72 caracteres." : "";
const emailDe = (cnpj: string, n: number) => `${cnpj}-c${n}@clientes.codigo79.app`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Método não permitido." }, 405);
  let body: { cnpj?: string; codigo?: string; senha?: string };
  try { body = await req.json(); } catch { return json({ erro: "Pedido inválido." }, 400); }
  const cnpj = String(body.cnpj || "").replace(/\D/g, "");
  const codigo = String(body.codigo || "").trim().toUpperCase();
  const senha = String(body.senha || "");
  if (!/^\d{14}$/.test(cnpj)) return json({ erro: "CNPJ inválido." }, 400);
  if (!/^K79-[A-Z0-9]{8}$/.test(codigo)) return json({ erro: "Código do contador incorreto. Confira com o dono do restaurante." }, 400);
  { const e = senhaErro(senha); if (e) return json({ erro: e }, 400); }

  const url = Deno.env.get("SUPABASE_URL")!;
  const sb = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: k } = await sb.from("contadores").select("id,n,nome,user_id,codigo_hash,codigo_em").eq("cnpj", cnpj).eq("ativo", true)
    .eq("codigo_hash", await sha256(`${cnpj}:${codigo}`)).maybeSingle();
  if (!k) return json({ erro: "Código do contador incorreto ou já usado. Peça um código novo ao dono do restaurante." }, 400);
  if (!k.codigo_em || Date.now() - new Date(k.codigo_em).getTime() > 7 * 864e5) return json({ erro: "Este código venceu. Peça um código novo ao dono do restaurante." }, 400);

  // Dois contadores do mesmo CNPJ entram com o CNPJ e a senha: não podem ter a mesma senha.
  const { data: outros } = await sb.from("contadores").select("n").eq("cnpj", cnpj).eq("ativo", true).not("user_id", "is", null).neq("n", k.n);
  if (outros && outros.length) {
    const anon = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false } });
    for (const o of outros) {
      const { data: t } = await anon.auth.signInWithPassword({ email: emailDe(cnpj, o.n), password: senha });
      if (t?.session) { await anon.auth.signOut().catch(() => {}); return json({ erro: "Escolha outra senha, por favor." }, 400); }
    }
  }

  // Usa o código antes de criar a senha: dois pedidos ao mesmo tempo não passam os dois.
  const { data: pego } = await sb.from("contadores").update({ codigo_hash: null }).eq("id", k.id).eq("codigo_hash", k.codigo_hash).select("id");
  if (!pego || !pego.length) return json({ erro: "Este código acabou de ser usado. Peça um código novo ao dono do restaurante." }, 400);
  const volta = async () => { await sb.from("contadores").update({ codigo_hash: k.codigo_hash }).eq("id", k.id); return json({ erro: "Não foi possível criar o acesso. Tente de novo." }, 500); };

  const email = emailDe(cnpj, k.n);
  if (k.user_id) {
    const { error } = await sb.auth.admin.updateUserById(k.user_id, { password: senha });
    if (error) return volta();
  } else {
    const { data: u, error } = await sb.auth.admin.createUser({ email, password: senha, email_confirm: true });
    if (error || !u.user) return volta();
    const { error: e2 } = await sb.from("contadores").update({ user_id: u.user.id }).eq("id", k.id);
    if (e2) { await sb.auth.admin.deleteUser(u.user.id).catch(() => {}); return volta(); }
  }
  return json({ ok: true, email, n: k.n, nome: k.nome });
});
