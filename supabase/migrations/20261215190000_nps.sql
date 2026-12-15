-- Módulo NPS e Clientes da Sete9 Cozinhas (substitui o Falaê aos poucos).
-- Decisão do Ademar (15/12): o NPS fica num espaço separado, sem se misturar com o resto do portal.
-- Por isso tudo mora no schema "nps", que não é exposto pela API. Ninguém lê nem grava as tabelas direto:
-- a plataforma 79 Cozinhas, a pesquisa pública e a função "nps" usam só as funções public.nps_* abaixo,
-- que conferem o CNPJ de quem chama (mesma regra do portal: dono ou gerente do CNPJ, ou consultor).
-- Lojas e canais vêm do cadastro do KDS (kds_config.dados.lojas: l1..l12) e os pedidos da tabela vendas.

create schema if not exists nps;
revoke all on schema nps from public;
revoke all on schema nps from anon, authenticated;

-- ---------- tabelas ----------
create table nps.config(
  cnpj text primary key,
  -- lojas deste CNPJ: [{"id":"l1","vendas":"p"}]  (id = loja do KDS, vendas = código da loja na tabela vendas)
  lojas jsonb not null default '[]'::jsonb,
  turno_jantar smallint not null default 17 check (turno_jantar between 12 and 23), -- a partir desta hora é jantar
  dias_sumido smallint not null default 30 check (dias_sumido between 7 and 365),
  google_url text,
  resp_salao uuid[] not null default '{}',   -- wa_contatos que recebem alerta de salão
  resp_cozinha uuid[] not null default '{}', -- wa_contatos que recebem alerta de cozinha
  atualizado_em timestamptz not null default now()
);

create table nps.categorias(
  id text primary key,
  nome text not null,
  area text not null check (area in ('salao','cozinha')),
  ordem smallint not null
);
insert into nps.categorias values
  ('espera','Tempo de espera','cozinha',1),
  ('sabor','Sabor/ponto','cozinha',2),
  ('temperatura','Temperatura','cozinha',3),
  ('pedido','Pedido errado/faltando','cozinha',4),
  ('embalagem','Embalagem/entrega','cozinha',5),
  ('atendimento','Atendimento','salao',6),
  ('ambiente','Ambiente/limpeza','salao',7),
  ('preco','Preço','salao',8),
  ('outros','Outros','salao',9);

create table nps.clientes(
  id uuid primary key default gen_random_uuid(),
  cnpj text not null,
  nome text,
  whatsapp text not null,           -- só dígitos, com 55 na frente
  email text,
  aniversario date,                 -- ano 2000 quando só se sabe dia e mês
  origem text not null check (origem in ('pesquisa','pedido','importacao')),
  aceite boolean not null default false,
  aceite_em timestamptz,
  sair_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (cnpj, whatsapp)
);

create table nps.cliente_pedidos(
  cnpj text not null,
  pedido_id bigint not null,
  loja text not null,               -- loja do KDS (l1..)
  canal text not null check (canal in ('salao','delivery','ifood')),
  cliente_id uuid references nps.clientes(id) on delete set null, -- vazio quando o pedido não tem telefone
  total numeric not null default 0,
  criado_em timestamptz not null,
  primary key (cnpj, pedido_id)
);
create index on nps.cliente_pedidos (cliente_id, criado_em);

create table nps.links(
  token text primary key check (length(token) >= 8),
  cnpj text not null,
  loja text not null,
  canal text not null check (canal in ('salao','delivery','ifood')),
  pedido_id bigint,
  cliente_id uuid references nps.clientes(id) on delete set null,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);
create unique index links_fixo on nps.links (cnpj, loja, canal) where pedido_id is null;

