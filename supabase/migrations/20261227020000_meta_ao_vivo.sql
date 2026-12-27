-- Tela de meta ao vivo: a função meta-viva lê o Cardápio Web a cada 10 s enquanto a tela está aberta.
-- vivo_em = última vez que alguma tela pegou a vez; vivo_ok_em = última leitura ao vivo que deu certo.
alter table public.integracao_sync add column if not exists vivo_em timestamptz, add column if not exists vivo_ok_em timestamptz;

create or replace function public.meta_fecha_ano(p_codigo text)
returns json language sql stable security definer set search_path to '' as $function$
  select case when encode(sha256(convert_to(coalesce(p_codigo,''),'UTF8')),'hex') = 'fdb32e58ee3fe5c6d26495bb4b36b14dadf8c1003a4942e3387db69d2c11c6f9' then
    json_build_object(
      'meta', 80000,
      -- o dia de operação vira às 5h, como no resto da plataforma
      'hoje', ((now() at time zone 'America/Fortaleza') - interval '5 hours')::date,
      -- há quantos segundos foi a última leitura do Cardápio Web: a completa (3 min) ou a ao vivo (função meta-viva)
      'lido_ha', (select floor(extract(epoch from now() - greatest(s.ultima_em, s.vivo_ok_em)))::int from public.integracao_sync s where s.cnpj = '59139633000128'),
      'ok', (select s.ok is not false or coalesce(s.vivo_ok_em > now() - interval '2 minutes', false) from public.integracao_sync s where s.cnpj = '59139633000128'),
      'dias', (select json_agg(json_build_object('d', g.d, 'meta', g.m, 'v', coalesce(v.total, 0)) order by g.d)
        from (values (date '2026-12-26', 8000), (date '2026-12-27', 8000), (date '2026-12-28', 22000),
                     (date '2026-12-29', 24000), (date '2026-12-30', 18000)) g(d, m)
        left join lateral (
          select sum(x.total) total from public.vendas x
          where x.cnpj = '59139633000128' and x.loja = 'p' and x.canal in ('portal','catalog') and x.status <> 'canceled'
            and x.criado_em >= (g.d + interval '5 hours') at time zone 'America/Fortaleza'
            and x.criado_em < (g.d + interval '29 hours') at time zone 'America/Fortaleza'
        ) v on true)
    ) end
$function$;
revoke all on function public.meta_fecha_ano(text) from public;
grant execute on function public.meta_fecha_ano(text) to anon, authenticated;
