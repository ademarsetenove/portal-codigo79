-- 23/12, pedido do Ademar: o dono vê, ao vivo, quem está contando o estoque agora ("Fulano está contando Hortifruti agora").
-- O aparelho de quem conta manda um sinal a cada poucos segundos (só quem, o quê e quantos itens; nunca as quantidades).
-- Tabela à parte do estado, para o sinal não mexer no salvamento da contagem. Ninguém lê nem grava direto: só pelas funções.
-- Os tempos voltam em segundos, contados pelo relógio do banco, para um celular com a hora errada não atrapalhar.
-- Para desfazer: drop function cont_vivo_bate(jsonb), cont_vivo_link(text,jsonb), cont_vivo_ver(text), cont_vivo_grava(text,jsonb); drop table cont_vivo;
create table if not exists public.cont_vivo(
  cnpj text not null,
  quem text not null,
  g text not null,
  s text not null default '',
  n int not null default 0,
  tot int not null default 0,
  d text not null default '',
  ini timestamptz not null default now(),
  mex timestamptz not null default now(),
  at timestamptz not null default now(),
  primary key (cnpj, quem, g, s)
);
alter table public.cont_vivo enable row level security;
revoke all on public.cont_vivo from anon, authenticated;

create or replace function public.cont_vivo_grava(p_cnpj text, p jsonb)
returns void language plpgsql security definer set search_path to '' as $function$
declare v_quem text := left(trim(coalesce(p->>'quem','')),60); v_g text := left(coalesce(p->>'g',''),40); v_s text := left(coalesce(p->>'s',''),40);
  v_num text := '^[0-9]{1,6}$'; v_n int; v_tot int; v_par int;
begin
  if p_cnpj is null or v_quem = '' or v_g = '' then return; end if;
  if p->>'fim' = '1' then
    delete from public.cont_vivo where cnpj = p_cnpj and quem = v_quem and g = v_g and s = v_s;
    return;
  end if;
  v_n := case when p->>'n' ~ v_num then (p->>'n')::int else 0 end;
  v_tot := case when p->>'tot' ~ v_num then (p->>'tot')::int else 0 end;
  v_par := case when p->>'par' ~ v_num then (p->>'par')::int else 0 end;
  delete from public.cont_vivo where cnpj = p_cnpj and at < now() - interval '2 hours';
  if (select count(*) from public.cont_vivo where cnpj = p_cnpj) >= 40
     and not exists (select 1 from public.cont_vivo where cnpj = p_cnpj and quem = v_quem and g = v_g and s = v_s) then return; end if;
  insert into public.cont_vivo as v (cnpj, quem, g, s, n, tot, d, mex)
  values (p_cnpj, v_quem, v_g, v_s, v_n, v_tot, left(coalesce(p->>'d',''),12), now() - make_interval(secs => v_par))
  on conflict (cnpj, quem, g, s) do update set n = excluded.n, tot = excluded.tot, d = excluded.d, mex = excluded.mex, at = now(),
    ini = case when v.at < now() - interval '30 minutes' then now() else v.ini end;
end $function$;
revoke all on function public.cont_vivo_grava(text,jsonb) from public, anon, authenticated;

-- dono, sócio ou gerente contando dentro do portal
create or replace function public.cont_vivo_bate(p jsonb)
returns void language sql security definer set search_path to '' as $function$
  select public.cont_vivo_grava(public.cnpj_membro(), p)
$function$;
revoke all on function public.cont_vivo_bate(jsonb) from public, anon;
grant execute on function public.cont_vivo_bate(jsonb) to authenticated;

-- funcionário contando pelo link do inventário (sem login): só vale com o link ativo e só para o inventário
create or replace function public.cont_vivo_link(p_l text, p jsonb)
returns void language sql security definer set search_path to '' as $function$
  select public.cont_vivo_grava(public.inv_link_ok(p_l), p || '{"g":"inv","s":"","d":"link"}'::jsonb)
$function$;
revoke all on function public.cont_vivo_link(text,jsonb) from public;
grant execute on function public.cont_vivo_link(text,jsonb) to anon, authenticated;

-- só o dono (e os sócios) vê a própria loja; o consultor vê a do cliente que abriu
create or replace function public.cont_vivo_ver(p_cnpj text)
returns jsonb language sql stable security definer set search_path to '' as $function$
  select coalesce(jsonb_agg(jsonb_build_object('quem',quem,'g',g,'s',s,'n',n,'tot',tot,'d',d,
      'ini',floor(extract(epoch from now()-ini))::int,'seg',floor(extract(epoch from now()-at))::int,'par',floor(extract(epoch from now()-mex))::int) order by ini),'[]'::jsonb)
  from public.cont_vivo
  where cnpj = p_cnpj and at > now() - interval '30 minutes'
    and (cnpj = (select public.cnpj_dono()) or (select public.eh_consultor()))
$function$;
revoke all on function public.cont_vivo_ver(text) from public, anon;
grant execute on function public.cont_vivo_ver(text) to authenticated;