create table nps.atendentes(
  id uuid primary key default gen_random_uuid(),
  cnpj text not null,
  loja text not null,
  nome text not null check (length(nome) between 1 and 40),
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

create table nps.respostas(
  id uuid primary key default gen_random_uuid(),
  cnpj text not null,
  loja text not null,
  canal text not null check (canal in ('salao','delivery','ifood')),
  link_token text references nps.links(token),
  pedido_id bigint,
  cliente_id uuid references nps.clientes(id) on delete set null,
  nota smallint not null check (nota between 0 and 10),
  motivo text references nps.categorias(id),   -- o que o cliente tocou
  comentario text,
  atendente_id uuid references nps.atendentes(id) on delete set null,
  categorias text[] not null default '{}',     -- motivo + o que a IA achou no comentário
  categoria_por text check (categoria_por in ('toque','ia')),
  classificado_em timestamptz,
  alerta_em timestamptz,
  criado_em timestamptz not null default now()
);
create index on nps.respostas (cnpj, criado_em);
create index on nps.respostas (cliente_id);
create index on nps.respostas (link_token, criado_em);

create table nps.tarefas(
  id uuid primary key default gen_random_uuid(),
  resposta_id uuid not null unique references nps.respostas(id) on delete cascade,
  cnpj text not null,
  area text check (area in ('salao','cozinha')),
  responsavel text,
  status text not null default 'aberto' check (status in ('aberto','em_contato','resolvido')),
  observacao text,
  cupom_enviado boolean not null default false,
  primeiro_contato_em timestamptz,
  resolvido_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid
);
create index on nps.tarefas (cnpj, status);

-- Prova do aceite e da saída (LGPD). Só acrescenta, nunca apaga.
create table nps.consentimentos(
  id bigint generated always as identity primary key,
  cnpj text not null,
  cliente_id uuid not null references nps.clientes(id) on delete cascade,
  aceite boolean not null,
  origem text not null check (origem in ('pesquisa','importacao','manual','sair')),
  texto text,
  criado_por uuid,
  criado_em timestamptz not null default now()
);

create table nps.cupons(
  id uuid primary key default gen_random_uuid(),
  cnpj text not null,
  codigo text not null check (length(codigo) between 2 and 30),
  tipo text not null check (tipo in ('valor','percentual')),
  valor numeric not null check (valor > 0),
  validade date,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  unique (cnpj, codigo)
);

create table nps.importacoes(
  id bigint generated always as identity primary key,
  cnpj text not null,
  arquivo text,
  linhas int not null,
  novos int not null,
  atualizados int not null,
  ignorados int not null,
  criado_por uuid,
  criado_em timestamptz not null default now()
);

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'nps' loop
    execute format('alter table nps.%I enable row level security', t);
    execute format('revoke all on nps.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- A Burgueria (CNPJ 59.139.633/0001-28) com as 12 lojas do KDS.
-- l1 = Burgueria 79 (loja 'p' nas vendas), l2 = Smash Liberdade, l3 = Burger de Rua.
insert into nps.config (cnpj, lojas) values ('59139633000128',
  '[{"id":"l1","vendas":"p"},{"id":"l2","vendas":"lmxjxf6mv"},{"id":"l3","vendas":"lmxgih8if"},{"id":"l4"},{"id":"l5"},{"id":"l6"},{"id":"l7"},{"id":"l8"},{"id":"l9"},{"id":"l10"},{"id":"l11"},{"id":"l12"}]')
on conflict do nothing;

-- ---------- funções de apoio (internas) ----------
create or replace function nps.pode(p_cnpj text) returns boolean
language sql stable security definer set search_path to '' as $$
  select p_cnpj is not null and (p_cnpj = public.cnpj_membro() or public.eh_consultor())
$$;
create or replace function nps.dono(p_cnpj text) returns boolean
language sql stable security definer set search_path to '' as $$
  select p_cnpj is not null and (p_cnpj = public.cnpj_dono() or public.eh_consultor())
$$;
-- WhatsApp: só dígitos, com 55. Devolve null se não parecer celular/fixo do Brasil.
create or replace function nps.fone(p text) returns text
language sql immutable set search_path to '' as $$
  select case
    when d ~ '^55\d{10,11}$' then d
    when d ~ '^\d{10,11}$' then '55' || d
    else null end
  from (select regexp_replace(coalesce(p,''), '\D', '', 'g') d) x
$$;
-- Dia de operação (começa às 5h, horário de Fortaleza)
create or replace function nps.dia(p timestamptz) returns date
language sql immutable set search_path to '' as $$
  select ((p at time zone 'America/Fortaleza') - interval '5 hours')::date
$$;
create or replace function nps.turno(p timestamptz, p_jantar int) returns text
language sql immutable set search_path to '' as $$
  select case when extract(hour from (p at time zone 'America/Fortaleza')) >= p_jantar
               or extract(hour from (p at time zone 'America/Fortaleza')) < 5 then 'jantar' else 'almoco' end
$$;
-- canal da tabela vendas -> canal do NPS
create or replace function nps.canal_venda(p text) returns text
language sql immutable set search_path to '' as $$
  select case p when 'portal' then 'salao' when 'catalog' then 'delivery' when 'ifood' then 'ifood' end
$$;
-- lojas do CNPJ com nome e canais do cadastro do KDS
create or replace function nps.lojas(p_cnpj text) returns table(id text, vendas text, nome text, canais text[], ordem int)
language sql stable security definer set search_path to '' as $$
  select l->>'id', l->>'vendas', coalesce(k->>'nome', l->>'id'),
         coalesce(array(select jsonb_array_elements_text(k->'canais')), array['ifood']), o::int
  from nps.config c
  cross join lateral jsonb_array_elements(c.lojas) with ordinality as j(l, o)
  left join lateral (select x from public.kds_config kc, jsonb_array_elements(kc.dados->'lojas') x
                     where kc.id = 1 and x->>'id' = l->>'id' limit 1) kk(k) on true
  where c.cnpj = p_cnpj
$$;
create or replace function nps.token() returns text
language sql volatile set search_path to '' as $$
  select string_agg(substr('abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + (get_byte(b, i) % 57), 1), '')
  from (select extensions.gen_random_bytes(10) b) x, generate_series(0, 9) i
$$;

-- Quantos dias faltam para o próximo aniversário (0 = hoje). 29/02 conta como 28/02 nos anos comuns.
create or replace function nps.aniv_dias(a date, hoje date) returns int
language plpgsql immutable set search_path to '' as $$
declare m int := extract(month from a); d int := extract(day from a); y int := extract(year from hoje); x date;
begin
  if a is null then return null; end if;
  for k in 0..1 loop
    begin x := make_date(y + k, m, d); exception when others then x := make_date(y + k, m, 28); end;
    if x >= hoje then return x - hoje; end if;
  end loop;
  return null;
end $$;

-- Números de cada cliente (pedidos + respostas). Base da aba Clientes e dos indicadores 8, 9 e 10.
create or replace function nps.cli_stats(p_cnpj text)
returns table(id uuid, nome text, whatsapp text, email text, aniversario date, aceite boolean, origem text, criado_em timestamptz,
  n_pedidos int, gasto numeric, primeira timestamptz, ultima timestamptz, canal text, lojas text[],
  n_resp int, ultima_nota int, primeira_vez timestamptz, ultima_vez timestamptz)
language sql stable security definer set search_path to '' as $$
  with p as (
    select cliente_id, count(*)::int n, sum(total) g, min(criado_em) a, max(criado_em) b, array_agg(distinct loja) lj
    from nps.cliente_pedidos where cnpj = p_cnpj and cliente_id is not null group by 1),
  r as (
    select cliente_id, count(*)::int n, min(criado_em) a, max(criado_em) b,
           (array_agg(nota order by criado_em desc))[1]::int ult, array_agg(distinct loja) lj
    from nps.respostas where cnpj = p_cnpj and cliente_id is not null group by 1),
  ca as (
    select cliente_id, canal, row_number() over (partition by cliente_id order by count(*) desc, max(t) desc) rn
    from (select cliente_id, canal, criado_em t from nps.cliente_pedidos where cnpj = p_cnpj and cliente_id is not null
          union all select cliente_id, canal, criado_em from nps.respostas where cnpj = p_cnpj and cliente_id is not null) u
    group by cliente_id, canal)
  select c.id, c.nome, c.whatsapp, c.email, c.aniversario, c.aceite and c.sair_em is null, c.origem, c.criado_em,
         coalesce(p.n, 0), coalesce(p.g, 0), p.a, p.b, ca.canal,
         array(select distinct unnest(coalesce(p.lj, '{}') || coalesce(r.lj, '{}'))),
         coalesce(r.n, 0), r.ult,
         least(p.a, r.a, case when c.origem = 'importacao' then null else c.criado_em end),
         greatest(p.b, r.b)
  from nps.clientes c
  left join p on p.cliente_id = c.id
  left join r on r.cliente_id = c.id
  left join ca on ca.cliente_id = c.id and ca.rn = 1
  where c.cnpj = p_cnpj
$$;

-- Etiquetas automáticas de um cliente
create or replace function nps.etiquetas(s record, p_vip numeric, p_sumido int) returns text[]
language plpgsql stable set search_path to '' as $$
declare e text[] := '{}';
begin
  if s.primeira_vez is not null and s.primeira_vez > now() - interval '30 days' then e := e || 'novo'::text; end if;
  if s.n_pedidos >= 2 or (s.n_pedidos = 0 and s.n_resp >= 2) then e := e || 'recorrente'::text; end if;
  if p_vip is not null and s.gasto > 0 and s.gasto >= p_vip then e := e || 'vip'::text; end if;
  if s.n_pedidos >= 3 and s.ultima < now() - make_interval(days => p_sumido) and s.ultima > now() - interval '180 days' then e := e || 'sumido'::text; end if;
  if s.ultima_nota is not null and s.ultima_nota <= 6 then e := e || 'detrator'::text; end if;
  if s.ultima_nota is not null and s.ultima_nota >= 9 then e := e || 'promotor'::text; end if;
  return e;
end $$;

-- ---------- pesquisa pública (sem login) ----------
create or replace function public.nps_pesquisa(p_tok text) returns jsonb
language plpgsql stable security definer set search_path to '' as $$
declare k nps.links; c nps.clientes; l record; rest text;
begin
  select * into k from nps.links where token = p_tok and ativo;
  if not found then return jsonb_build_object('r','no'); end if;
  select * into l from nps.lojas(k.cnpj) x where x.id = k.loja;
  select nome into rest from public.clientes where cnpj = k.cnpj;
  if k.cliente_id is not null then select * into c from nps.clientes where id = k.cliente_id; end if;
  return jsonb_build_object('r','ok',
    'loja', coalesce(l.nome, k.loja), 'canal', k.canal, 'restaurante', rest,
    'categorias', (select jsonb_agg(jsonb_build_object('id', id, 'nome', nome) order by ordem) from nps.categorias where id <> 'outros'),
    'atendentes', case when k.canal = 'salao' then
       (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'nome', a.nome) order by a.nome), '[]') from nps.atendentes a
        where a.cnpj = k.cnpj and a.loja = k.loja and a.ativo) else '[]'::jsonb end,
    'nome', c.nome, 'whatsapp', case when c.whatsapp is not null then substr(c.whatsapp, 3) end,
    'ja', k.pedido_id is not null and exists (select 1 from nps.respostas r where r.link_token = k.token));
end $$;

create or replace function public.nps_responder(p_tok text, p jsonb) returns jsonb
language plpgsql volatile security definer set search_path to '' as $$
declare k nps.links; v_nota int; v_mot text; v_com text; v_at uuid; v_fone text; v_nome text; v_email text; v_aniv date;
  v_aceite boolean; v_cli uuid; v_id uuid; v_area text; g text; s text; v_cron text;
begin
  select * into k from nps.links where token = p_tok and ativo;
  if not found then return jsonb_build_object('r','no'); end if;
  if jsonb_typeof(p) <> 'object' or pg_column_size(p) > 20000 then return jsonb_build_object('r','inv'); end if;
  -- contra robô: no máximo 20 respostas por minuto no mesmo QR; link de pedido responde uma vez
  if (select count(*) from nps.respostas where link_token = k.token and criado_em > now() - interval '1 minute') >= 20 then
    return jsonb_build_object('r','bloq'); end if;
  if k.pedido_id is not null and exists (select 1 from nps.respostas where link_token = k.token) then
    return jsonb_build_object('r','ja'); end if;

  v_nota := case when p->>'nota' ~ '^\d{1,2}$' then (p->>'nota')::int end;
  if v_nota is null or v_nota > 10 then return jsonb_build_object('r','inv'); end if;
  select id into v_mot from nps.categorias where id = p->>'motivo';
  v_com := nullif(left(btrim(regexp_replace(coalesce(p->>'comentario',''), '\s+', ' ', 'g')), 1000), '');
  if k.canal = 'salao' and coalesce(p->>'atendente','') ~ '^[0-9a-f-]{36}$' then
    select id into v_at from nps.atendentes where id = (p->>'atendente')::uuid and cnpj = k.cnpj and loja = k.loja;
  end if;
  v_fone := nps.fone(p->>'whatsapp');
  v_nome := nullif(left(btrim(coalesce(p->>'nome','')), 80), '');
  v_email := case when p->>'email' ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then lower(left(p->>'email', 120)) end;
  s := coalesce(p->>'aniversario','');
  if s ~ '^\d{1,2}/\d{1,2}$' then
    begin v_aniv := make_date(2000, split_part(s,'/',2)::int, split_part(s,'/',1)::int); exception when others then v_aniv := null; end;
  end if;
  v_aceite := coalesce((p->>'aceite')::boolean, false);

  if v_fone is not null then
    insert into nps.clientes as c (cnpj, nome, whatsapp, email, aniversario, origem)
    values (k.cnpj, v_nome, v_fone, v_email, v_aniv, 'pesquisa')
    on conflict (cnpj, whatsapp) do update set
      nome = coalesce(excluded.nome, c.nome), email = coalesce(excluded.email, c.email),
      aniversario = coalesce(excluded.aniversario, c.aniversario), atualizado_em = now()
    returning id into v_cli;
  else
    v_cli := k.cliente_id;
  end if;
  if v_cli is not null and v_aceite then
    update nps.clientes set aceite = true, aceite_em = now(), sair_em = null where id = v_cli;
    insert into nps.consentimentos (cnpj, cliente_id, aceite, origem, texto)
    values (k.cnpj, v_cli, true, 'pesquisa', left(coalesce(p->>'texto_aceite', 'Aceito receber mensagens no WhatsApp.'), 300));
  end if;

  insert into nps.respostas (cnpj, loja, canal, link_token, pedido_id, cliente_id, nota, motivo, comentario, atendente_id,
                             categorias, categoria_por, classificado_em)
  values (k.cnpj, k.loja, k.canal, k.token, k.pedido_id, v_cli, v_nota, v_mot, v_com, v_at,
          case when v_mot is not null then array[v_mot] else '{}' end,
          case when v_mot is not null then 'toque' end,
          case when v_com is null then now() end)  -- sem comentário, não há o que a IA ler
  returning id into v_id;

  if v_nota <= 6 then
    select area into v_area from nps.categorias where id = v_mot;
    insert into nps.tarefas (resposta_id, cnpj, area) values (v_id, k.cnpj, v_area);
  end if;

  -- avisa a função nps (classificar o comentário e alertar o responsável). Se falhar, o agendador refaz.
  if v_com is not null or v_nota <= 6 then
    begin
      select c.v into v_cron from privado.cfg c where c.k = 'wa_cron';  -- "c.": a variável k (o link) tem o mesmo nome da coluna
      perform net.http_post(
        url := 'https://rqvvfvkqmngamjzxkzhl.supabase.co/functions/v1/nps',
        headers := jsonb_build_object('Content-Type','application/json','apikey','sb_publishable_xJyp4ipbyGy9U4hLH2eq1A_zzN6xHjm','x-c79-cron', v_cron),
        body := jsonb_build_object('acao','resposta','id', v_id), timeout_milliseconds := 20000);
    exception when others then null;
    end;
  end if;

  select google_url into g from nps.config where cnpj = k.cnpj;
  return jsonb_build_object('r','ok', 'google', case when v_nota >= 9 then g end, 'nome', split_part(coalesce(v_nome,''), ' ', 1));
end $$;

-- ---------- plataforma (com login) ----------
-- Tudo o que a plataforma precisa para montar o módulo: lojas, categorias, atendentes, cupons, responsáveis e QRs.
create or replace function public.nps_inicio(p_cnpj text) returns jsonb
language plpgsql stable security definer set search_path to '' as $$
declare cf nps.config;
begin
  if not nps.pode(p_cnpj) then return jsonb_build_object('r','no'); end if;
  select * into cf from nps.config where cnpj = p_cnpj;
  if not found then return jsonb_build_object('r','sem'); end if;
  return jsonb_build_object('r','ok', 'dono', nps.dono(p_cnpj),
    'config', jsonb_build_object('turno_jantar', cf.turno_jantar, 'dias_sumido', cf.dias_sumido, 'google_url', cf.google_url,
                                 'resp_salao', to_jsonb(cf.resp_salao), 'resp_cozinha', to_jsonb(cf.resp_cozinha)),
    'lojas', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nome', nome, 'canais', to_jsonb(canais)) order by ordem), '[]') from nps.lojas(p_cnpj)),
    'categorias', (select jsonb_agg(jsonb_build_object('id', id, 'nome', nome, 'area', area) order by ordem) from nps.categorias),
    'atendentes', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'loja', loja, 'nome', nome) order by nome), '[]') from nps.atendentes where cnpj = p_cnpj and ativo),
    'cupons', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'codigo', codigo, 'tipo', tipo, 'valor', valor, 'validade', validade, 'ativo', ativo) order by criado_em desc), '[]') from nps.cupons where cnpj = p_cnpj),
    'contatos', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nome', nome, 'funcao', funcao) order by nome), '[]')
                 from public.wa_contatos where cnpj = p_cnpj and aceite_em is not null and recusa_em is null),
    'links', (select coalesce(jsonb_agg(jsonb_build_object('loja', loja, 'canal', canal, 'token', token)), '[]') from nps.links where cnpj = p_cnpj and pedido_id is null and ativo));
