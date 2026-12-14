-- Link de recebimento: o colaborador abre o pedido sem senha e confirma o que chegou
create table if not exists public.rec_envios(
  id bigserial primary key,
  cnpj text not null,
  tok text not null,
  nome text,
  dados jsonb not null,
  at timestamptz not null default now(),
  aplicado_em timestamptz
);
create index if not exists rec_envios_cnpj on public.rec_envios(cnpj, aplicado_em);
alter table public.rec_envios enable row level security;
create policy rec_env_sel on public.rec_envios for select using (cnpj = public.cnpj_dono() or public.eh_consultor());
create policy rec_env_upd on public.rec_envios for update using (cnpj = public.cnpj_dono());
revoke all on public.rec_envios from anon;

create or replace function public.rec_link_ok(p_l text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v_cnpj text := split_part(coalesce(p_l,''),'-',1); v_tok text := split_part(coalesce(p_l,''),'-',2); d jsonb;
begin
  if length(v_tok) < 16 then return null; end if;
  select dados into d from estado where cnpj = v_cnpj;
  if d is null or d->'recL'->v_tok is null or coalesce(d->'recL'->v_tok->>'off','') = '1' then return null; end if;
  return jsonb_build_object('cnpj', v_cnpj, 'tok', v_tok, 'r', d->'recL'->v_tok);
end $$;
revoke execute on function public.rec_link_ok(text) from public, anon, authenticated;

create or replace function public.rec_link_info(p_l text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare k jsonb := public.rec_link_ok(p_l);
begin
  if k is null then return jsonb_build_object('r','no'); end if;
  return jsonb_build_object('r','ok',
    'nome', (select nome from clientes where cnpj = k->>'cnpj'),
    'ped', k->'r',
    'env', (select max(at) from rec_envios where cnpj = k->>'cnpj' and tok = k->>'tok'));
end $$;

create or replace function public.rec_link_enviar(p_l text, p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare k jsonb := public.rec_link_ok(p_l); v_nome text;
begin
  if k is null then return jsonb_build_object('r','no'); end if;
  if jsonb_typeof(p->'q') <> 'object' then return jsonb_build_object('r','inv'); end if;
  if pg_column_size(p) > 900000 then return jsonb_build_object('r','grande'); end if;
  if (select count(*) from rec_envios where cnpj = k->>'cnpj' and at > now() - interval '1 hour') >= 20 then return jsonb_build_object('r','bloq'); end if;
  v_nome := left(trim(coalesce(p->>'nome','')), 60);
  insert into rec_envios(cnpj, tok, nome, dados) values (k->>'cnpj', k->>'tok', nullif(v_nome,''), p);
  return jsonb_build_object('r','ok');
end $$;
revoke execute on function public.rec_link_info(text) from public;
revoke execute on function public.rec_link_enviar(text, jsonb) from public;
grant execute on function public.rec_link_info(text) to anon, authenticated;
grant execute on function public.rec_link_enviar(text, jsonb) to anon, authenticated;
