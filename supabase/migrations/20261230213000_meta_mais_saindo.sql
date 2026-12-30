-- meta_extras ganha 'mais': os 3 itens que mais estão saindo hoje, para o painel /meta.
-- Conta delivery próprio e mesas, inclusive as ainda abertas; sem iFood e sem cancelados. O resto da função não muda.
do $do$
declare
  def text := pg_get_functiondef('public.meta_extras()'::regprocedure);
  novo text;
begin
  novo := replace(def, $a$  select json_build_object(
    'burgers', ($a$, $b$  select json_build_object(
    'mais', (select coalesce(json_agg(json_build_object('n', n, 'q', q) order by q desc, n), '[]'::json) from (
      select replace(replace(split_part(n, ' | ', 1), ' (burger individual)', ''), 'COMBO PRONTO', 'Combo pronto') as n, sum(q) as q
      from (
        select n, q from it where criado_em >= (select ini from dia)
        union all
        select i->>'nm', (i->>'q')::numeric
        from public.kds_pedido k cross join lateral jsonb_array_elements(k.dados->'its') i
        where k.loja = 'l1' and k.dados->>'tipo' = 'mesa' and k.criado_em >= (select ini from dia) and k.status <> 'canceled'
          and not exists (select 1 from public.vendas x where x.cnpj = '59139633000128' and x.pedido_id = k.cw_id)
      ) s group by 1 having sum(q) > 0 order by 2 desc, 1 limit 3
    ) t),
    'burgers', ($b$);
  if novo = def then raise exception 'meta_extras mudou: ajuste esta migração'; end if;
  execute novo;
end $do$;