end $$;

-- Painel: os 10 indicadores para loja, canal e período (dias de operação, inclusive)
create or replace function public.nps_painel(p_cnpj text, p_loja text, p_canal text, p_ini date, p_fim date) returns jsonb
language plpgsql volatile security definer set search_path to '' as $$
declare cf nps.config; n int; d int; pr int; ant record; out jsonb; ped int; vip numeric; dias int;
begin
  if not nps.pode(p_cnpj) then return jsonb_build_object('r','no'); end if;
  select * into cf from nps.config where cnpj = p_cnpj;
  dias := p_fim - p_ini + 1;

  create temp table if not exists _r(id uuid, loja text, canal text, nota int, cats text[], t timestamptz, cliente_id uuid) on commit drop;
  truncate _r;
  insert into _r select r.id, r.loja, r.canal, r.nota, r.categorias, r.criado_em, r.cliente_id from nps.respostas r
  where r.cnpj = p_cnpj and (p_loja is null or r.loja = p_loja) and (p_canal is null or r.canal = p_canal)
    and nps.dia(r.criado_em) between p_ini and p_fim;

  select count(*), count(*) filter (where nota >= 9), count(*) filter (where nota <= 6) into n, pr, d from _r;
  select count(*) n, count(*) filter (where r.nota >= 9) pr, count(*) filter (where r.nota <= 6) d into ant
  from nps.respostas r where r.cnpj = p_cnpj and (p_loja is null or r.loja = p_loja) and (p_canal is null or r.canal = p_canal)
    and nps.dia(r.criado_em) between p_ini - dias and p_ini - 1;

  select count(*) into ped from public.vendas v
  join nps.lojas(p_cnpj) l on l.vendas = v.loja
  where v.cnpj = p_cnpj and coalesce(v.status,'') <> 'canceled' and nps.canal_venda(v.canal) is not null
    and (p_loja is null or l.id = p_loja) and (p_canal is null or nps.canal_venda(v.canal) = p_canal)
    and nps.dia(v.criado_em) between p_ini and p_fim;

  out := jsonb_build_object('r','ok',
    'nps', case when n > 0 then round(100.0 * (pr - d) / n) end,
    'nps_ant', case when ant.n > 0 then round(100.0 * (ant.pr - ant.d) / ant.n) end,
    'respostas', n, 'promotores', pr, 'detratores', d, 'pedidos', ped);

  -- 3. detratores sem tratativa (abertos, de qualquer data)
  out := out || (select jsonb_build_object('abertos', count(*), 'abertos_24h', count(*) filter (where t.criado_em < now() - interval '24 hours'),
                   'mais_antigo', (select jsonb_build_object('id', t2.resposta_id, 'nome', c.nome, 'desde', t2.criado_em)
                                   from nps.tarefas t2 join nps.respostas r2 on r2.id = t2.resposta_id left join nps.clientes c on c.id = r2.cliente_id
                                   where t2.cnpj = p_cnpj and t2.status = 'aberto' and (p_loja is null or r2.loja = p_loja) and (p_canal is null or r2.canal = p_canal)
                                   order by t2.criado_em limit 1),
                   'contato_min', (select round(extract(epoch from avg(t3.primeiro_contato_em - t3.criado_em)) / 60)
                                   from nps.tarefas t3 join nps.respostas r3 on r3.id = t3.resposta_id
                                   where t3.cnpj = p_cnpj and t3.primeiro_contato_em is not null and nps.dia(t3.criado_em) between p_ini and p_fim
                                     and (p_loja is null or r3.loja = p_loja) and (p_canal is null or r3.canal = p_canal)))
                 from nps.tarefas t join nps.respostas r on r.id = t.resposta_id
                 where t.cnpj = p_cnpj and t.status = 'aberto' and (p_loja is null or r.loja = p_loja) and (p_canal is null or r.canal = p_canal));

  -- 4 e 5. motivos de reclamação (0 a 8) e de elogio (9 e 10)
  out := out || jsonb_build_object(
    'reclamacoes', (select coalesce(jsonb_agg(jsonb_build_object('id', x.c, 'nome', cat.nome, 'area', cat.area, 'n', x.n) order by x.n desc, cat.ordem), '[]')
                    from (select c, count(*) n from _r, unnest(cats) c where nota <= 8 and c <> 'outros' group by c order by 2 desc limit 3) x join nps.categorias cat on cat.id = x.c),
    'elogios', (select coalesce(jsonb_agg(jsonb_build_object('id', x.c, 'nome', cat.nome, 'n', x.n) order by x.n desc, cat.ordem), '[]')
                from (select c, count(*) n from _r, unnest(cats) c where nota >= 9 and c <> 'outros' group by c order by 2 desc limit 3) x join nps.categorias cat on cat.id = x.c));

  -- 6 e 7. NPS por canal, por turno e por dia da semana (0 = domingo)
  out := out || jsonb_build_object(
    'por_canal', (select coalesce(jsonb_object_agg(canal, jsonb_build_object('nps', v, 'n', c)), '{}') from
                  (select canal, round(100.0 * (count(*) filter (where nota >= 9) - count(*) filter (where nota <= 6)) / count(*)) v, count(*) c from _r group by 1) z),
    'por_turno', (select coalesce(jsonb_object_agg(tu, jsonb_build_object('nps', v, 'n', c)), '{}') from
                  (select nps.turno(t, cf.turno_jantar) tu, round(100.0 * (count(*) filter (where nota >= 9) - count(*) filter (where nota <= 6)) / count(*)) v, count(*) c from _r group by 1) z),
    'por_dia', (select coalesce(jsonb_object_agg(dw, jsonb_build_object('nps', v, 'n', c)), '{}') from
                  (select extract(dow from (t at time zone 'America/Fortaleza') - interval '5 hours')::int dw,
                          round(100.0 * (count(*) filter (where nota >= 9) - count(*) filter (where nota <= 6)) / count(*)) v, count(*) c from _r group by 1) z),
    -- o que mais se repete numa combinação de motivo, turno e dia: vira a ação "conversar com a cozinha/salão"
    'foco', (select jsonb_build_object('cat', cat.nome, 'area', cat.area, 'turno', z.tu, 'dia', z.dw, 'n', z.n)
             from (select c, nps.turno(t, cf.turno_jantar) tu, extract(dow from (t at time zone 'America/Fortaleza') - interval '5 hours')::int dw, count(*) n
                   from _r, unnest(cats) c where nota <= 8 and c <> 'outros' group by 1,2,3 having count(*) >= 2 order by 4 desc limit 1) z
             join nps.categorias cat on cat.id = z.c));

  -- 8, 9 e 10. clientes
  create temp table if not exists _s on commit drop as select * from nps.cli_stats(p_cnpj) limit 0;
  truncate _s;
  insert into _s select * from nps.cli_stats(p_cnpj);
  select percentile_cont(0.9) within group (order by gasto) into vip from _s where gasto > 0;
  out := out || jsonb_build_object(
    'novos', (select count(*) from _s where nps.dia(primeira_vez) between p_ini and p_fim
              and (p_loja is null or p_loja = any(lojas)) and (p_canal is null or canal = p_canal)),
    'voltaram', (select count(*) from _s where primeira_vez is not null and nps.dia(primeira_vez) < p_ini and nps.dia(ultima_vez) between p_ini and p_fim
              and (p_loja is null or p_loja = any(lojas)) and (p_canal is null or canal = p_canal)),
    'sumidos', (select count(*) from _s where n_pedidos >= 3 and ultima < now() - make_interval(days => cf.dias_sumido) and ultima > now() - interval '180 days'
              and (p_loja is null or p_loja = any(lojas)) and (p_canal is null or canal = p_canal)),
    'avaliadores', (select jsonb_build_object('n', count(*), 'ticket', round(sum(s.gasto) / nullif(sum(s.n_pedidos), 0), 2),
                      'freq_dias', round(avg(extract(epoch from (s.ultima - s.primeira)) / 86400 / (s.n_pedidos - 1)) filter (where s.n_pedidos >= 2)))
                    from _s s where s.n_pedidos > 0 and s.id in (select cliente_id from _r where cliente_id is not null)),
    'aniversario_hoje', (select count(*) from _s where to_char(aniversario, 'MMDD') = to_char(now() at time zone 'America/Fortaleza', 'MMDD')));
  return out;
