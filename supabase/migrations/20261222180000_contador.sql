-- Acesso do contador (22/12): o dono cria o acesso e escolhe o que o contador vê.
-- Fica fora de public.perfis de propósito: nenhuma regra de dono, gerente ou consultor vale para ele.
-- Ele não tem nenhuma permissão de gravar e não lê "estado" nem "vendas" direto: recebe só o que contador_dados e contador_consulta devolvem.
create table if not exists public.contadores (
  id bigint generated always as identity primary key,
  cnpj text not null references public.clientes(cnpj) on delete cascade,
  n smallint not null check (n between 1 and 999),
  nome text not null,
  escritorio text,
  whats text,
  ver text[] not null default '{}',
  ativo boolean not null default true,
  user_id uuid unique references auth.users(id) on delete set null,
  codigo_hash text,
  codigo_em timestamptz,
  criado_em timestamptz not null default now(),
  ultimo_em timestamptz,
  unique (cnpj, n)
);
alter table public.contadores enable row level security;
revoke all on public.contadores from anon, authenticated;

-- CNPJ do contador que está logado, se ele tem a parte p_area liberada (null = qualquer parte).
-- Restaurante sem nenhum dono ativo (cliente excluído pelo consultor) também fecha para o contador.
create or replace function public.cnpj_contador(p_area text default null)
returns text language sql stable security definer set search_path to '' as $$
  select k.cnpj from public.contadores k
  where k.user_id = (select auth.uid()) and k.ativo and (p_area is null or p_area = any(k.ver))
    and exists (select 1 from public.perfis p where p.cnpj = k.cnpj and p.papel = 'dono' and p.ativo) limit 1
$$;
revoke all on function public.cnpj_contador(text) from public, anon;
grant execute on function public.cnpj_contador(text) to authenticated;

-- ===== Lado do dono =====
create or replace function public.contador_lista()
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare c text := public.cnpj_dono();
begin
  if c is null then raise exception 'sem acesso'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('n', n, 'nome', nome, 'esc', escritorio, 'wa', whats, 'ver', to_jsonb(ver),
      'senha', user_id is not null and codigo_hash is null, 'cod_em', codigo_em, 'ult', ultimo_em) order by n)
    from public.contadores where cnpj = c and ativo), '[]'::jsonb);
end $$;

create or replace function public.contador_salvar(p_n integer, p jsonb)
returns integer language plpgsql security definer set search_path to '' as $$
declare c text := public.cnpj_dono(); v text[]; k integer; nm text := left(nullif(trim(p->>'nome'), ''), 80);
begin
  if c is null then raise exception 'sem acesso'; end if;
  if nm is null then raise exception 'nome'; end if;
  select coalesce(array_agg(distinct x), '{}') into v from jsonb_array_elements_text(coalesce(p->'ver', '[]'::jsonb)) x
    where x in ('financeiro','caixa','faturamento','compras','estoque','fichas','pessoas');
  if p_n is null then
    perform 1 from public.clientes where cnpj = c for update;
    if (select count(*) from public.contadores where cnpj = c and ativo) >= 5 then raise exception 'limite'; end if;
    select coalesce(max(n), 0) + 1 into k from public.contadores where cnpj = c;
    insert into public.contadores(cnpj, n, nome, escritorio, whats, ver)
      values (c, k, nm, left(nullif(trim(p->>'esc'), ''), 80), left(regexp_replace(coalesce(p->>'wa', ''), '\D', '', 'g'), 15), v);
    return k;
  end if;
  update public.contadores set nome = nm, escritorio = left(nullif(trim(p->>'esc'), ''), 80),
    whats = left(regexp_replace(coalesce(p->>'wa', ''), '\D', '', 'g'), 15), ver = v
    where cnpj = c and n = p_n and ativo;
  if not found then raise exception 'nao achei'; end if;
  return p_n;
end $$;

