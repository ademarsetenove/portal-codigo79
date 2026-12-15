-- Diagnóstico por concorrente (pedido do Ademar em 14/12/2026): a IA compara o perfil dele com cada concorrente.
create table if not exists public.conc_diag(
  perfil text primary key,
  dados jsonb not null,
  feito_em timestamptz not null default now()
);
alter table public.conc_diag enable row level security;
create policy conc_diag_consultor on public.conc_diag for select using ((select public.eh_consultor()));
revoke all on public.conc_diag from anon;