end $$;

-- Lista de respostas (ou uma só, por id)
create or replace function public.nps_respostas(p_cnpj text, p_loja text, p_canal text, p_ini date, p_fim date, p_filtro text default 'todas', p_id uuid default null, p_lim int default 200)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  if not nps.pode(p_cnpj) then return jsonb_build_object('r','no'); end if;
  return jsonb_build_object('r','ok', 'lista', (select coalesce(jsonb_agg(x order by x->>'t' desc), '[]') from (
    select jsonb_build_object('id', r.id, 't', r.criado_em, 'loja', r.loja, 'canal', r.canal, 'nota', r.nota, 'motivo', r.motivo,
      'comentario', r.comentario, 'categorias', to_jsonb(r.categorias), 'por', r.categoria_por,
      'cliente', case when c.id is not null then jsonb_build_object('id', c.id, 'nome', c.nome, 'whatsapp', c.whatsapp, 'aceite', c.aceite and c.sair_em is null) end,
      'atendente', a.nome,
      'pedido', case when v.pedido_id is not null then jsonb_build_object('id', v.pedido_id, 'total', v.total, 'itens', v.itens, 't', v.criado_em,
                     'preparo_min', (select round(extract(epoch from (k.pronto_em - k.criado_em)) / 60) from public.kds_pedido k where k.cw_id = v.pedido_id)) end,
      'tarefa', case when t.id is not null then jsonb_build_object('id', t.id, 'area', t.area, 'responsavel', t.responsavel, 'status', t.status,
                     'observacao', t.observacao, 'cupom', t.cupom_enviado, 'desde', t.criado_em) end) x
    from nps.respostas r
    left join nps.clientes c on c.id = r.cliente_id
    left join nps.atendentes a on a.id = r.atendente_id
    left join nps.tarefas t on t.resposta_id = r.id
    left join public.vendas v on v.cnpj = r.cnpj and v.pedido_id = r.pedido_id
    where r.cnpj = p_cnpj and (
      (p_id is not null and r.id = p_id) or
      (p_id is null and (p_loja is null or r.loja = p_loja) and (p_canal is null or r.canal = p_canal)
       and (case when p_filtro = 'abertas' then t.status in ('aberto','em_contato') else nps.dia(r.criado_em) between p_ini and p_fim end)
       and (case p_filtro when 'detratores' then r.nota <= 6 when 'neutros' then r.nota between 7 and 8
                          when 'promotores' then r.nota >= 9 else true end)))
    order by r.criado_em desc limit least(greatest(p_lim, 1), 500)) z));
