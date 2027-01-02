-- Painel de Direção (02/01/2027, pedido do Ademar): metas, números e anotações de cada frente.
-- Só o login principal de consultor lê e grava tudo. Login da equipe do consultor (perfis.login preenchido), cliente, equipe de cliente e contador não recebem nada.
-- Sócio: conta à parte, fora de perfis, listada em painel_socios; só enxerga o tema dele (Conteúdos Digitais).
-- Vida Pessoal: além de ser o titular, a senha precisa ter sido digitada há menos de 1 hora nesta sessão.
create or replace function public.eh_titular() returns boolean
language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.perfis where user_id = (select auth.uid()) and papel = 'consultor' and login is null and coalesce(ativo, true))
$$;
create or replace function public.senha_recente() returns boolean
language sql stable set search_path to '' as $$
  select exists (select 1 from jsonb_array_elements(case when jsonb_typeof((select auth.jwt()) -> 'amr') = 'array' then (select auth.jwt()) -> 'amr' else '[]'::jsonb end) a
    where a ->> 'method' = 'password' and (a ->> 'timestamp')::numeric > extract(epoch from now()) - 3600)
$$;

create table public.painel_socios (
  user_id uuid primary key references auth.users(id) on delete cascade,
  login text not null unique,
  nome text not null,
  tema text not null default 'conteudos' check (tema = 'conteudos'),
  pode_editar boolean not null default false,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);
create or replace function public.painel_socio_de(p_tema text, p_editar boolean default false) returns boolean
language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.painel_socios where user_id = (select auth.uid()) and ativo and tema = p_tema and (pode_editar or not p_editar))
$$;
create or replace function public.painel_dono(p_tema text) returns boolean
language sql stable set search_path to '' as $$
  select public.eh_titular() and (p_tema <> 'pessoal' or public.senha_recente())
$$;
revoke all on function public.eh_titular(), public.senha_recente(), public.painel_socio_de(text, boolean), public.painel_dono(text) from public, anon;
grant execute on function public.eh_titular(), public.senha_recente(), public.painel_socio_de(text, boolean), public.painel_dono(text) to authenticated;

create table public.painel_frentes (
  tema text not null check (tema in ('c79','conteudos','sete9','pbn','news','pessoal')),
  frente text not null check (length(frente) <= 30),
  nome_numero text check (length(nome_numero) <= 60),
  unidade text not null default 'n' check (unidade in ('n','r','p')),
  numero numeric,
  meta_2027 numeric,
  status text check (status in ('ok','atencao','atrasado')),
  anotacoes text check (length(anotacoes) <= 20000),
  links jsonb check (links is null or jsonb_typeof(links) = 'array'),
  atualizado_em timestamptz not null default now(),
  primary key (tema, frente)
);
create table public.painel_itens (
  id text primary key,
  tema text not null check (tema in ('conteudos','pessoal')),
  nome text not null check (length(nome) <= 200),
  tipo text check (length(tipo) <= 30),
  numero numeric,
  meta numeric,
  status text check (status in ('ok','atencao','atrasado')),
  anotacoes text check (length(anotacoes) <= 20000),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  apagado_em timestamptz
);
create table public.painel_foco (
  semana date primary key check (extract(isodow from semana) = 1),
  texto text not null default '' check (length(texto) <= 1000),
  atualizado_em timestamptz not null default now()
);

alter table public.painel_socios enable row level security;
alter table public.painel_frentes enable row level security;
alter table public.painel_itens enable row level security;
alter table public.painel_foco enable row level security;
revoke all on public.painel_socios, public.painel_frentes, public.painel_itens, public.painel_foco from public, anon, authenticated;
grant select, insert, update on public.painel_frentes, public.painel_itens, public.painel_foco to authenticated;
grant select on public.painel_socios to authenticated;

create policy painel_socios_sel on public.painel_socios for select to authenticated using ((select public.eh_titular()));
create policy painel_foco_sel on public.painel_foco for select to authenticated using ((select public.eh_titular()));
create policy painel_foco_ins on public.painel_foco for insert to authenticated with check ((select public.eh_titular()));
create policy painel_foco_upd on public.painel_foco for update to authenticated using ((select public.eh_titular())) with check ((select public.eh_titular()));
create policy painel_frentes_sel on public.painel_frentes for select to authenticated using (public.painel_dono(tema) or public.painel_socio_de(tema));
create policy painel_frentes_ins on public.painel_frentes for insert to authenticated with check (public.painel_dono(tema) or public.painel_socio_de(tema, true));
create policy painel_frentes_upd on public.painel_frentes for update to authenticated using (public.painel_dono(tema) or public.painel_socio_de(tema, true)) with check (public.painel_dono(tema) or public.painel_socio_de(tema, true));
create policy painel_itens_sel on public.painel_itens for select to authenticated using (public.painel_dono(tema) or public.painel_socio_de(tema));
create policy painel_itens_ins on public.painel_itens for insert to authenticated with check (public.painel_dono(tema) or public.painel_socio_de(tema, true));
create policy painel_itens_upd on public.painel_itens for update to authenticated using (public.painel_dono(tema) or public.painel_socio_de(tema, true)) with check (public.painel_dono(tema) or public.painel_socio_de(tema, true));
