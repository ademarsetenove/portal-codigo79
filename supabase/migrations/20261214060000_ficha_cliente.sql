-- Ficha do cliente da consultoria: o consultor manda um link e o cliente preenche os próprios dados
create table if not exists public.fichas_link(
  tok text primary key check (length(tok) >= 16),
  dados jsonb not null default '{}'::jsonb,
  resp jsonb,
  resp_em timestamptz,
  aplicado_em timestamptz,
  criado_em timestamptz not null default now()
);
alter table public.fichas_link enable row level security;
create policy fichas_link_cons on public.fichas_link for all using (public.eh_consultor()) with check (public.eh_consultor());
revoke all on public.fichas_link from anon;

create or replace function public.ficha_link_info(p_tok text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare r record;
begin
  select dados, resp, resp_em into r from fichas_link where tok = p_tok;
  if not found then return jsonb_build_object('r','no'); end if;
  return jsonb_build_object('r','ok', 'd', coalesce(r.resp, r.dados), 'env', r.resp_em);
end $$;

create or replace function public.ficha_link_enviar(p_tok text, p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v timestamptz;
begin
  select resp_em into v from fichas_link where tok = p_tok;
  if not found then return jsonb_build_object('r','no'); end if;
  if jsonb_typeof(p) <> 'object' then return jsonb_build_object('r','inv'); end if;
  if pg_column_size(p) > 200000 then return jsonb_build_object('r','grande'); end if;
  if v is not null and v > now() - interval '20 seconds' then return jsonb_build_object('r','bloq'); end if;
  update fichas_link set resp = p, resp_em = now(), aplicado_em = null where tok = p_tok;
  return jsonb_build_object('r','ok');
end $$;
revoke execute on function public.ficha_link_info(text) from public;
revoke execute on function public.ficha_link_enviar(text, jsonb) from public;
grant execute on function public.ficha_link_info(text) to anon, authenticated;
grant execute on function public.ficha_link_enviar(text, jsonb) to anon, authenticated;
