-- Palestras: pedidos de contratantes pelo link público #palestra/<tk> (Edge Function palestra, service role).
-- O kit (fotos, release, temas, ficha técnica) fica em consultor_dados (k='cons') -> pal; arquivos em materiais/palestras (privado).
create table if not exists public.palestra_pedidos(
  id uuid primary key default gen_random_uuid(), tk text not null,
  evento text not null, data date, cidade text not null default '', publico text not null default '', formato text not null default '',
  nome text not null, empresa text not null default '', whats text not null default '', email text not null default '', msg text not null default '',
  st text not null default 'novo' check (st in ('novo','conversa','fechado','nao')),
  criado_em timestamptz not null default now());
alter table public.palestra_pedidos enable row level security;
create policy palestra_pedidos_consultor on public.palestra_pedidos for all to authenticated using (public.eh_consultor()) with check (public.eh_consultor());
create index if not exists palestra_pedidos_criado on public.palestra_pedidos(criado_em desc);
