-- 18/12: o gerente também aplica o que chega pelos links (recebimento, inventário, cadastro de fornecedor),
-- para não depender do dono abrir o portal. A linha é "pega" com update ... where aplicado_em is null, então entra uma vez só.
create policy rec_env_sel_membro on public.rec_envios for select using (cnpj = (select public.cnpj_membro()));
create policy rec_env_upd_membro on public.rec_envios for update using (cnpj = (select public.cnpj_membro())) with check (cnpj = (select public.cnpj_membro()));
create policy inv_env_sel_membro on public.inv_envios for select using (cnpj = (select public.cnpj_membro()));
create policy inv_env_upd_membro on public.inv_envios for update using (cnpj = (select public.cnpj_membro())) with check (cnpj = (select public.cnpj_membro()));
create policy forn_cad_sel_membro on public.forn_cad for select using (cnpj = (select public.cnpj_membro()));
create policy forn_cad_upd_membro on public.forn_cad for update using (cnpj = (select public.cnpj_membro())) with check (cnpj = (select public.cnpj_membro()));
