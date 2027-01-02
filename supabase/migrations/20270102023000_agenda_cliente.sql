-- O compromisso que o consultor marca no calendário com um cliente aparece na plataforma desse cliente (02/01/2027, pedido do Ademar).
-- O cliente só recebe o que é dele, e só dia, hora, local, link e se é online. Título, anotações, categoria e o resto da agenda não saem daqui.
create or replace function public.agenda_cliente(p_cnpj text default null) returns jsonb
language plpgsql stable security definer set search_path to '' as $$
declare alvo text := case when public.eh_consultor() then p_cnpj else public.cnpj_membro() end;
begin
  if alvo is null then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'd', e->>'d', 'd2', e->>'d2', 'h', e->>'h', 'h2', e->>'h2', 'ad', coalesce(e->'ad', 'false'::jsonb), 'rep', e->'rep', 'ex', e->'ex',
      'loc', e->>'loc', 'link', e->>'link',
      'on', coalesce(e->>'link', '') <> '' or concat_ws(' ', e->>'t', e->>'loc', e->>'obs') ilike '%online%') order by e->>'d', e->>'h')
    from (select i.dados e from public.cal_itens i
      join public.perfis p on p.user_id = i.dono and p.papel = 'consultor' and coalesce(p.ativo, true)
      where i.tipo = 'ev' and i.apagado_em is null and i.dados->>'cli' = alvo and coalesce(i.dados->>'nv', '') <> '1'
        and (jsonb_typeof(i.dados->'rep') = 'object' or coalesce(i.dados->>'d2', i.dados->>'d') >= to_char(now() at time zone 'America/Fortaleza' - interval '1 day', 'YYYY-MM-DD'))
      limit 500) x), '[]'::jsonb);
end $$;
revoke all on function public.agenda_cliente(text) from public, anon;
grant execute on function public.agenda_cliente(text) to authenticated;
create index if not exists cal_itens_cli on public.cal_itens ((dados->>'cli')) where tipo = 'ev' and apagado_em is null;
