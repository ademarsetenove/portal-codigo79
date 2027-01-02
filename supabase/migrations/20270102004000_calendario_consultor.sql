-- Calendário do consultor: uma linha por compromisso (ev), tarefa (tf) ou ajuste (cfg). Cada pessoa só vê o que é dela.
create table if not exists public.cal_itens (
  dono uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null,
  tipo text not null check (tipo in ('ev','tf','cfg')),
  dados jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now(),
  apagado_em timestamptz,
  primary key (dono, id)
);
alter table public.cal_itens enable row level security;
revoke all on public.cal_itens from anon, authenticated;
grant select, insert, update on public.cal_itens to authenticated;
create policy "calendario le o proprio" on public.cal_itens for select to authenticated
  using (dono = (select auth.uid()) and (select public.eh_consultor()));
create policy "calendario cria o proprio" on public.cal_itens for insert to authenticated
  with check (dono = (select auth.uid()) and (select public.eh_consultor()));
create policy "calendario muda o proprio" on public.cal_itens for update to authenticated
  using (dono = (select auth.uid()) and (select public.eh_consultor()))
  with check (dono = (select auth.uid()) and (select public.eh_consultor()));
