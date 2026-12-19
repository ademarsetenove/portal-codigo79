-- Pacotes de mensagens do WhatsApp (19/12, pedido do Ademar).
-- Um número da Código 79 manda para a equipe de todos os clientes e a Meta cobra tudo no cartão do Ademar.
-- O cliente compra pacotes antecipados pagando na conta separada; o consultor dá baixa à mão no Backstage.
-- Saldo = mensagens compradas - modelos enviados (wa_envios com status 'enviado'). As respostas do
-- lançamento de gastos (janela de 24 h) não entram: ficam na cota grátis da Meta.
-- Regras e valores em portal_cfg k='wa_pacotes' (editável pelo consultor):
--   {"pacotes":[{"m":100,"v":8},...],"folga":0,"aviso":50,"custo":0.035,"pix":"setenovecodigo@gmail.com","wcons":"5583987757979","isentos":["59139633000128"]}
--   aviso: a cada 50 mensagens usadas o dono vê um aviso com o saldo (pedido do Ademar, 19/12).
create table if not exists public.wa_creditos(
  id uuid primary key default gen_random_uuid(),
  cnpj text not null,
  mensagens int not null check (mensagens <> 0),
  valor numeric not null default 0,
  pago_em date not null default (now() at time zone 'America/Fortaleza')::date,
  obs text,
  criado_em timestamptz not null default now(),
  desfeito_em timestamptz
);
create index if not exists wa_creditos_cnpj on public.wa_creditos(cnpj);
create index if not exists wa_envios_cnpj_st on public.wa_envios(cnpj, status, criado_em);
alter table public.wa_creditos enable row level security;
drop policy if exists wa_creditos_sel on public.wa_creditos;
create policy wa_creditos_sel on public.wa_creditos for select using (cnpj = public.cnpj_dono() or public.eh_consultor());
drop policy if exists wa_creditos_ins on public.wa_creditos;
create policy wa_creditos_ins on public.wa_creditos for insert with check (public.eh_consultor());
drop policy if exists wa_creditos_upd on public.wa_creditos;
create policy wa_creditos_upd on public.wa_creditos for update using (public.eh_consultor()) with check (public.eh_consultor());
revoke all on public.wa_creditos from anon;
grant select, insert, update on public.wa_creditos to authenticated;

insert into public.portal_cfg(k, dados) values ('wa_pacotes',
  '{"pacotes":[{"m":100,"v":8},{"m":500,"v":40},{"m":1000,"v":80}],"folga":0,"aviso":50,"custo":0.035,"pix":"setenovecodigo@gmail.com","wcons":"5583987757979","isentos":["59139633000128"]}'::jsonb)
on conflict (k) do nothing;

-- Saldo de um CNPJ. A interna não confere quem pede (só as funções usam); a pública confere.
create or replace function public.wa_saldo_calc(p_cnpj text) returns jsonb
language sql stable security definer set search_path to '' as $$
  with c as (select coalesce(sum(mensagens), 0)::int n from public.wa_creditos where cnpj = p_cnpj and desfeito_em is null),
       u as (select count(*)::int n, (count(*) filter (where criado_em > now() - interval '28 days'))::numeric / 4 s
             from public.wa_envios where cnpj = p_cnpj and status = 'enviado')
  select jsonb_build_object('compradas', c.n, 'usadas', u.n, 'saldo', c.n - u.n, 'semana', round(u.s, 1),
    'isento', coalesce((select dados->'isentos' ? p_cnpj from public.portal_cfg where k = 'wa_pacotes'), false))
  from c, u
$$;
revoke execute on function public.wa_saldo_calc(text) from public, anon, authenticated;

create or replace function public.wa_saldo(p_cnpj text) returns jsonb
language plpgsql stable security definer set search_path to '' as $$
begin
  if not (p_cnpj = public.cnpj_dono() or public.eh_consultor()) then raise exception 'sem acesso'; end if;
  return public.wa_saldo_calc(p_cnpj);
end $$;
revoke execute on function public.wa_saldo(text) from public, anon;
grant execute on function public.wa_saldo(text) to authenticated;

-- Pode mandar mais n mensagens? Saldo + folga precisa cobrir. Isentos sempre podem.
create or replace function public.wa_pode(p_cnpj text, p_n int default 1) returns boolean
language plpgsql stable security definer set search_path to '' as $$
declare c jsonb; s jsonb;
begin
  select dados into c from public.portal_cfg where k = 'wa_pacotes';
  if c is null or coalesce(c->'isentos', '[]'::jsonb) ? p_cnpj then return true; end if;
  s := public.wa_saldo_calc(p_cnpj);
  return (s->>'saldo')::int + coalesce((c->>'folga')::int, 0) >= greatest(p_n, 1);
end $$;
revoke execute on function public.wa_pode(text, int) from public, anon, authenticated;
grant execute on function public.wa_pode(text, int) to service_role;

-- Resumo para o Backstage: por semana (segunda a domingo, Fortaleza) e por cliente.
create or replace function public.wa_resumo_cons(p_semanas int default 8) returns jsonb
language plpgsql stable security definer set search_path to '' as $$
declare r jsonb;
begin
  if not public.eh_consultor() then raise exception 'sem acesso'; end if;
  select jsonb_build_object(
    'semanas', coalesce((select jsonb_agg(x order by x.ini) from (
        select date_trunc('week', criado_em at time zone 'America/Fortaleza')::date ini, cnpj, count(*) n
        from public.wa_envios where status = 'enviado'
          and criado_em >= (date_trunc('week', now() at time zone 'America/Fortaleza') - make_interval(weeks => greatest(p_semanas, 1) - 1)) at time zone 'America/Fortaleza'
        group by 1, 2) x), '[]'::jsonb),
    'clientes', coalesce((select jsonb_agg(jsonb_build_object('cnpj', k.cnpj) || public.wa_saldo_calc(k.cnpj)) from (
        select cnpj from public.wa_creditos union select cnpj from public.wa_envios union select cnpj from public.wa_contatos) k), '[]'::jsonb),
    'creditos', coalesce((select jsonb_agg(to_jsonb(c) order by c.criado_em desc) from (
        select * from public.wa_creditos order by criado_em desc limit 200) c), '[]'::jsonb))
  into r;
  return r;
end $$;
revoke execute on function public.wa_resumo_cons(int) from public, anon;
grant execute on function public.wa_resumo_cons(int) to authenticated;
