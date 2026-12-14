-- Aba Concorrentes do Backstage (pedido do Ademar em 14/12/2026):
-- perfis do Instagram cadastrados pelo consultor, posts coletados pela Apify e resumos/pautas feitos pela IA.
-- Só a edge function "concorrentes" (service role) grava. O consultor só lê.
create table if not exists public.conc_posts(
  id text primary key,              -- shortCode do post
  perfil text not null,             -- @ sem a arroba, minúsculo
  tipo text,                        -- foto, carrossel, reels, video
  legenda text,
  url text,
  curtidas int,
  comentarios int,
  views int,
  postado_em timestamptz,
  resumo text,                      -- uma frase da IA
  tema text,                        -- categoria curta da IA
  gancho text,                      -- o que prende a atenção, pela IA
  coletado_em timestamptz not null default now()
);
create index if not exists conc_posts_perfil_idx on public.conc_posts(perfil, postado_em desc);

create table if not exists public.conc_perfil_st(
  perfil text primary key,
  nome text,
  ultimo_post timestamptz,
  erro text,
  atualizado_em timestamptz not null default now()
);

create table if not exists public.conc_runs(
  run_id text primary key,
  perfis text[] not null,
  status text not null default 'rodando',
  msg text,
  iniciado_em timestamptz not null default now()
);

create table if not exists public.conc_sync(
  k text primary key,
  msg text,
  ultima_em timestamptz,
  mes text,
  posts_mes int not null default 0,
  pautas jsonb,
  pautas_em timestamptz,
  ia_erro text,
  ia_erro_em timestamptz
);

alter table public.conc_posts enable row level security;
alter table public.conc_perfil_st enable row level security;
alter table public.conc_runs enable row level security;
alter table public.conc_sync enable row level security;
create policy conc_posts_consultor on public.conc_posts for select using ((select public.eh_consultor()));
create policy conc_perfil_st_consultor on public.conc_perfil_st for select using ((select public.eh_consultor()));
create policy conc_runs_consultor on public.conc_runs for select using ((select public.eh_consultor()));
create policy conc_sync_consultor on public.conc_sync for select using ((select public.eh_consultor()));
revoke all on public.conc_posts, public.conc_perfil_st, public.conc_runs, public.conc_sync from anon;

-- Agendador: coleta uma vez por dia (6h em Fortaleza) e junta os resultados a cada 15 minutos.
select cron.schedule('concorrentes-ciclo', '0 9 * * *', $$select net.http_post(url:='https://rqvvfvkqmngamjzxkzhl.supabase.co/functions/v1/concorrentes', headers:=jsonb_build_object('Content-Type','application/json','apikey','sb_publishable_xJyp4ipbyGy9U4hLH2eq1A_zzN6xHjm','x-c79-cron',(select v from privado.cfg where k='wa_cron')), body:='{"acao":"ciclo"}'::jsonb, timeout_milliseconds:=120000)$$);
select cron.schedule('concorrentes-coletar', '*/15 * * * *', $$select net.http_post(url:='https://rqvvfvkqmngamjzxkzhl.supabase.co/functions/v1/concorrentes', headers:=jsonb_build_object('Content-Type','application/json','apikey','sb_publishable_xJyp4ipbyGy9U4hLH2eq1A_zzN6xHjm','x-c79-cron',(select v from privado.cfg where k='wa_cron')), body:='{"acao":"coletar"}'::jsonb, timeout_milliseconds:=150000)$$);
