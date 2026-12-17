-- 17/12 (Alô Chefia): o link do inventário passa a mandar as embalagens de cada item
-- (caixa de compra uc/cf e unidade de dentro uf/fu), para o funcionário contar
-- "2 caixas + 3 pacotes + 4 unidades" no celular. Só acrescenta campos na resposta; nada muda nos dados.
-- Para desfazer: rodar a versão anterior, que está no fim deste arquivo.
create or replace function public.inv_link_info(p_l text)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare v_cnpj text := public.inv_link_ok(p_l); d jsonb;
begin
  if v_cnpj is null then return jsonb_build_object('r','no'); end if;
  select dados into d from estado where cnpj = v_cnpj;
  return jsonb_build_object('r','ok',
    'nome', (select nome from clientes where cnpj = v_cnpj),
    'cats', coalesce(d->'est'->'cats','[]'::jsonb),
    'it', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',x->>'id','n',x->>'n','cat',x->>'cat','u',x->>'u',
             'uc',x->>'uc','cf',x->'cf','uf',x->>'uf','fu',x->'fu'))),'[]'::jsonb)
           from jsonb_array_elements(coalesce(d->'est'->'it','[]'::jsonb)) x),
    'pend', (select count(*) from inv_envios where cnpj = v_cnpj and aplicado_em is null));
end $function$;

-- Versão anterior (para desfazer):
-- create or replace function public.inv_link_info(p_l text)
-- returns jsonb language plpgsql security definer set search_path to 'public' as $function$
-- declare v_cnpj text := public.inv_link_ok(p_l); d jsonb;
-- begin
--   if v_cnpj is null then return jsonb_build_object('r','no'); end if;
--   select dados into d from estado where cnpj = v_cnpj;
--   return jsonb_build_object('r','ok',
--     'nome', (select nome from clientes where cnpj = v_cnpj),
--     'cats', coalesce(d->'est'->'cats','[]'::jsonb),
--     'it', (select coalesce(jsonb_agg(jsonb_build_object('id',x->>'id','n',x->>'n','cat',x->>'cat','u',x->>'u')),'[]'::jsonb)
--            from jsonb_array_elements(coalesce(d->'est'->'it','[]'::jsonb)) x),
--     'pend', (select count(*) from inv_envios where cnpj = v_cnpj and aplicado_em is null));
-- end $function$;