end $$;

create or replace function public.nps_tarefa_salvar(p_cnpj text, p_id uuid, p jsonb) returns jsonb
language plpgsql volatile security definer set search_path to '' as $$
declare t nps.tarefas; st text;
begin
  if not nps.pode(p_cnpj) then return jsonb_build_object('r','no'); end if;
  select * into t from nps.tarefas where id = p_id and cnpj = p_cnpj for update;
  if not found then return jsonb_build_object('r','no'); end if;
  st := coalesce(p->>'status', t.status);
  if st not in ('aberto','em_contato','resolvido') then return jsonb_build_object('r','inv'); end if;
  update nps.tarefas set
    status = st,
    area = case when p->>'area' in ('salao','cozinha') then p->>'area' else area end,
    responsavel = case when p ? 'responsavel' then nullif(left(btrim(p->>'responsavel'), 60), '') else responsavel end,
    observacao = case when p ? 'observacao' then nullif(left(btrim(p->>'observacao'), 1000), '') else observacao end,
    cupom_enviado = coalesce((p->>'cupom')::boolean, cupom_enviado),
    primeiro_contato_em = case when primeiro_contato_em is null and st <> 'aberto' then now() else primeiro_contato_em end,
    resolvido_em = case when st = 'resolvido' then coalesce(resolvido_em, now()) else null end,
    atualizado_em = now(), atualizado_por = auth.uid()
  where id = p_id;
  return jsonb_build_object('r','ok');
end $$;