-- Código de uso único, vale 7 dias. Serve para o primeiro acesso e para trocar a senha.
create or replace function public.contador_codigo(p_n integer)
returns text language plpgsql security definer set search_path to '' as $$
declare c text := public.cnpj_dono(); ch text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; b bytea := extensions.gen_random_bytes(8); cod text := 'K79-'; i int;
begin
  if c is null then raise exception 'sem acesso'; end if;
  for i in 0..7 loop cod := cod || substr(ch, 1 + (get_byte(b, i) % 32), 1); end loop;
  update public.contadores set codigo_hash = encode(extensions.digest(c || ':' || cod, 'sha256'), 'hex'), codigo_em = now()
    where cnpj = c and n = p_n and ativo;
  if not found then raise exception 'nao achei'; end if;
  return cod;
end $$;

create or replace function public.contador_desligar(p_n integer)
returns void language plpgsql security definer set search_path to '' as $$
declare c text := public.cnpj_dono();
begin
  if c is null then raise exception 'sem acesso'; end if;
  update public.contadores set ativo = false, codigo_hash = null where cnpj = c and n = p_n;
end $$;

-- ===== Lado do contador =====
-- Quantos logins de contador este CNPJ já teve (a entrada testa um por um, como na equipe).
create or replace function public.contadores_n(p_cnpj text)
returns integer language sql stable security definer set search_path to '' as $$
  select coalesce(max(n), 0)::int from public.contadores where cnpj = regexp_replace(coalesce(p_cnpj, ''), '\D', '', 'g') and ativo and user_id is not null
$$;

-- Os dados do restaurante, só com as partes que o dono liberou. Lista do que PODE sair: chave nova no estado não vaza sozinha.
-- Nunca saem: Seu CPF, conversas, agenda, avaliações da equipe, sócios, códigos e senhas.
create or replace function public.contador_dados()
returns jsonb language plpgsql security definer set search_path to '' as $$
declare r public.contadores; d jsonb; o jsonb; e jsonb; em timestamptz; ks text[]; fz jsonb;
begin
  select * into r from public.contadores where user_id = (select auth.uid()) and ativo limit 1;
  if r.id is null or public.cnpj_contador(null) is null then return jsonb_build_object('r', 'auth'); end if;
  update public.contadores set ultimo_em = now() where id = r.id and (ultimo_em is null or ultimo_em < now() - interval '5 minutes');
  select dados, atualizado_em into d, em from public.estado where cnpj = r.cnpj;
  d := coalesce(d, '{}'::jsonb);
  ks := array['zr','lojas','tax','cats','meta','metaC','metaL','cwCat','com','esI','esF','cmvP','cmvEI','cmvEF','embMig','bebOk','fmig2','eis1','mDavi','dpCfg'];
  if r.ver && array['financeiro','compras','estoque','fichas','caixa'] then ks := ks || array['est','insumos','prod','pratos','combos','promos','fornC','fornX']; end if;
  if r.ver && array['financeiro','compras','estoque'] then ks := ks || array['compras','cot','crec','pedD','recL']; end if;
  if 'financeiro' = any(r.ver) then ks := ks || array['fz','contas','fech','flow']; end if;
  if r.ver && array['financeiro','caixa'] then ks := ks || array['cxd']; end if;
  if 'pessoas' = any(r.ver) then ks := ks || array['pes']; end if;
  select coalesce(jsonb_object_agg(x.key, x.value), '{}'::jsonb) into o from jsonb_each(d) x
    where x.key = any(ks) or (x.key like 'dsp:%' and r.ver && array['financeiro','estoque']);
  if o ? 'est' then
    e := (o->'est') - 'colab' - 'colabU';
    -- só fichas (ou caixa): vai o cadastro e o custo dos itens, sem movimentações, compras e contagens
    if not (r.ver && array['financeiro','compras','estoque']) then e := (e - 'inv' - 'clog' - 'ibk' - 'zbk' - 'nfm') || '{"mov":[],"cont":[]}'::jsonb; end if;
    o := jsonb_set(o, '{est}', e);
  end if;
  if not (o ? 'fz') and r.ver && array['faturamento','caixa','compras','estoque'] and jsonb_typeof(d->'fz') = 'object' then
    fz := d->'fz';
    o := o || jsonb_build_object('fz', jsonb_build_object('cats', coalesce(fz->'cats', '[]'::jsonb), 'gas', '[]'::jsonb, 'apr', '{}'::jsonb, 'meta', '{}'::jsonb,
      'fat', coalesce(fz->'fat', '{}'::jsonb), 'alvo', coalesce(fz->'alvo', '35'::jsonb), 'cv', coalesce(fz->'cv', '6'::jsonb)));
  end if;
  if 'pessoas' = any(r.ver) and coalesce(d->'pon'->>'on', '') = 'true' then o := o || '{"pon":{"on":true}}'::jsonb; end if;
  o := o || jsonb_build_object('gx', jsonb_build_object('dem', '[]'::jsonb, 'dif', '[]'::jsonb, 'ide', '[]'::jsonb, 'perg', '[]'::jsonb, 'hum', '{}'::jsonb, 'seen', 0, 'av', '{}'::jsonb,
    'eq', case when 'pessoas' = any(r.ver) and jsonb_typeof(d->'gx'->'eq') = 'array'
      then (select coalesce(jsonb_agg(p - 'tel' - 'key'), '[]'::jsonb) from jsonb_array_elements(d->'gx'->'eq') p) else '[]'::jsonb end));
  return jsonb_build_object('r', 'ok', 'n', r.n, 'nome', r.nome, 'esc', r.escritorio, 'ver', to_jsonb(r.ver), 'em', em, 'dados', o,
    -- só um sim ou não: existe folha no RH (para avisar na DRE quando a parte da equipe não foi liberada)
    'rh', jsonb_typeof(d->'gx'->'eq') = 'array' and jsonb_path_exists(d, '$.gx.eq[*].sal ? (@ != 0 && @ != "" && @ != null)'),
    'cli', (select jsonb_build_object('cnpj', c.cnpj, 'nome', c.nome, 'cidade', c.cidade, 'uf', c.uf, 'segmento', c.segmento, 'plano', c.plano,
      'razao_social', c.razao_social, 'lib', c.lib) from public.clientes c where c.cnpj = r.cnpj));
