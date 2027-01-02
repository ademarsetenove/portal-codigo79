-- Agenda do dia no WhatsApp do consultor (02/01/2027): registro do que já foi mandado (a chave evita mandar duas vezes). O texto da agenda não fica guardado.
create table if not exists public.cal_avisos (
  dono uuid not null references auth.users(id) on delete cascade,
  chave text not null,
  quem text not null,
  status text not null,
  erro text,
  criado_em timestamptz not null default now(),
  primary key (dono, chave)
);
alter table public.cal_avisos enable row level security;
revoke all on public.cal_avisos from anon, authenticated;
-- Sem política: só a função agenda-whats (service role) lê e grava.
select cron.schedule('agenda-whats', '2 * * * *', $c$select net.http_post(url:='https://rqvvfvkqmngamjzxkzhl.supabase.co/functions/v1/agenda-whats', headers:=jsonb_build_object('Content-Type','application/json','x-c79-cron',(select v from privado.cfg where k='wa_cron')), body:='{"acao":"rodar"}'::jsonb, timeout_milliseconds:=120000)$c$);