-- Clientes com etiquetas. p_tipo: delivery | loja | todos. p_etiqueta: novo, recorrente, vip, sumido, detrator, promotor, aniversario
create or replace function public.nps_clientes(p_cnpj text, p_tipo text default 'todos', p_etiqueta text default null, p_busca text default null, p_lim int default 300)
returns jsonb language plpgsql volatile security definer set search_path to '' as $$
declare cf nps.config; vip numeric; hoje date := (now() at time zone 'America/Fortaleza')::date; b text;
begin
  if not nps.pode(p_cnpj) then return jsonb_build_object('r','no'); end if;
  select * into cf from nps.config where cnpj = p_cnpj;
  create temp table if not exists _c on commit drop as select s.*, '{}'::text[] et, 0::int aniv_dias from nps.cli_stats(p_cnpj) s limit 0;
  truncate _c;
  insert into _c select s.*, '{}', null from nps.cli_stats(p_cnpj) s;
  select percentile_cont(0.9) within group (order by gasto) into vip from _c where gasto > 0;
  update _c set et = nps.etiquetas(_c, vip, cf.dias_sumido),
    aniv_dias = nps.aniv_dias(aniversario, hoje);
  b := nullif(btrim(coalesce(p_busca,'')), '');
  return jsonb_build_object('r','ok',
    'contagem', (select jsonb_build_object(
        'delivery', count(*) filter (where canal in ('delivery','ifood')), 'loja', count(*) filter (where canal = 'salao'), 'todos', count(*),
        'novo', count(*) filter (where 'novo' = any(et)), 'recorrente', count(*) filter (where 'recorrente' = any(et)),
        'vip', count(*) filter (where 'vip' = any(et)), 'sumido', count(*) filter (where 'sumido' = any(et)),
        'detrator', count(*) filter (where 'detrator' = any(et)), 'promotor', count(*) filter (where 'promotor' = any(et)))
      from _c where (p_tipo = 'delivery' and canal in ('delivery','ifood')) or (p_tipo = 'loja' and canal = 'salao') or coalesce(p_tipo,'todos') = 'todos'),
    'aniversario', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nome', nome, 'whatsapp', whatsapp, 'aceite', aceite, 'dias', aniv_dias) order by aniv_dias, nome), '[]')
                    from _c where aniv_dias between 0 and 6),
    'lista', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nome', nome, 'whatsapp', whatsapp, 'email', email,
        'aniversario', to_char(aniversario, 'DD/MM'), 'aceite', aceite, 'origem', origem, 'n_pedidos', n_pedidos,
        'ticket', case when n_pedidos > 0 then round(gasto / n_pedidos, 2) end, 'gasto', gasto,
        'ultima', ultima_vez, 'primeira', primeira_vez, 'canal', canal, 'lojas', to_jsonb(lojas), 'nota', ultima_nota, 'n_resp', n_resp, 'etiquetas', to_jsonb(et))
        order by ultima_vez desc nulls last, nome), '[]')
      from (select * from _c
            where ((p_tipo = 'delivery' and canal in ('delivery','ifood')) or (p_tipo = 'loja' and canal = 'salao') or coalesce(p_tipo,'todos') = 'todos')
              and (p_etiqueta is null or p_etiqueta = any(et) or (p_etiqueta = 'aniversario' and aniv_dias between 0 and 6))
              and (b is null or nome ilike '%' || b || '%' or whatsapp like '%' || regexp_replace(b, '\D', '', 'g') || '%' and regexp_replace(b, '\D', '', 'g') <> '')
            order by ultima_vez desc nulls last, nome limit least(greatest(p_lim, 1), 5000)) z));
end $$;

-- Ficha de um cliente
create or replace function public.nps_cliente(p_cnpj text, p_id uuid) returns jsonb
language plpgsql stable security definer set search_path to '' as $$
declare cf nps.config; vip numeric; s record;
begin
  if not nps.pode(p_cnpj) then return jsonb_build_object('r','no'); end if;
  select * into cf from nps.config where cnpj = p_cnpj;
  select percentile_cont(0.9) within group (order by gasto) into vip from nps.cli_stats(p_cnpj) where gasto > 0;
  select * into s from nps.cli_stats(p_cnpj) x where x.id = p_id;
  if not found then return jsonb_build_object('r','no'); end if;
  return jsonb_build_object('r','ok', 'cliente', jsonb_build_object('id', s.id, 'nome', s.nome, 'whatsapp', s.whatsapp, 'email', s.email,
      'aniversario', to_char(s.aniversario, 'DD/MM'), 'aceite', s.aceite, 'origem', s.origem, 'n_pedidos', s.n_pedidos, 'gasto', s.gasto,
      'ticket', case when s.n_pedidos > 0 then round(s.gasto / s.n_pedidos, 2) end, 'primeira', s.primeira_vez, 'ultima', s.ultima_vez,
      'canal', s.canal, 'lojas', to_jsonb(s.lojas), 'etiquetas', to_jsonb(nps.etiquetas(s, vip, cf.dias_sumido))),
    'respostas', (select coalesce(jsonb_agg(jsonb_build_object('t', criado_em, 'nota', nota, 'comentario', comentario, 'canal', canal, 'loja', loja) order by criado_em desc), '[]')
                  from (select * from nps.respostas where cliente_id = p_id order by criado_em desc limit 30) r),
    'pedidos', (select coalesce(jsonb_agg(jsonb_build_object('t', criado_em, 'total', total, 'canal', canal, 'loja', loja) order by criado_em desc), '[]')
                from (select * from nps.cliente_pedidos where cliente_id = p_id order by criado_em desc limit 30) p));
end $$;

-- Marcar à mão que o cliente não quer mais mensagens (ou voltou a aceitar, com prova)
create or replace function public.nps_cliente_aceite(p_cnpj text, p_id uuid, p_aceite boolean) returns jsonb
language plpgsql volatile security definer set search_path to '' as $$
begin
  if not nps.pode(p_cnpj) then return jsonb_build_object('r','no'); end if;
  update nps.clientes set aceite = p_aceite, aceite_em = case when p_aceite then now() else aceite_em end,
    sair_em = case when p_aceite then null else now() end, atualizado_em = now()
  where id = p_id and cnpj = p_cnpj;
  if not found then return jsonb_build_object('r','no'); end if;
  insert into nps.consentimentos (cnpj, cliente_id, aceite, origem, criado_por) values (p_cnpj, p_id, p_aceite, 'manual', auth.uid());
  return jsonb_build_object('r','ok');
end $$;