end $$;

-- Vendas e entregas para as contas (DRE, faturamento, CMV), sem nome nem telefone de cliente.
create or replace function public.contador_consulta(p_fn text, p_desde date default null, p_off integer default 0)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare c text := public.cnpj_contador(null); v text[]; de date := greatest(coalesce(p_desde, current_date - 62), current_date - 400); t0 timestamptz; r jsonb; o int := greatest(coalesce(p_off, 0), 0);
begin
  if c is null then raise exception 'sem acesso'; end if;
  select ver into v from contadores where user_id = (select auth.uid()) and ativo limit 1;
  t0 := de::timestamp at time zone 'America/Fortaleza';
  if p_fn = 'agz' then
    if not 'financeiro' = any(v) then return null; end if;
    return jsonb_build_object(
      'conta', (select jsonb_build_object('ativo', ativo, 'ok', ok, 'msg', msg, 'sync_em', sync_em, 'lojas', lojas, 'carga_ok', carga_ok) from agz_conta where cnpj = c),
      'rows', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'numero', numero, 'status', status, 'tipo', tipo, 'origem', origem, 'loja_id', loja_id, 'loja_nome', loja_nome,
        'criado_em', criado_em, 'coletado_em', coletado_em, 'entregue_em', entregue_em, 'cancelado_em', cancelado_em, 'motoboy_id', motoboy_id, 'motoboy_nome', motoboy_nome,
        'dist_m', dist_m, 'taxa_cliente', taxa_cliente, 'custo_motoboy', custo_motoboy, 'aprox', aprox) order by criado_em desc)
        from agz_pedidos where cnpj = c and criado_em >= t0), '[]'::jsonb));
  end if;
  if p_fn = 'ponto' then
    if not 'pessoas' = any(v) then return '[]'::jsonb; end if;
    return coalesce((select jsonb_agg(to_jsonb(x)) from (select id, pid, nome, tipo, at, dist, por from ponto where cnpj = c and at >= t0 and at < t0 + interval '45 days' order by at limit 5000) x), '[]'::jsonb);
  end if;
  if not (v && array['financeiro','faturamento','estoque','fichas']) then return '[]'::jsonb; end if;
  if p_fn = 'vendas' then
    select jsonb_agg(to_jsonb(x)) into r from (select criado_em, status, tipo, canal, total, desc_ifood, desc_loja, loja, pagamentos, motivo, origem
      from vendas where cnpj = c and criado_em >= t0 order by criado_em, pedido_id limit 4000 offset o) x;
  elsif p_fn = 'lojas' then
    r := jsonb_build_object('sync', (select jsonb_build_object('ultima_em', ultima_em, 'ok', ok, 'msg', msg) from integracao_sync where cnpj = c),
      'lojas', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'loja', loja, 'nome', nome, 'ativo', ativo, 'sync_em', sync_em, 'ok', ok, 'msg', msg) order by criado_em) from cw_lojas where cnpj = c), '[]'::jsonb));
  elsif p_fn = 'vendas_mes' then
    select jsonb_agg(to_jsonb(x)) into r from (select to_char(criado_em at time zone 'America/Fortaleza','YYYY-MM') mes, loja, canal, tipo, sum(total) v, count(*) ped, sum(coalesce(desc_ifood,0)) desc_ifood
      from vendas where cnpj = c and criado_em >= de and status not in ('canceled','canceling') group by 1,2,3,4) x;
  elsif p_fn = 'vendas_produtos' then select jsonb_agg(to_jsonb(x)) into r from vendas_produtos(c, de) x;
  elsif p_fn = 'vendas_produtos_canal' then select jsonb_agg(to_jsonb(x)) into r from vendas_produtos_canal(c, de) x;
  elsif p_fn = 'vendas_resumo_canal' then select jsonb_agg(to_jsonb(x)) into r from vendas_resumo_canal(c, de) x;
  else raise exception 'consulta'; end if;
  return coalesce(r, '[]'::jsonb);
