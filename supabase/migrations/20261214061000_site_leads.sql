-- Páginas externas (links da bio, venda da mentoria, evento, loja de materiais) ligadas ao Backstage.
-- Leads e cliques chegam pela Edge Function site-lead (service role).
-- Acesso por página: o consultor vê tudo; um sócio/comercial (ex.: Caly na mentoria) vê só as páginas em site_acessos.
create table if not exists public.site_acessos (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nome text,
  paginas text[] not null default '{}',
  criado_em timestamptz not null default now()
);
alter table public.site_acessos enable row level security;

create or replace function public.ve_pagina(p text) returns boolean
language sql stable security definer set search_path to '' as $$
  select public.eh_consultor() or exists (
    select 1 from public.site_acessos a where a.user_id = (select auth.uid()) and p = any(a.paginas))
$$;
revoke execute on function public.ve_pagina(text) from anon, public;
grant execute on function public.ve_pagina(text) to authenticated;

create policy site_acessos_ler on public.site_acessos for select to authenticated
  using (user_id = (select auth.uid()) or public.eh_consultor());
create policy site_acessos_cons on public.site_acessos for all to authenticated
  using (public.eh_consultor()) with check (public.eh_consultor());

create table if not exists public.site_leads (
  id uuid primary key default gen_random_uuid(),
  pagina text not null check (pagina in ('links','mentoria','evento','loja')),
  nome text, whats text, email text, cidade text, restaurante text,
  interesse text,            -- plano Silver/Black/Elite, evento na cidade X, material...
  msg text,
  origem text,               -- utm, "manual", "whatsapp"
  etapa text not null default 'novo' check (etapa in ('novo','conversa','proposta','fechou','perdido')),
  resp text,                 -- quem cuida: Ademar, Caly, um agente...
  prox text, prox_em date,   -- próximo passo e quando
  valor numeric,
  notas jsonb not null default '[]'::jsonb,
  ip_h text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists site_leads_pag on public.site_leads (pagina, criado_em desc);

create table if not exists public.site_eventos (
  id bigint generated always as identity primary key,
  pagina text not null check (pagina in ('links','mentoria','evento','loja')),
  tipo text not null check (tipo in ('visita','clique','whats','form')),
  alvo text, origem text, sessao text, ip_h text,
  criado_em timestamptz not null default now()
);
create index if not exists site_eventos_pag on public.site_eventos (pagina, criado_em desc);

-- Informações e materiais de cada página (endereço, WhatsApp, metas, materiais de venda, roteiro, notas).
create table if not exists public.site_paginas (
  pagina text primary key check (pagina in ('links','mentoria','evento','loja')),
  dados jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now()
);

alter table public.site_leads enable row level security;
alter table public.site_eventos enable row level security;
alter table public.site_paginas enable row level security;
create policy site_leads_ler on public.site_leads for select to authenticated using (public.ve_pagina(pagina));
create policy site_leads_novo on public.site_leads for insert to authenticated with check (public.ve_pagina(pagina));
create policy site_leads_mudar on public.site_leads for update to authenticated using (public.ve_pagina(pagina)) with check (public.ve_pagina(pagina));
create policy site_leads_tirar on public.site_leads for delete to authenticated using (public.ve_pagina(pagina));
create policy site_eventos_ler on public.site_eventos for select to authenticated using (public.ve_pagina(pagina));
create policy site_paginas_ler on public.site_paginas for select to authenticated using (public.ve_pagina(pagina));
create policy site_paginas_novo on public.site_paginas for insert to authenticated with check (public.ve_pagina(pagina));
create policy site_paginas_mudar on public.site_paginas for update to authenticated using (public.ve_pagina(pagina)) with check (public.ve_pagina(pagina));

-- Números por página para o Backstage, sem baixar todos os eventos.
create or replace function public.site_resumo(dias int default 30)
returns table (pagina text, tipo text, alvo text, n bigint)
language sql stable security definer set search_path to '' as $$
  select e.pagina, e.tipo, coalesce(e.alvo,''), count(*)
  from public.site_eventos e
  where public.ve_pagina(e.pagina) and e.criado_em >= now() - make_interval(days => greatest(1, least(dias, 366)))
  group by 1,2,3
$$;
revoke execute on function public.site_resumo(int) from anon, public;
grant execute on function public.site_resumo(int) to authenticated;

-- Por dia, para o gráfico.
create or replace function public.site_dias(p text, dias int default 30)
returns table (dia date, tipo text, n bigint)
language sql stable security definer set search_path to '' as $$
  select (e.criado_em at time zone 'America/Fortaleza')::date, e.tipo, count(*)
  from public.site_eventos e
  where e.pagina = p and public.ve_pagina(p) and e.criado_em >= now() - make_interval(days => greatest(1, least(dias, 366)))
  group by 1,2
$$;
revoke execute on function public.site_dias(text,int) from anon, public;
grant execute on function public.site_dias(text,int) to authenticated;

-- Equipe do Backstage (14/12): a Caly entra com login próprio e o Backstage todo.
-- perfis.login: null = consultor principal (consultor@clientes.codigo79.app); 'caly' = caly@equipe.codigo79.app.
alter table public.perfis add column if not exists login text;
create unique index if not exists perfis_login_u on public.perfis (login) where login is not null;
alter table public.convites_consultor add column if not exists login text;
alter table public.convites_consultor add column if not exists nome text;

create or replace function public.eh_consultor() returns boolean
language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.perfis where user_id = (select auth.uid()) and papel = 'consultor' and coalesce(ativo, true))
$$;

