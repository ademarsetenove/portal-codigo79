-- Pagamentos do Asaas ligados às parcelas do Financeiro do consultor (externalReference c79:<cliente>:<data>)
create table if not exists public.asaas_pag(
  ref text primary key,
  pid text,
  status text,
  valor numeric,
  pago_em date,
  venc date,
  url text,
  at timestamptz not null default now()
);
alter table public.asaas_pag enable row level security;
create policy asaas_pag_cons on public.asaas_pag for select using (public.eh_consultor());
revoke all on public.asaas_pag from anon;
