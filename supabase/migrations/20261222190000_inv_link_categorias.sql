-- 22/12, pedido do Ademar: escolher as categorias que entram no inventário.
-- O link do inventário deixa de mandar os itens das categorias que o dono tirou (estado.dados->est->inv->fora)
-- e manda os nomes delas em "fora", para a tela avisar que são contadas à parte.
-- Sem nada em "fora", a resposta é igual à de antes. Não muda nenhum dado.
-- Para desfazer: rodar a versão de 20261217070000_inv_link_embalagens.sql.
create or replace function public.inv_link_info(p_l text)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare v_cnpj text := public.inv_link_ok(p_l); d jsonb; f jsonb;
begin
  if v_cnpj is null then return jsonb_build_object('r','no'); end if;
  select dados into d from estado where cnpj = v_cnpj;
  f := case when jsonb_typeof(d->'est'->'inv'->'fora') = 'array' then d->'est'->'inv'->'fora' else '[]'::jsonb end;
  return jsonb_build_object('r','ok',
    'nome', (select nome from clientes where cnpj = v_cnpj),
    'cats', coalesce(d->'est'->'cats','[]'::jsonb),
    'fora', (select coalesce(jsonb_agg(k),'[]'::jsonb) from jsonb_array_elements_text(f) k
             where exists (select 1 from jsonb_array_elements(coalesce(d->'est'->'it','[]'::jsonb)) x where x->>'cat' = k)),
    'it', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',x->>'id','n',x->>'n','cat',x->>'cat','u',x->>'u',
             'uc',x->>'uc','cf',x->'cf','uf',x->>'uf','fu',x->'fu'))),'[]'::jsonb)
           from jsonb_array_elements(coalesce(d->'est'->'it','[]'::jsonb)) x
           where not (f ? coalesce(x->>'cat',''))),
    'pend', (select count(*) from inv_envios where cnpj = v_cnpj and aplicado_em is null));
end $function$;
