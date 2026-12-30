-- Tela de meta da cozinha: mesas abertas agora e itens vendidos hoje. Só a função meta-viva chama (service_role), depois de conferir o código.
-- Mesas abertas: vêm da extensão Ponte (kds_pedido) e ainda não têm conta em vendas, nem fechada nem cancelada.
--   O Cardápio Web não informa o valor antes de fechar (404 na API), então v é ESTIMATIVA: itens x preço médio dos últimos 3 dias.
--   Conferido com as 149 mesas fechadas de 26 a 28/12: soma do dia de 6% abaixo a 3% acima do real. Mesa sem item sempre fechou em zero, então não conta.
-- Itens: mesmo critério do faturamento (mesas fechadas e delivery próprio, sem iFood e sem cancelados).
-- Burgers: total do Fecha Ano que aparece no painel. Parte de 4.188, número divulgado pelo Ademar em 30/12: 3.188 contados em vendas de 26 a 29/12
--   (loja p, com iFood) mais 1.000 vendidos por fora da plataforma. Daí em diante soma as vendas desde 30/12 às 5h e as mesas ainda abertas.
--   Em dobro, combo, casal e dupla valem 2; "com os Amigos" vale 4; bebidas, fritas, doces e coxinha valem 0. Burger vendido como complemento não tem nome
--   gravado e fica de fora. limite: só em 30/12 a casa trabalha com 500 burgers.
create or replace function public.meta_extras()
returns json language sql stable security definer set search_path to '' as $function$
  with dia as (
    select ((((now() at time zone 'America/Fortaleza') - interval '5 hours')::date) + interval '5 hours') at time zone 'America/Fortaleza' as ini
  ), it as (
    select x.criado_em, i->>'n' as n, (i->>'q')::numeric as q, (i->>'v')::numeric as v
    from public.vendas x cross join lateral jsonb_array_elements(x.itens) i
    where x.cnpj = '59139633000128' and x.loja = 'p' and x.canal in ('portal','catalog') and x.status <> 'canceled'
      and x.criado_em >= (select ini from dia) - interval '3 days'
  ), preco as (
    select n, sum(v) / sum(q) as m from it where q > 0 and v > 0 group by n
  ), mesa as (
    select (select sum((i->>'q')::numeric * coalesce(p.m, 0)) from jsonb_array_elements(k.dados->'its') i left join preco p on p.n = i->>'nm') as v
    from public.kds_pedido k
    where k.loja = 'l1' and k.dados->>'tipo' = 'mesa' and k.criado_em >= (select ini from dia)
      and k.status <> 'canceled' and jsonb_array_length(k.dados->'its') > 0
      and not exists (select 1 from public.vendas x where x.cnpj = '59139633000128' and x.pedido_id = k.cw_id)
  ), vendido as (
    -- "Refrigerantes | Lata, 1 litro..." vira "Refrigerantes"; o nome antigo das porções soma com o novo
    select case nome when 'Batatas e Doces' then 'Fritas e Sobremesas' else nome end as n, sum(q) as q
    from (select replace(split_part(n, ' | ', 1), ' (burger individual)', '') as nome, q from it where criado_em >= (select ini from dia)) s
    group by 1
  ), burger as (
    select x.criado_em, i->>'n' as n, (i->>'q')::numeric as q
    from public.vendas x cross join lateral jsonb_array_elements(x.itens) i
    where x.cnpj = '59139633000128' and x.loja = 'p' and x.status <> 'canceled' and x.criado_em >= '2026-12-30 05:00:00-03'
    union all
    select k.criado_em, i->>'nm', (i->>'q')::numeric
    from public.kds_pedido k cross join lateral jsonb_array_elements(k.dados->'its') i
    where k.loja = 'l1' and k.dados->>'tipo' = 'mesa' and k.criado_em >= greatest((select ini from dia), '2026-12-30 05:00:00-03') and k.status <> 'canceled'
      and not exists (select 1 from public.vendas x where x.cnpj = '59139633000128' and x.pedido_id = k.cw_id)
  ), contado as (
    select criado_em, q * case
      when n ~* 'com os amigos' then 4
      when n !~* '(reino|smash|aut[eê]ntic|cheese|^original|hermanos|havaiano|coalho|burg|hamb|combo|casal|dupla)' then 0
      when n ~* '(em dobro|combo|casal|dupla|\mdois\M|\m2 (reino|aut|cheese|burg|smash))' then 2
      else 1 end as b
    from burger
  )
  select json_build_object(
    'burgers', (select json_build_object('total', 4188 + coalesce(sum(b), 0), 'hoje', coalesce(sum(b) filter (where criado_em >= (select ini from dia)), 0),
      'limite', case when now() < '2026-12-31 05:00:00-03' then 500 end) from contado),
    'mesas', (select json_build_object('n', count(*), 'v', coalesce(round(sum(v), -1), 0)) from mesa),
    'itens', (select coalesce(json_agg(json_build_object('n', n, 'q', q) order by q desc, n), '[]'::json) from vendido where q > 0)
  )
$function$;
revoke all on function public.meta_extras() from public, anon, authenticated;
grant execute on function public.meta_extras() to service_role;
