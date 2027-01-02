-- Login da equipe criado pelo dono, com senha provisória (02/01/2027, pedido do Ademar).
-- senha_prov_em = quando a senha provisória foi criada; vazio = a pessoa já tem a própria senha.
-- A senha em si nunca é guardada em tabela: só no login do Supabase, criptografada.
alter table public.perfis add column if not exists senha_prov_em timestamptz;

-- Com senha provisória a pessoa ainda não lê nem grava nada do restaurante: primeiro ela cria a própria senha.
create or replace function public.cnpj_membro()
returns text language sql stable security definer set search_path to '' as $$
  select cnpj from public.perfis where user_id=(select auth.uid()) and papel in ('dono','gerente') and ativo
    and (papel = 'dono' or senha_prov_em is null) limit 1 $$;

-- Situação dos logins da equipe para o dono (a regra da tabela perfis só deixa cada um ver o próprio).
create or replace function public.gerentes_situacao()
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare c text := public.cnpj_dono();
begin
  if c is null then raise exception 'sem acesso'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('n', p.socio, 'ativo', p.ativo, 'prov', p.senha_prov_em is not null,
      'cod', exists (select 1 from public.convites k where k.cnpj = c and k.papel = 'gerente' and k.socio = p.socio and k.usado_em is null)) order by p.socio)
    from public.perfis p where p.cnpj = c and p.papel = 'gerente'), '[]'::jsonb);
end $$;
revoke all on function public.gerentes_situacao() from public, anon;
grant execute on function public.gerentes_situacao() to authenticated;
