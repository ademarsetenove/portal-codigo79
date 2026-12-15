-- Conta do Google do consultor (Agenda + Meet). Só a função gagenda lê e grava (service role).
create table if not exists public.google_agenda (
  k text primary key,
  email text,
  refresh_token text not null,
  calendar_id text not null default 'primary',
  ligado_em timestamptz not null default now()
);
alter table public.google_agenda enable row level security;
revoke all on public.google_agenda from anon, authenticated;
