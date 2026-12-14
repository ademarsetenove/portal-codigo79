-- Relatório pós-reunião (Meet -> diagnóstico com 5 passos em PDF + gravação). Quem grava é a função gagenda.
create table if not exists public.encontro_relatorios (
  id bigserial primary key,
  cnpj text not null,
  enc_d date not null,
  enc_h text not null default '',
  etapa int not null default 0,
  conf text,
  status text not null default 'aguardando', -- aguardando | pronto | sem_transcricao | erro
  msg text,
  transcricao text,
  relatorio jsonb,
  pdf_path text,
  video_url text,
  tentativas int not null default 0,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (cnpj, enc_d, enc_h)
);
alter table public.encontro_relatorios enable row level security;
revoke all on public.encontro_relatorios from anon;
revoke insert, update, delete on public.encontro_relatorios from authenticated;
grant select on public.encontro_relatorios to authenticated;
create policy encrel_cons on public.encontro_relatorios for select using (public.eh_consultor());

-- O cliente recebe o relatório e o vídeo junto com os materiais (mesmo formato dos materiais do consultor).
create or replace function public.materiais_cliente()
 returns jsonb
 language sql
 stable security definer
 set search_path to ''
as $function$
  select coalesce(jsonb_agg(m),'[]'::jsonb) from (
    select m from public.consultor_dados d, jsonb_array_elements(case when jsonb_typeof(d.dados)='array' then d.dados else '[]'::jsonb end) m
    where d.k='mats' and public.cnpj_dono() is not null and (m->>'cli' is null or m->>'cli'='' or m->>'cli'=public.cnpj_dono())
    union all
    select jsonb_build_object('t','Relatório do encontro de '||to_char(r.enc_d,'DD/MM'),'ty','PDF','e',r.etapa,'cli',r.cnpj,'f','mt:'||r.pdf_path,'fn','relatorio-'||r.enc_d||'.pdf','rel',true)
    from public.encontro_relatorios r where r.status='pronto' and r.pdf_path is not null and r.cnpj=public.cnpj_dono()
    union all
    select jsonb_build_object('t','Gravação do encontro de '||to_char(r.enc_d,'DD/MM'),'ty','VÍDEO','e',r.etapa,'cli',r.cnpj,'url',r.video_url,'rel',true)
    from public.encontro_relatorios r where r.video_url is not null and r.cnpj=public.cnpj_dono()
  ) x
$function$;

-- a cada 15 min procura reuniões que terminaram
select cron.schedule('meet-relatorios', '*/15 * * * *', $$select net.http_post(url:='https://rqvvfvkqmngamjzxkzhl.supabase.co/functions/v1/gagenda', headers:=jsonb_build_object('Content-Type','application/json','apikey','sb_publishable_xJyp4ipbyGy9U4hLH2eq1A_zzN6xHjm','x-c79-cron',(select v from privado.cfg where k='wa_cron')), body:='{"acao":"meet"}'::jsonb, timeout_milliseconds:=120000)$$);
