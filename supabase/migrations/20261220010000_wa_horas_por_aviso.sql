-- 20/12 (pedido do Ademar): o dono escolhe o horário de cada aviso, por pessoa.
-- horas = {"contagem": 7, "zerados": 17}; sem valor, vale a coluna hora.
alter table public.wa_contatos add column if not exists horas jsonb not null default '{}'::jsonb;
alter table public.wa_contatos add constraint wa_contatos_horas_obj check (jsonb_typeof(horas) = 'object');
grant insert (horas), update (horas), select (horas) on public.wa_contatos to authenticated;
