-- Uso do portal (14/12): tempo ativo de cada pessoa por dia, para o relatório do consultor.
-- Um registro por pessoa por dia; o navegador soma em blocos de 5 s e manda a cada minuto.
create table if not exists public.uso_dia(
  cnpj text not null,
  uid uuid not null,
  dia date not null,
  papel text,
  socio smallint,
  quem text,
  seg int not null default 0,
  ent int not null default 0,
  telas jsonb not null default '{}'::jsonb,
  acoes jsonb not null default '{}'::jsonb,
  horas jsonb not null default '{}'::jsonb,
  cel int not null default 0,
  pc int not null default 0,
  primeiro timestamptz not null default now(),
  ultimo timestamptz not null default now(),
  primary key (cnpj, uid, dia)
);
create index if not exists uso_dia_dia on public.uso_dia(dia);
alter table public.uso_dia enable row level security;
create policy uso_dia_cons on public.uso_dia for select using ((select public.eh_consultor()));
revoke all on public.uso_dia from anon;
revoke insert, update, delete on public.uso_dia from authenticated;
grant select on public.uso_dia to authenticated;

-- soma dois objetos {chave: número}, aceitando só chaves curtas e números entre 0 e lim
create or replace function public.uso_soma(a jsonb, b jsonb, lim int) returns jsonb
language sql immutable set search_path to '' as $$
  select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) from (
    select k, sum(v)::int as v from (
      select key as k, (value #>> '{}')::numeric as v from jsonb_each(coalesce(a, '{}'::jsonb))
      union all
      select key, least(greatest((value #>> '{}')::numeric, 0), lim)
        from jsonb_each(case when jsonb_typeof(b) = 'object' then b else '{}'::jsonb end)
        where key ~ '^[A-Za-z0-9_-]{1,30}$' and jsonb_typeof(value) = 'number'
    ) x group by k
  ) y where v > 0
$$;

create or replace function public.uso_registrar(p jsonb) returns text
language plpgsql security definer set search_path to 'public' as $$
declare pf record; d date; hoje date := (now() at time zone 'America/Fortaleza')::date; s int; e int; cel int; pc int;
begin
  if jsonb_typeof(p) <> 'object' or pg_column_size(p) > 20000 then return 'inv'; end if;
  select cnpj, papel, socio, nome into pf from perfis
    where user_id = auth.uid() and cnpj = p->>'c' and papel <> 'consultor' and coalesce(ativo, true) limit 1;
  if not found then return 'no'; end if;
  begin
    d := (p->>'d')::date;
    s := least(greatest(coalesce((p->>'s')::int, 0), 0), 3600);
    e := least(greatest(coalesce((p->>'e')::int, 0), 0), 20);
    cel := least(greatest(coalesce((p->>'cel')::int, 0), 0), 3600);
    pc := least(greatest(coalesce((p->>'pc')::int, 0), 0), 3600);
  exception when others then return 'inv';
  end;
  if d is null or d > hoje + 1 or d < hoje - 7 then return 'data'; end if;
  insert into uso_dia as u (cnpj, uid, dia, papel, socio, quem, seg, ent, telas, acoes, horas, cel, pc)
  values (pf.cnpj, auth.uid(), d,
          case when pf.papel = 'dono' and coalesce(pf.socio, 1) > 1 then 'socio' else pf.papel end,
          pf.socio, left(coalesce(nullif(p->>'q', ''), pf.nome), 60), s, e,
          public.uso_soma(null, p->'t', 3600), public.uso_soma(null, p->'a', 200), public.uso_soma(null, p->'h', 3600), cel, pc)
  on conflict (cnpj, uid, dia) do update set
    seg = u.seg + excluded.seg, ent = u.ent + excluded.ent,
    telas = public.uso_soma(u.telas, p->'t', 3600), acoes = public.uso_soma(u.acoes, p->'a', 200), horas = public.uso_soma(u.horas, p->'h', 3600),
    cel = u.cel + excluded.cel, pc = u.pc + excluded.pc, quem = excluded.quem, ultimo = now();
  return 'ok';
end $$;
revoke execute on function public.uso_registrar(jsonb) from public, anon;
grant execute on function public.uso_registrar(jsonb) to authenticated;
revoke execute on function public.uso_soma(jsonb, jsonb, int) from public, anon;
grant execute on function public.uso_soma(jsonb, jsonb, int) to authenticated;
