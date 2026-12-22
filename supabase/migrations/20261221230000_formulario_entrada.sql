-- Formulário de entrada da consultoria e da mentoria (21/12): o cliente responde pelo link #entrada e o cadastro (pedido de acesso) entra no mesmo envio
create table if not exists public.formularios_entrada(
  id bigint generated always as identity primary key,
  cnpj text not null check (cnpj ~ '^[0-9]{14}$'),
  base jsonb not null,
  r jsonb not null,
  criado_em timestamptz not null default now()
);
create index if not exists formularios_entrada_cnpj on public.formularios_entrada(cnpj, criado_em desc);
alter table public.formularios_entrada enable row level security;
-- só o consultor lê; ninguém grava direto na tabela, só pela função abaixo
revoke all on public.formularios_entrada from anon, authenticated;
grant select on public.formularios_entrada to authenticated;
drop policy if exists formularios_entrada_cons on public.formularios_entrada;
create policy formularios_entrada_cons on public.formularios_entrada for select to authenticated using ((select public.eh_consultor()));

-- devolve 'ok', 'atualizado' ou 'ja_tem' (o mesmo do pedir_acesso), ou 'bloq' quando há envios demais
create or replace function public.entrada_enviar(p jsonb) returns text
language plpgsql security definer set search_path to '' as $$
declare cn text := regexp_replace(coalesce(p->'base'->>'cnpj',''),'\D','','g');
begin
  if jsonb_typeof(p->'base') is distinct from 'object' or jsonb_typeof(p->'r') is distinct from 'object' then raise exception 'inv'; end if;
  if cn !~ '^[0-9]{14}$' then raise exception 'cnpj'; end if;
  if octet_length(p::text) > 200000 then raise exception 'grande'; end if;
  if (select count(*) from public.formularios_entrada where cnpj = cn and criado_em > now() - interval '1 hour') >= 5
    or (select count(*) from public.formularios_entrada where criado_em > now() - interval '1 day') >= 300 then return 'bloq'; end if;
  insert into public.formularios_entrada(cnpj, base, r) values (cn, p->'base', p->'r');
  return public.pedir_acesso(p->'base');
end $$;
revoke execute on function public.entrada_enviar(jsonb) from public;
grant execute on function public.entrada_enviar(jsonb) to anon, authenticated;