-- O código do consultor principal não anula mais os convites da equipe.
create or replace function public.consultor_novo_codigo() returns text
language plpgsql security definer set search_path to '' as $function$
declare a text:='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; c text:='C79-'; b bytea; i int;
begin
  if not exists(select 1 from public.perfis where user_id=(select auth.uid()) and papel='dono' and ativo and cnpj='59139633000128' and coalesce(socio,1)=1) then
    raise exception 'sem permissao';
  end if;
  if (select count(*) from public.convites_consultor where criado_em>now()-interval '1 hour')>=5 then raise exception 'limite'; end if;
  b:=extensions.gen_random_bytes(8);
  for i in 0..7 loop c:=c||substr(a,(get_byte(b,i)%32)+1,1); end loop;
  update public.convites_consultor set usado_em=now() where usado_em is null and login is null;
  insert into public.convites_consultor(codigo_hash) values (encode(extensions.digest('consultor:'||c,'sha256'),'hex'));
  return c;
end $function$;

-- Só o consultor principal (ou o dono da conta principal) convida alguém para a equipe.
create or replace function public.eh_cons_principal() returns boolean
language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.perfis where user_id=(select auth.uid()) and coalesce(ativo,true) and (
    (papel='consultor' and login is null) or (papel='dono' and cnpj='59139633000128' and coalesce(socio,1)=1)))
$$;
revoke execute on function public.eh_cons_principal() from anon, public;
grant execute on function public.eh_cons_principal() to authenticated;

create or replace function public.equipe_convite(p_login text, p_nome text) returns text
language plpgsql security definer set search_path to '' as $function$
declare a text:='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; c text:='C79-'; b bytea; i int; l text:=lower(trim(p_login));
begin
  if not public.eh_cons_principal() then raise exception 'sem permissao'; end if;
  if l !~ '^[a-z][a-z0-9.]{1,23}$' or l in ('consultor','admin','ademar') then raise exception 'login invalido'; end if;
  if (select count(*) from public.convites_consultor where criado_em>now()-interval '1 hour')>=8 then raise exception 'limite'; end if;
  b:=extensions.gen_random_bytes(8);
  for i in 0..7 loop c:=c||substr(a,(get_byte(b,i)%32)+1,1); end loop;
  update public.convites_consultor set usado_em=now() where usado_em is null and login=l;
  insert into public.convites_consultor(codigo_hash,login,nome) values (encode(extensions.digest('consultor:'||c,'sha256'),'hex'), l, nullif(trim(p_nome),''));
  update public.perfis set ativo=true where papel='consultor' and login=l;
  return c;
end $function$;
revoke execute on function public.equipe_convite(text,text) from anon, public;
grant execute on function public.equipe_convite(text,text) to authenticated;

create or replace function public.equipe_lista() returns table (login text, nome text, ativo boolean, tem_conta boolean, convite_aberto boolean)
language sql stable security definer set search_path to '' as $$
  with L as (
    select login, max(nome) nome from public.convites_consultor where login is not null group by login
    union select login, nome from public.perfis where papel='consultor' and login is not null)
  select l.login, coalesce(max(p.nome), max(l.nome)), coalesce(bool_or(p.ativo), true), coalesce(bool_or(p.user_id is not null), false),
    exists (select 1 from public.convites_consultor c where c.login=l.login and c.usado_em is null and c.criado_em>now()-interval '7 days')
  from L l left join public.perfis p on p.login=l.login and p.papel='consultor'
  where public.eh_cons_principal() group by l.login order by 1
$$;
revoke execute on function public.equipe_lista() from anon, public;
grant execute on function public.equipe_lista() to authenticated;

create or replace function public.equipe_ativo(p_login text, p_ativo boolean) returns void
language plpgsql security definer set search_path to '' as $function$
begin
  if not public.eh_cons_principal() then raise exception 'sem permissao'; end if;
  update public.perfis set ativo=p_ativo where papel='consultor' and login=lower(trim(p_login));
  if not p_ativo then update public.convites_consultor set usado_em=now() where usado_em is null and login=lower(trim(p_login)); end if;
end $function$;
revoke execute on function public.equipe_ativo(text,boolean) from anon, public;
grant execute on function public.equipe_ativo(text,boolean) to authenticated;
