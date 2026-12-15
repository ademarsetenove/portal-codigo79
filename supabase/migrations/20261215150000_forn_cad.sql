-- Link para o fornecedor se cadastrar sozinho (15/12, pedido do Ademar).
-- O dono manda o link #cadforn/<cnpj>-<tok>; o fornecedor preenche nome, vendedor, WhatsApp, CNPJ ou CPF e o que vende.
-- O token fica em estado.dados->'fornLk'. O portal do dono lê as linhas sem aplicado_em e junta na lista de fornecedores.
create table if not exists public.forn_cad(
  id bigserial primary key,
  cnpj text not null,
  tok text not null,
  dados jsonb not null,
  at timestamptz not null default now(),
  aplicado_em timestamptz
);
create index if not exists forn_cad_cnpj on public.forn_cad(cnpj, aplicado_em);
alter table public.forn_cad enable row level security;
create policy forn_cad_sel on public.forn_cad for select using (cnpj = public.cnpj_dono() or public.eh_consultor());
create policy forn_cad_upd on public.forn_cad for update using (cnpj = public.cnpj_dono());
revoke all on public.forn_cad from anon;

create or replace function public.forn_link_ok(p_l text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v_cnpj text := split_part(coalesce(p_l,''),'-',1); v_tok text := split_part(coalesce(p_l,''),'-',2); d jsonb;
begin
  if length(v_tok) < 16 then return null; end if;
  select dados into d from estado where cnpj = v_cnpj;
  if d is null or coalesce(d->>'fornLk','') <> v_tok then return null; end if;
  return jsonb_build_object('cnpj', v_cnpj, 'tok', v_tok);
end $$;
revoke execute on function public.forn_link_ok(text) from public, anon, authenticated;

create or replace function public.forn_link_info(p_l text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare k jsonb := public.forn_link_ok(p_l);
begin
  if k is null then return jsonb_build_object('r','no'); end if;
  return jsonb_build_object('r','ok', 'nome', (select nome from clientes where cnpj = k->>'cnpj'));
end $$;

create or replace function public.forn_link_enviar(p_l text, p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare k jsonb := public.forn_link_ok(p_l);
begin
  if k is null then return jsonb_build_object('r','no'); end if;
  if jsonb_typeof(p) <> 'object' or coalesce(trim(p->>'n'),'') = '' then return jsonb_build_object('r','inv'); end if;
  if pg_column_size(p) > 20000 then return jsonb_build_object('r','grande'); end if;
  if (select count(*) from forn_cad where cnpj = k->>'cnpj' and at > now() - interval '1 hour') >= 30 then return jsonb_build_object('r','bloq'); end if;
  insert into forn_cad(cnpj, tok, dados) values (k->>'cnpj', k->>'tok', p);
  return jsonb_build_object('r','ok');
end $$;
revoke execute on function public.forn_link_info(text) from public;
revoke execute on function public.forn_link_enviar(text, jsonb) from public;
grant execute on function public.forn_link_info(text) to anon, authenticated;
grant execute on function public.forn_link_enviar(text, jsonb) to anon, authenticated;
