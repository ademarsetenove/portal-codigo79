-- 18/12: Entregas pela Agilizone (API de Consumo de Pedidos v3, docs.agilizone.com/consumo).
-- Cada loja conecta a PRÓPRIA credencial (Client ID + Client Secret que a Agilizone entrega).
-- O segredo vai para o Vault; o portal só vê os 4 últimos caracteres. Quem lê a Agilizone é a Edge Function "agilizone".

create table if not exists public.agz_conta (
  cnpj text primary key,
  client_id text not null,
  secret_id uuid,
  last4 text,
  amb text not null default 'prod' check (amb in ('prod','teste')),
  ativo boolean not null default true,
  ok boolean,
  msg text,
  sync_em timestamptz,
  lojas jsonb,
  pagina int not null default 1,
  carga_ok boolean not null default false,
  criado_em timestamptz not null default now()
);
alter table public.agz_conta enable row level security;
revoke all on public.agz_conta from anon, authenticated;
grant select (cnpj, client_id, last4, amb, ativo, ok, msg, sync_em, lojas, carga_ok, criado_em) on public.agz_conta to authenticated;
drop policy if exists agz_conta_sel on public.agz_conta;
create policy agz_conta_sel on public.agz_conta for select to authenticated
  using (cnpj = public.cnpj_dono() or public.eh_consultor());

-- token de 24 h da Agilizone: só o servidor
create table if not exists public.agz_tok (cnpj text primary key, tok text not null, exp timestamptz not null);
alter table public.agz_tok enable row level security;
revoke all on public.agz_tok from anon, authenticated;

create table if not exists public.agz_pedidos (
  cnpj text not null,
  id text not null,
  loja_id text,
  loja_nome text,
  numero text,
  status text,
  tipo text,
  origem text,
  criado_em timestamptz,
  atribuido_em timestamptz,
  coletado_em timestamptz,
  entregue_em timestamptz,
  cancelado_em timestamptz,
  motoboy_id bigint,
  motoboy_nome text,
  empresa text,
  bairro text,
  lat double precision,
  lng double precision,
  dist_m numeric,
  taxa_cliente numeric,
  custo_motoboy numeric,
  total numeric,
  hist boolean not null default false,
  aprox boolean not null default false,
  atualizado_em timestamptz not null default now(),
  primary key (cnpj, id)
);
create index if not exists agz_pedidos_cnpj_criado on public.agz_pedidos (cnpj, criado_em desc);
alter table public.agz_pedidos enable row level security;
revoke all on public.agz_pedidos from anon, authenticated;
grant select on public.agz_pedidos to authenticated;
drop policy if exists agz_pedidos_sel on public.agz_pedidos;
create policy agz_pedidos_sel on public.agz_pedidos for select to authenticated
  using (cnpj = public.cnpj_dono() or public.eh_consultor());

-- conectar: só o dono, a credencial vai para o Vault
create or replace function public.agz_conectar(p_client_id text, p_secret text, p_amb text default 'prod')
returns jsonb language plpgsql security definer set search_path = public, vault as $$
declare v_cnpj text := public.cnpj_dono(); v_sid uuid; v_old uuid; v_id text := trim(coalesce(p_client_id,'')); v_sec text := trim(coalesce(p_secret,''));
begin
  if v_cnpj is null then return jsonb_build_object('r','auth'); end if;
  if length(v_id) < 4 or length(v_id) > 200 or v_id ~ '\s' then return jsonb_build_object('r','id'); end if;
  if length(v_sec) < 8 or length(v_sec) > 500 or v_sec ~ '\s' then return jsonb_build_object('r','secret'); end if;
  select secret_id into v_old from agz_conta where cnpj = v_cnpj;
  v_sid := vault.create_secret(v_sec, 'agz_' || v_cnpj || '_' || replace(gen_random_uuid()::text,'-',''), 'Client Secret da Agilizone');
  insert into agz_conta(cnpj, client_id, secret_id, last4, amb, ativo, ok, msg, sync_em, lojas, pagina, carga_ok)
    values (v_cnpj, v_id, v_sid, right(v_sec, 4), case when p_amb = 'teste' then 'teste' else 'prod' end, true, null, 'Conectando...', null, null, 1, false)
  on conflict (cnpj) do update set client_id = excluded.client_id, secret_id = excluded.secret_id, last4 = excluded.last4, amb = excluded.amb,
    ativo = true, ok = null, msg = 'Conectando...', sync_em = null, lojas = null, pagina = 1, carga_ok = false;
  delete from agz_tok where cnpj = v_cnpj;
  if v_old is not null then delete from vault.secrets where id = v_old; end if;
  return jsonb_build_object('r','ok');
end $$;

-- desconectar: apaga a credencial do Vault; as entregas já lidas continuam guardadas
create or replace function public.agz_desconectar()
returns jsonb language plpgsql security definer set search_path = public, vault as $$
declare v_cnpj text := public.cnpj_dono(); v_sid uuid;
begin
  if v_cnpj is null then return jsonb_build_object('r','auth'); end if;
  select secret_id into v_sid from agz_conta where cnpj = v_cnpj;
  if not found then return jsonb_build_object('r','no'); end if;
  update agz_conta set ativo = false, secret_id = null, ok = null, msg = 'Desconectada' where cnpj = v_cnpj;
  delete from agz_tok where cnpj = v_cnpj;
  if v_sid is not null then delete from vault.secrets where id = v_sid; end if;
  return jsonb_build_object('r','ok');
end $$;

