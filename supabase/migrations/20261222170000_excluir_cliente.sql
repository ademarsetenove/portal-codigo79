-- Excluir cliente na área do consultor (pedido do Ademar, 22/12/2026).
-- Nada é apagado: o cliente sai das listas, o dono, os sócios e os gerentes deixam de entrar, e param as
-- integrações e os avisos de WhatsApp. O que foi desligado fica anotado em "dados", para voltar igual.
create table if not exists public.clientes_excluidos (
  cnpj text primary key references public.clientes(cnpj) on delete cascade,
  excluido_em timestamptz not null default now(),
  dados jsonb not null default '{}'::jsonb
);
alter table public.clientes_excluidos enable row level security;
revoke all on public.clientes_excluidos from anon, authenticated;

create or replace function public.consultor_cliente_excluir(p_cnpj text)
returns void language plpgsql security definer set search_path to '' as $$
declare d jsonb;
begin
  if not public.eh_cons_principal() then raise exception 'sem acesso'; end if;
  if p_cnpj = '59139633000128' then raise exception 'conta principal'; end if;
  perform 1 from public.clientes where cnpj = p_cnpj for update;
  if not found then raise exception 'cliente'; end if;
  if exists (select 1 from public.clientes_excluidos where cnpj = p_cnpj) then return; end if;
  d := jsonb_build_object(
    'perfis',   (select coalesce(jsonb_agg(user_id), '[]') from public.perfis where cnpj = p_cnpj and papel in ('dono','gerente') and ativo),
    'convites', (select coalesce(jsonb_agg(id), '[]') from public.convites where cnpj = p_cnpj and usado_em is null),
    'cw',       (select coalesce(jsonb_agg(id), '[]') from public.cw_lojas where cnpj = p_cnpj and ativo),
    'wa',       (select coalesce(jsonb_agg(id), '[]') from public.wa_contatos where cnpj = p_cnpj and recusa_em is null),
    'agz',      exists (select 1 from public.agz_conta where cnpj = p_cnpj and ativo),
    'esocial',  exists (select 1 from public.esocial_sync where cnpj = p_cnpj and ligado));
  insert into public.clientes_excluidos(cnpj, dados) values (p_cnpj, d);
  update public.perfis set ativo = false where cnpj = p_cnpj and papel in ('dono','gerente') and ativo;
  update public.convites set usado_em = now() where cnpj = p_cnpj and usado_em is null;
  update public.cw_lojas set ativo = false where cnpj = p_cnpj and ativo;
  update public.wa_contatos set recusa_em = now() where cnpj = p_cnpj and recusa_em is null;
  update public.agz_conta set ativo = false where cnpj = p_cnpj and ativo;
  update public.esocial_sync set ligado = false where cnpj = p_cnpj and ligado;
end $$;

create or replace function public.consultor_cliente_restaurar(p_cnpj text)
returns void language plpgsql security definer set search_path to '' as $$
declare d jsonb;
begin
  -- a equipe do consultor também libera acesso, e liberar de novo um excluído passa por aqui
  if not (public.eh_consultor() or public.eh_cons_principal()) then raise exception 'sem acesso'; end if;
  delete from public.clientes_excluidos where cnpj = p_cnpj returning dados into d;
  if d is null then return; end if;
  update public.perfis set ativo = true where cnpj = p_cnpj and d->'perfis' ? user_id::text;
  update public.convites set usado_em = null where cnpj = p_cnpj and d->'convites' @> to_jsonb(id);
  update public.cw_lojas set ativo = true where cnpj = p_cnpj and d->'cw' ? id::text;
  update public.wa_contatos set recusa_em = null where cnpj = p_cnpj and d->'wa' ? id::text;
  if (d->>'agz')::boolean then update public.agz_conta set ativo = true where cnpj = p_cnpj; end if;
  if (d->>'esocial')::boolean then update public.esocial_sync set ligado = true where cnpj = p_cnpj; end if;
end $$;

create or replace function public.consultor_clientes_excluidos()
returns table(cnpj text, nome text, excluido_em timestamptz)
language plpgsql security definer set search_path to '' as $$
begin
  if not public.eh_consultor() then raise exception 'sem acesso'; end if;
  return query select c.cnpj, c.nome, x.excluido_em from public.clientes_excluidos x join public.clientes c on c.cnpj = x.cnpj order by x.excluido_em desc;
end $$;

revoke all on function public.consultor_cliente_excluir(text), public.consultor_cliente_restaurar(text), public.consultor_clientes_excluidos() from public, anon;
grant execute on function public.consultor_cliente_excluir(text), public.consultor_cliente_restaurar(text), public.consultor_clientes_excluidos() to authenticated;

-- A lista do consultor deixa de trazer os excluídos.
create or replace function public.consultor_clientes()
returns table(cnpj text, nome text, dono text, cidade text, uf text, telefone text, criado_em timestamptz, com_acesso boolean, socios integer)
language plpgsql security definer set search_path to '' as $$
begin
  if not public.eh_consultor() then raise exception 'sem acesso'; end if;
  return query select c.cnpj,c.nome,c.dono,c.cidade,c.uf,c.telefone,c.criado_em,
    exists(select 1 from public.perfis p where p.cnpj=c.cnpj and p.papel='dono' and p.ativo),
    (select count(*)::int from public.perfis p where p.cnpj=c.cnpj and p.papel='dono' and p.ativo)
    from public.clientes c
    where not exists (select 1 from public.clientes_excluidos x where x.cnpj=c.cnpj)
    order by c.nome;
end $$;

-- Liberar de novo o mesmo CNPJ traz o cliente de volta, com o que ele já tinha.
create or replace function public.liberar_acesso(p_id bigint)
returns json language plpgsql security definer set search_path to '' as $$
declare r public.pedidos_acesso; cod text;
begin
  if not public.eh_consultor() then raise exception 'sem acesso'; end if;
  select * into r from public.pedidos_acesso where id=p_id and status='pendente';
  if not found then raise exception 'pedido'; end if;
  insert into public.clientes(cnpj,nome,dono,cidade,uf,razao_social,telefone,email,instagram,segmento)
    values (r.cnpj,r.nome,r.dono,r.cidade,r.uf,r.razao_social,r.whatsapp,r.email,r.instagram,r.segmento)
    on conflict (cnpj) do update set dono=coalesce(public.clientes.dono,excluded.dono), telefone=coalesce(public.clientes.telefone,excluded.telefone);
  perform public.consultor_cliente_restaurar(r.cnpj);
  cod := public.codigo_dono(r.cnpj);
  update public.pedidos_acesso set status='liberado', decidido_em=now() where id=p_id;
  return json_build_object('codigo',cod,'cnpj',r.cnpj,'nome',r.nome,'dono',r.dono,'whatsapp',r.whatsapp);
end $$;