-- Importar planilha (base do Falaê ou outra). Não duplica por WhatsApp; só preenche o que estiver vazio.
create or replace function public.nps_importar(p_cnpj text, p_linhas jsonb, p_arquivo text default null) returns jsonb
language plpgsql volatile security definer set search_path to '' as $$
declare r jsonb; f text; s text; an date; novos int := 0; atual int := 0; ign int := 0; tot int; idc uuid; ins boolean; vistos text[] := '{}';
begin
  if not nps.pode(p_cnpj) then return jsonb_build_object('r','no'); end if;
  if jsonb_typeof(p_linhas) <> 'array' then return jsonb_build_object('r','inv'); end if;
  tot := jsonb_array_length(p_linhas);
  if tot > 20000 then return jsonb_build_object('r','grande'); end if;
  for r in select * from jsonb_array_elements(p_linhas) loop
    f := nps.fone(r->>'whatsapp');
    if f is null or f = any(vistos) then ign := ign + 1; continue; end if;
    vistos := vistos || f;
    an := null; s := coalesce(r->>'aniversario','');
    begin
      if s ~ '^\d{4}-\d{2}-\d{2}' then an := make_date(2000, substr(s,6,2)::int, substr(s,9,2)::int);
      elsif s ~ '^\d{1,2}/\d{1,2}' then an := make_date(2000, split_part(s,'/',2)::int, split_part(s,'/',1)::int); end if;
    exception when others then an := null; end;
    insert into nps.clientes as c (cnpj, nome, whatsapp, email, aniversario, origem)
    values (p_cnpj, nullif(left(btrim(coalesce(r->>'nome','')), 80), ''), f,
            case when r->>'email' ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then lower(left(r->>'email', 120)) end, an, 'importacao')
    on conflict (cnpj, whatsapp) do update set
      nome = coalesce(c.nome, excluded.nome), email = coalesce(c.email, excluded.email),
      aniversario = coalesce(c.aniversario, excluded.aniversario), atualizado_em = now()
    returning id, (xmax = 0) into idc, ins;
    if ins then novos := novos + 1; else atual := atual + 1; end if;
    if coalesce((r->>'aceite')::boolean, false) then
      update nps.clientes set aceite = true, aceite_em = coalesce(aceite_em, now()) where id = idc and sair_em is null and not aceite;
      if found then insert into nps.consentimentos (cnpj, cliente_id, aceite, origem, texto, criado_por)
        values (p_cnpj, idc, true, 'importacao', 'Aceite trazido da planilha ' || coalesce(left(p_arquivo, 80), ''), auth.uid()); end if;
    end if;
  end loop;
  insert into nps.importacoes (cnpj, arquivo, linhas, novos, atualizados, ignorados, criado_por)
  values (p_cnpj, left(p_arquivo, 120), tot, novos, atual, ign, auth.uid());
  return jsonb_build_object('r','ok', 'linhas', tot, 'novos', novos, 'atualizados', atual, 'ignorados', ign);
end $$;

-- Ajustes (só o dono): link do Google, turno, dias para "sumido" e quem recebe cada alerta
create or replace function public.nps_config_salvar(p_cnpj text, p jsonb) returns jsonb
language plpgsql volatile security definer set search_path to '' as $$
declare rs uuid[]; rc uuid[];
begin
  if not nps.dono(p_cnpj) then return jsonb_build_object('r','no'); end if;
  if p ? 'resp_salao' then
    select coalesce(array_agg(id), '{}') into rs from public.wa_contatos
    where cnpj = p_cnpj and id::text in (select jsonb_array_elements_text(p->'resp_salao')); end if;
  if p ? 'resp_cozinha' then
    select coalesce(array_agg(id), '{}') into rc from public.wa_contatos
    where cnpj = p_cnpj and id::text in (select jsonb_array_elements_text(p->'resp_cozinha')); end if;
  if p ? 'google_url' and coalesce(p->>'google_url','') <> '' and p->>'google_url' !~ '^https://' then
    return jsonb_build_object('r','inv', 'campo','google_url'); end if;
  update nps.config set
    google_url = case when p ? 'google_url' then nullif(left(btrim(p->>'google_url'), 300), '') else google_url end,
    turno_jantar = case when p->>'turno_jantar' ~ '^\d{1,2}$' and (p->>'turno_jantar')::int between 12 and 23 then (p->>'turno_jantar')::int else turno_jantar end,
    dias_sumido = case when p->>'dias_sumido' ~ '^\d{1,3}$' and (p->>'dias_sumido')::int between 7 and 365 then (p->>'dias_sumido')::int else dias_sumido end,
    resp_salao = coalesce(rs, resp_salao), resp_cozinha = coalesce(rc, resp_cozinha), atualizado_em = now()
  where cnpj = p_cnpj;
  return jsonb_build_object('r','ok');
end $$;

create or replace function public.nps_atendente_salvar(p_cnpj text, p jsonb) returns jsonb
language plpgsql volatile security definer set search_path to '' as $$
declare nm text := nullif(left(btrim(coalesce(p->>'nome','')), 40), '');
begin
  if not nps.pode(p_cnpj) then return jsonb_build_object('r','no'); end if;
  if coalesce(p->>'id','') ~ '^[0-9a-f-]{36}$' then
    update nps.atendentes set ativo = coalesce((p->>'ativo')::boolean, ativo), nome = coalesce(nm, nome)
    where id = (p->>'id')::uuid and cnpj = p_cnpj;
    return jsonb_build_object('r','ok');
  end if;
  if nm is null or not exists (select 1 from nps.lojas(p_cnpj) where id = p->>'loja') then return jsonb_build_object('r','inv'); end if;
  insert into nps.atendentes (cnpj, loja, nome) values (p_cnpj, p->>'loja', nm);
  return jsonb_build_object('r','ok');
end $$;

create or replace function public.nps_cupom_salvar(p_cnpj text, p jsonb) returns jsonb
language plpgsql volatile security definer set search_path to '' as $$
declare cod text := upper(nullif(btrim(coalesce(p->>'codigo','')), ''));
begin
  if not nps.pode(p_cnpj) then return jsonb_build_object('r','no'); end if;
  if coalesce(p->>'id','') ~ '^[0-9a-f-]{36}$' then
    update nps.cupons set ativo = coalesce((p->>'ativo')::boolean, ativo) where id = (p->>'id')::uuid and cnpj = p_cnpj;
    return jsonb_build_object('r','ok');
  end if;
  if cod is null or p->>'tipo' not in ('valor','percentual') or coalesce(p->>'valor','') !~ '^\d+([.,]\d+)?$' then return jsonb_build_object('r','inv'); end if;
  insert into nps.cupons (cnpj, codigo, tipo, valor, validade)
  values (p_cnpj, left(cod, 30), p->>'tipo', replace(p->>'valor', ',', '.')::numeric,
          case when p->>'validade' ~ '^\d{4}-\d{2}-\d{2}$' then (p->>'validade')::date end)
  on conflict (cnpj, codigo) do update set tipo = excluded.tipo, valor = excluded.valor, validade = excluded.validade, ativo = true;
  return jsonb_build_object('r','ok');
end $$;

-- Link fixo (QR) de uma loja e canal. Cria na primeira vez.
create or replace function public.nps_link(p_cnpj text, p_loja text, p_canal text) returns jsonb
language plpgsql volatile security definer set search_path to '' as $$
declare t text;
begin
  if not nps.pode(p_cnpj) then return jsonb_build_object('r','no'); end if;
  if not exists (select 1 from nps.lojas(p_cnpj) where id = p_loja and p_canal = any(canais)) then return jsonb_build_object('r','inv'); end if;
  select token into t from nps.links where cnpj = p_cnpj and loja = p_loja and canal = p_canal and pedido_id is null;
  if t is null then
    t := nps.token();
    insert into nps.links (token, cnpj, loja, canal) values (t, p_cnpj, p_loja, p_canal);
  end if;
  return jsonb_build_object('r','ok', 'token', t);
end $$;

