// Login da equipe criado pelo dono (02/01/2027). verify_jwt false: a autenticação é feita aqui, pelo token de quem chama.
// criar  (só o dono): cria o login da pessoa N, ou troca a senha dela, com uma senha PROVISÓRIA.
// trocar (a pessoa, já dentro com a provisória): cria a própria senha. Até trocar, cnpj_membro() não libera nenhum dado.
// A senha provisória vale 7 dias e nunca é guardada em tabela. O login é <cnpj>-gN@clientes.codigo79.app, igual ao do código G79.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
// A mesma regra de senha da função primeiro-acesso.
const senhaErro = (s: string) =>
  s.length < 8 ? "A senha precisa ter pelo menos 8 caracteres."
  : !/[A-Z]/.test(s) ? "A senha precisa ter uma letra maiúscula."
  : !/[a-z]/.test(s) ? "A senha precisa ter uma letra minúscula."
  : !/[0-9]/.test(s) ? "A senha precisa ter um número."
  : !/[^A-Za-z0-9]/.test(s) ? "A senha precisa ter um símbolo, como ! @ # * ou $."
  : s.length > 72 ? "A senha pode ter no máximo 72 caracteres." : "";
const emailDe = (cnpj: string, n: number) => `${cnpj}-g${n}@clientes.codigo79.app`;
const VALE = 7 * 864e5;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Método não permitido." }, 405);
  let body: { acao?: string; n?: number; nome?: string; senha?: string; atual?: string };
  try { body = await req.json(); } catch { return json({ erro: "Pedido inválido." }, 400); }
  const url = Deno.env.get("SUPABASE_URL")!;
  const sb = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const novoAnon = () => createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false } });

  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: quem } = token ? await sb.auth.getUser(token) : { data: null };
  const uid = quem?.user?.id;
  if (!uid) return json({ erro: "Sua sessão terminou. Entre de novo." }, 401);
  const { data: eu } = await sb.from("perfis").select("cnpj,papel,socio,ativo,senha_prov_em").eq("user_id", uid).maybeSingle();
  if (!eu || !eu.cnpj || eu.ativo === false) return json({ erro: "Sem acesso." }, 403);

  const senha = String(body.senha || "");
  const entra = async (n: number, s: string) => {
    const a = novoAnon(), { data } = await a.auth.signInWithPassword({ email: emailDe(eu.cnpj, n), password: s });
    if (data?.session) { await a.auth.signOut({ scope: "local" }).catch(() => {}); return true; }
    return false;
  };
  // A equipe entra só com CNPJ e senha: duas pessoas não podem ter a mesma (vale também para quem está desligado).
  const repetida = async (n: number) => {
    const { data: outros } = await sb.from("perfis").select("socio").eq("cnpj", eu.cnpj).eq("papel", "gerente").neq("socio", n);
    for (const o of outros || []) if (await entra(Number(o.socio) || 1, senha)) return true;
    return false;
  };

  if (body.acao === "criar") {
    if (eu.papel !== "dono") return json({ erro: "Só o dono pode criar o login da equipe." }, 403);
    const n = Number(body.n), nome = String(body.nome || "").trim().slice(0, 80);
    if (!Number.isInteger(n) || n < 1 || n > 40) return json({ erro: "Limite de 40 pessoas com acesso." }, 400);
    if (!nome) return json({ erro: "Informe o nome da pessoa." }, 400);
    { const e = senhaErro(senha); if (e) return json({ erro: e }, 400); }
    if (await repetida(n)) return json({ erro: "Escolha outra senha provisória, por favor." }, 400);
    const agora = new Date().toISOString();
    const { data: p } = await sb.from("perfis").select("user_id").eq("cnpj", eu.cnpj).eq("papel", "gerente").eq("socio", n).maybeSingle();
    if (p) {
      // Marca como provisória antes de trocar a senha: nunca fica uma senha provisória com acesso aberto.
      const { error: e1 } = await sb.from("perfis").update({ senha_prov_em: agora }).eq("user_id", p.user_id);
      if (e1) return json({ erro: "Não foi possível criar o login. Tente de novo." }, 500);
      const { error } = await sb.auth.admin.updateUserById(p.user_id, { password: senha });
      if (error) return json({ erro: "Não foi possível trocar a senha. Tente de novo." }, 500);
      const { error: e2 } = await sb.from("perfis").update({ ativo: true, nome }).eq("user_id", p.user_id);
      if (e2) return json({ erro: "Não foi possível criar o login. Tente de novo." }, 500);
    } else {
      const { data: u, error } = await sb.auth.admin.createUser({ email: emailDe(eu.cnpj, n), password: senha, email_confirm: true });
      if (error || !u.user) return json({ erro: "Não foi possível criar o login. Tente de novo." }, 500);
      const { error: e2 } = await sb.from("perfis").insert({ user_id: u.user.id, cnpj: eu.cnpj, papel: "gerente", nome, socio: n, senha_prov_em: agora });
      if (e2) { await sb.auth.admin.deleteUser(u.user.id).catch(() => {}); return json({ erro: "Não foi possível criar o login. Tente de novo." }, 500); }
    }
    // O código G79 que estava esperando deixa de valer.
    await sb.from("convites").update({ usado_em: agora }).eq("cnpj", eu.cnpj).eq("papel", "gerente").eq("socio", n).is("usado_em", null);
    return json({ ok: true, n });
  }

  if (body.acao === "trocar") {
    const n = Number(eu.socio) || 1;
    if (eu.papel !== "gerente" || !eu.senha_prov_em) return json({ erro: "Este login já tem senha própria." }, 400);
    if (Date.now() - new Date(eu.senha_prov_em).getTime() > VALE) return json({ erro: "Esta senha provisória venceu. Peça uma nova ao dono do restaurante." }, 400);
    { const e = senhaErro(senha); if (e) return json({ erro: e }, 400); }
    if (senha === String(body.atual || "")) return json({ erro: "Crie uma senha diferente da provisória." }, 400);
    if (!(await entra(n, String(body.atual || "")))) return json({ erro: "Entre de novo com a senha provisória." }, 400);
    if (await repetida(n)) return json({ erro: "Escolha outra senha, por favor." }, 400);
    const { error } = await sb.auth.admin.updateUserById(uid, { password: senha });
    if (error) return json({ erro: "Não foi possível criar a sua senha. Tente de novo." }, 500);
    const { error: e2 } = await sb.from("perfis").update({ senha_prov_em: null }).eq("user_id", uid);
    if (e2) return json({ erro: "Não foi possível criar a sua senha. Tente de novo." }, 500);
    return json({ ok: true, email: emailDe(eu.cnpj, n) });
  }
  return json({ erro: "Pedido inválido." }, 400);
});
