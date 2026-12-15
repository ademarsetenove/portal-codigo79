-- O que os clientes veem (15/12, pedido do Ademar): o consultor liga e desliga, no Backstage,
-- partes do portal para TODOS os clientes (menus "Em breve" e o portal da equipe).
-- A Sete Nove (CNPJ master) e o consultor sempre veem tudo; isso é decidido no portal.
-- dados = {"abertos": ["dia","pessoas",...]}; o que não está na lista fica "Em breve" para os clientes.
create table if not exists public.portal_cfg(
  k text primary key,
  dados jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now()
);
alter table public.portal_cfg enable row level security;
-- leitura para todos (o login do colaborador consulta antes de entrar); não tem nada sigiloso aqui
drop policy if exists portal_cfg_sel on public.portal_cfg;
create policy portal_cfg_sel on public.portal_cfg for select using (true);
grant select on public.portal_cfg to anon, authenticated;
revoke insert, update, delete on public.portal_cfg from anon, authenticated;

create or replace function public.portal_cfg_set(p_k text, p_dados jsonb) returns void
language plpgsql security definer set search_path to '' as $$
begin
  if not public.eh_consultor() then raise exception 'sem acesso'; end if;
  insert into public.portal_cfg(k, dados, atualizado_em) values (p_k, coalesce(p_dados,'{}'::jsonb), now())
  on conflict (k) do update set dados = excluded.dados, atualizado_em = now();
end $$;
revoke execute on function public.portal_cfg_set(text, jsonb) from public, anon;
grant execute on function public.portal_cfg_set(text, jsonb) to authenticated;