end $$;

revoke all on function public.contador_lista(), public.contador_salvar(integer, jsonb), public.contador_codigo(integer), public.contador_desligar(integer),
  public.contador_dados(), public.contador_consulta(text, date, integer), public.contadores_n(text) from public, anon;
grant execute on function public.contador_lista(), public.contador_salvar(integer, jsonb), public.contador_codigo(integer), public.contador_desligar(integer),
  public.contador_dados(), public.contador_consulta(text, date, integer) to authenticated;
grant execute on function public.contadores_n(text) to anon, authenticated;

-- ===== Só leitura do que não passa por contador_dados =====
create policy rec_env_sel_contador on public.rec_envios for select to authenticated using (cnpj = (select public.cnpj_contador('compras')));
create policy esp_sel_contador on public.esocial_pessoas for select to authenticated using (cnpj = (select public.cnpj_contador('pessoas')));
create policy esf_sel_contador on public.esocial_fgts for select to authenticated using (cnpj = (select public.cnpj_contador('pessoas')));
create policy ess_sel_contador on public.esocial_sync for select to authenticated using (cnpj = (select public.cnpj_contador('pessoas')));
create policy comprovantes_ler_contador on storage.objects for select to authenticated using (bucket_id = 'comprovantes' and (storage.foldername(name))[1] = (select public.cnpj_contador('financeiro')));
create policy midia_ler_contador on storage.objects for select to authenticated using (bucket_id = 'midia' and (
  ((storage.foldername(name))[2] = 'fotos' and (storage.foldername(name))[1] = (select public.cnpj_contador(null)))
  or ((storage.foldername(name))[2] = 'caixa' and (storage.foldername(name))[1] = (select public.cnpj_contador('caixa')))));