-- ---------- servidor (função "nps", com a service role) ----------
create or replace function public.nps_srv_resposta(p_id uuid) returns jsonb
language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('id', r.id, 'cnpj', r.cnpj, 'nota', r.nota, 'motivo', r.motivo, 'comentario', r.comentario,
    'canal', r.canal, 'classificado', r.classificado_em is not null, 'alertado', r.alerta_em is not null,
    'categorias', to_jsonb(r.categorias), 'area', t.area, 'tarefa', t.id is not null, 'cliente', c.nome,
    'loja', (select nome from nps.lojas(r.cnpj) l where l.id = r.loja),
    'contatos', (select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'nome', w.nome, 'telefone', w.telefone)), '[]')
                 from public.wa_contatos w, nps.config cf
                 where cf.cnpj = r.cnpj and w.aceite_em is not null and w.recusa_em is null
                   and w.id = any(case when coalesce(t.area, 'salao') = 'cozinha' then cf.resp_cozinha else cf.resp_salao end)))
  from nps.respostas r left join nps.tarefas t on t.resposta_id = r.id left join nps.clientes c on c.id = r.cliente_id
  where r.id = p_id
$$;

create or replace function public.nps_srv_classificar(p_id uuid, p_cats text[]) returns void
language plpgsql volatile security definer set search_path to '' as $$
declare r nps.respostas; cs text[];
begin
  select * into r from nps.respostas where id = p_id for update;
  if not found then return; end if;
  select coalesce(array_agg(c order by o), '{}') into cs from (
    select distinct on (c) c, o from unnest(coalesce(r.motivo, null) || coalesce(p_cats, '{}')) with ordinality u(c, o)
    where c in (select id from nps.categorias) order by c, o) z;
  cs := (select coalesce(array_agg(c), '{}') from (select unnest(cs) c limit 3) y);
  update nps.respostas set categorias = cs, categoria_por = coalesce(categoria_por, case when cardinality(cs) > 0 then 'ia' end),
    classificado_em = now() where id = p_id;
  update nps.tarefas set area = (select area from nps.categorias where id = cs[1]) where resposta_id = p_id and area is null and cardinality(cs) > 0;
end $$;

create or replace function public.nps_srv_alertado(p_id uuid) returns void
language sql volatile security definer set search_path to '' as $$
  update nps.respostas set alerta_em = now() where id = p_id
$$;

-- Respostas dos últimos 2 dias que ainda precisam de IA ou de alerta (o agendador refaz o que falhou)
create or replace function public.nps_srv_pendentes() returns setof uuid
language sql stable security definer set search_path to '' as $$
  select id from nps.respostas
  where criado_em > now() - interval '2 days' and criado_em < now() - interval '1 minute'
    and (classificado_em is null or (nota <= 6 and alerta_em is null))
  order by criado_em limit 30
$$;

-- Pedidos do salão e do delivery próprio que ainda não sabemos de quem são (últimos 120 dias, mais novos primeiro)
create or replace function public.nps_srv_pedidos(p_lim int default 60)
returns table(cnpj text, loja_vendas text, pedido_id bigint)
language sql stable security definer set search_path to '' as $$
  select v.cnpj, v.loja, v.pedido_id
  from public.vendas v
  join nps.config cf on cf.cnpj = v.cnpj
  where v.canal in ('catalog','portal') and coalesce(v.status,'') <> 'canceled' and v.criado_em > now() - interval '120 days'
    and exists (select 1 from jsonb_array_elements(cf.lojas) l where l->>'vendas' = v.loja)
    and not exists (select 1 from nps.cliente_pedidos p where p.cnpj = v.cnpj and p.pedido_id = v.pedido_id)
  order by v.criado_em desc limit least(greatest(p_lim, 1), 200)
$$;

-- Guarda quem fez cada pedido. p: [{cnpj, pedido_id, nome, telefone, email}]
create or replace function public.nps_srv_pedido_cliente(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path to '' as $$
declare r jsonb; v public.vendas; f text; idc uuid; lj text; n int := 0; com int := 0;
begin
  for r in select * from jsonb_array_elements(p) loop
    select * into v from public.vendas where cnpj = r->>'cnpj' and pedido_id = (r->>'pedido_id')::bigint;
    if not found or nps.canal_venda(v.canal) is null then continue; end if;
    select l->>'id' into lj from nps.config cf, jsonb_array_elements(cf.lojas) l where cf.cnpj = v.cnpj and l->>'vendas' = v.loja limit 1;
    if lj is null then continue; end if;
    f := nps.fone(r->>'telefone'); idc := null;
    if f is not null then
      insert into nps.clientes as c (cnpj, nome, whatsapp, email, origem)
      values (v.cnpj, nullif(left(btrim(coalesce(r->>'nome','')), 80), ''), f,
              case when r->>'email' ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then lower(left(r->>'email', 120)) end, 'pedido')
      on conflict (cnpj, whatsapp) do update set nome = coalesce(c.nome, excluded.nome), email = coalesce(c.email, excluded.email)
      returning id into idc;
      com := com + 1;
    end if;
    insert into nps.cliente_pedidos (cnpj, pedido_id, loja, canal, cliente_id, total, criado_em)
    values (v.cnpj, v.pedido_id, lj, nps.canal_venda(v.canal), idc, coalesce(v.total, 0), v.criado_em)
    on conflict (cnpj, pedido_id) do update set cliente_id = coalesce(excluded.cliente_id, nps.cliente_pedidos.cliente_id), total = excluded.total;
    n := n + 1;
  end loop;
  return jsonb_build_object('pedidos', n, 'com_cliente', com);
end $$;

-- ---------- permissões ----------
do $$ declare f text; begin
  for f in select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where (n.nspname = 'public' and p.proname like 'nps\_%') or n.nspname = 'nps' loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated';
  end loop;
end $$;
grant execute on function public.nps_pesquisa(text), public.nps_responder(text, jsonb) to anon, authenticated;
grant execute on function public.nps_inicio(text), public.nps_painel(text, text, text, date, date),
  public.nps_respostas(text, text, text, date, date, text, uuid, int), public.nps_tarefa_salvar(text, uuid, jsonb),
  public.nps_clientes(text, text, text, text, int), public.nps_cliente(text, uuid), public.nps_cliente_aceite(text, uuid, boolean),
  public.nps_importar(text, jsonb, text), public.nps_config_salvar(text, jsonb), public.nps_atendente_salvar(text, jsonb),
  public.nps_cupom_salvar(text, jsonb), public.nps_link(text, text, text) to authenticated;
grant execute on function public.nps_srv_resposta(uuid), public.nps_srv_classificar(uuid, text[]), public.nps_srv_alertado(uuid),
  public.nps_srv_pendentes(), public.nps_srv_pedidos(int), public.nps_srv_pedido_cliente(jsonb) to service_role;

-- ---------- agendador: a cada 5 minutos (refaz o que falhou e busca o cliente dos pedidos) ----------
do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.unschedule('nps-ciclo') where exists (select 1 from cron.job where jobname = 'nps-ciclo');
    perform cron.schedule('nps-ciclo', '*/5 * * * *', $c$select net.http_post(url:='https://rqvvfvkqmngamjzxkzhl.supabase.co/functions/v1/nps', headers:=jsonb_build_object('Content-Type','application/json','apikey','sb_publishable_xJyp4ipbyGy9U4hLH2eq1A_zzN6xHjm','x-c79-cron',(select v from privado.cfg where k='wa_cron')), body:='{"acao":"ciclo"}'::jsonb, timeout_milliseconds:=140000)$c$);
  end if;
end $$;