-- só o servidor: credenciais para a Edge Function
create or replace function public.agz_fontes(p_cnpj text default null)
returns table(cnpj text, client_id text, secret text, amb text, sync_em timestamptz, pagina int, carga_ok boolean)
language sql security definer set search_path = public, vault as $$
  select a.cnpj, a.client_id, s.decrypted_secret, a.amb, a.sync_em, a.pagina, a.carga_ok
  from agz_conta a join vault.decrypted_secrets s on s.id = a.secret_id
  where a.ativo and (p_cnpj is null or a.cnpj = p_cnpj)
$$;

-- só o servidor: grava a página de pedidos sem apagar os horários que já vieram do histórico
create or replace function public.agz_gravar(p_cnpj text, p_rows jsonb, p_aprox boolean)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into agz_pedidos as p (cnpj, id, loja_id, loja_nome, numero, status, tipo, origem, criado_em, motoboy_id, motoboy_nome, empresa, bairro, lat, lng, dist_m, taxa_cliente, custo_motoboy, total, coletado_em, entregue_em, cancelado_em, aprox, atualizado_em)
  select p_cnpj, r->>'id', r->>'loja_id', r->>'loja_nome', r->>'numero', r->>'status', r->>'tipo', r->>'origem', (r->>'criado_em')::timestamptz,
    nullif(r->>'motoboy_id','')::bigint, r->>'motoboy_nome', r->>'empresa', r->>'bairro', nullif(r->>'lat','')::float8, nullif(r->>'lng','')::float8,
    nullif(r->>'dist_m','')::numeric, nullif(r->>'taxa_cliente','')::numeric, nullif(r->>'custo_motoboy','')::numeric, nullif(r->>'total','')::numeric,
    case when p_aprox and r->>'status' in ('COLLECTED','PENDING_PAYMENT') then now() end,
    case when p_aprox and r->>'status' = 'COMPLETED' then now() end,
    case when r->>'status' = 'CANCELED' then coalesce(nullif(r->>'cancelado_em','')::timestamptz, case when p_aprox then now() end) end,
    p_aprox, now()
  from jsonb_array_elements(p_rows) r
  on conflict (cnpj, id) do update set loja_id = excluded.loja_id, loja_nome = excluded.loja_nome, numero = excluded.numero, status = excluded.status, tipo = excluded.tipo,
    origem = excluded.origem, criado_em = excluded.criado_em, motoboy_id = excluded.motoboy_id, motoboy_nome = excluded.motoboy_nome, empresa = excluded.empresa,
    bairro = excluded.bairro, lat = excluded.lat, lng = excluded.lng, dist_m = excluded.dist_m, taxa_cliente = excluded.taxa_cliente, custo_motoboy = excluded.custo_motoboy, total = excluded.total,
    coletado_em = coalesce(p.coletado_em, excluded.coletado_em),
    entregue_em = coalesce(p.entregue_em, excluded.entregue_em),
    cancelado_em = coalesce(p.cancelado_em, excluded.cancelado_em),
    -- pedido que mudou de status precisa ler o histórico de novo
    hist = case when p.status is distinct from excluded.status then false else p.hist end,
    atualizado_em = now();
  get diagnostics n = row_count;
  return n;
end $$;

-- operação do dia para a equipe (gerente/colaborador com o menu Entregas): sem nenhum valor em reais
create or replace function public.agz_dia()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_cnpj text; v_ini timestamptz := (date_trunc('day', now() at time zone 'America/Fortaleza') at time zone 'America/Fortaleza');
begin
  select cnpj into v_cnpj from perfis where user_id = auth.uid() and papel in ('dono','gerente') and coalesce(ativo, true) limit 1;
  if v_cnpj is null then return jsonb_build_object('r','auth'); end if;
  return jsonb_build_object('r','ok',
    'conta', (select jsonb_build_object('ativo', ativo, 'ok', ok, 'msg', msg, 'sync_em', sync_em) from agz_conta where cnpj = v_cnpj),
    'pedidos', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'numero', numero, 'status', status, 'tipo', tipo, 'origem', origem, 'loja_nome', loja_nome,
        'criado_em', criado_em, 'coletado_em', coletado_em, 'entregue_em', entregue_em, 'cancelado_em', cancelado_em,
        'motoboy_id', motoboy_id, 'motoboy_nome', motoboy_nome, 'bairro', bairro, 'dist_m', dist_m) order by criado_em desc)
      from agz_pedidos where cnpj = v_cnpj and criado_em >= v_ini), '[]'::jsonb));
end $$;

revoke all on function public.agz_conectar(text,text,text) from public, anon;
revoke all on function public.agz_desconectar() from public, anon;
revoke all on function public.agz_dia() from public, anon;
grant execute on function public.agz_conectar(text,text,text), public.agz_desconectar(), public.agz_dia() to authenticated;
revoke all on function public.agz_fontes(text) from public, anon, authenticated;
revoke all on function public.agz_gravar(text,jsonb,boolean) from public, anon, authenticated;
grant execute on function public.agz_fontes(text), public.agz_gravar(text,jsonb,boolean) to service_role;

-- agendador: a cada 3 minutos (a função sai na hora se ninguém conectou)
do $$ begin
  perform cron.unschedule('agilizone-sync') where exists (select 1 from cron.job where jobname = 'agilizone-sync');
  perform cron.schedule('agilizone-sync', '*/3 * * * *', $c$select net.http_post(url:='https://rqvvfvkqmngamjzxkzhl.supabase.co/functions/v1/agilizone', headers:=jsonb_build_object('Content-Type','application/json','apikey','sb_publishable_xJyp4ipbyGy9U4hLH2eq1A_zzN6xHjm','x-c79-cron',(select v from privado.cfg where k='wa_cron')), body:='{"acao":"ciclo"}'::jsonb, timeout_milliseconds:=140000)$c$);
end $$;
