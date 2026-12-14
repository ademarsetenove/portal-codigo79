-- Marketing do Backstage (14/12): o gestor de tráfego é um agente de IA (edge function "marketing").
-- As campanhas ficam em consultor_dados (k 'cons' -> mkt). Cada campanha tem um código que vai no utm_campaign do link;
-- os leads já chegam em site_leads.origem ("meta / c79xxxxx"). Esta função conta visitas e cliques por origem, sem dado pessoal.
create or replace function public.mkt_origens(dias int default 90)
returns table (pagina text, origem text, tipo text, n bigint)
language sql stable security definer set search_path to '' as $$
  select e.pagina, e.origem, e.tipo, count(*)
  from public.site_eventos e
  where public.eh_consultor() and e.origem is not null and e.origem ilike '%c79%'
    and e.criado_em >= now() - make_interval(days => greatest(1, least(dias, 366)))
  group by 1,2,3
$$;
revoke execute on function public.mkt_origens(int) from anon, public;
grant execute on function public.mkt_origens(int) to authenticated;
