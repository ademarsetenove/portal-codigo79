-- Escolha por cliente (21/12): clientes.lib pode ser {"m":[...]} com tudo o que aquele cliente usa.
-- O login da equipe (gerente/colaborador) pergunta antes de entrar se o consultor liberou a equipe para aquele CNPJ.
-- Devolve true/false quando o cliente tem escolha própria; null quando segue o geral (portal_cfg 'abertos').
create or replace function public.equipe_liberada(p_cnpj text)
returns boolean language sql stable security definer set search_path to '' as $$
  select case when jsonb_typeof(c.lib) = 'object' and jsonb_typeof(c.lib->'m') = 'array'
              then (c.lib->'m') ? 'equipe' else null end
  from public.clientes c where c.cnpj = regexp_replace(coalesce(p_cnpj,''), '\D', '', 'g')
$$;
revoke all on function public.equipe_liberada(text) from public;
grant execute on function public.equipe_liberada(text) to anon, authenticated;
