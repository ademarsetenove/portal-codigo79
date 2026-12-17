-- 17/12: mais dados de cada pedido do Cardápio Web (fechamento do dia, clientes, campanhas) e avaliações.
alter table public.vendas
  add column if not exists pagamentos jsonb,      -- [{m: forma, t: tipo, v: valor, tx: taxa}]
  add column if not exists motivo text,           -- motivo do cancelamento
  add column if not exists cli_id bigint,         -- cliente no Cardápio Web
  add column if not exists cli_nome text,
  add column if not exists cli_tel text,
  add column if not exists origem text,           -- customer_origin (campanha, link, QR etc.)
  add column if not exists entregador bigint;     -- driver_id
create index if not exists vendas_cli_idx on public.vendas (cnpj, cli_id);

create table if not exists public.cw_avaliacoes (
  cnpj text not null,
  loja text not null,
  id bigint not null,
  pedido_id bigint,
  cli_id bigint,
  nota numeric,
  comentario text,
  respostas jsonb,
  criado_em timestamptz,
  primary key (cnpj, loja, id)
);
alter table public.cw_avaliacoes enable row level security;
drop policy if exists "dono e consultor leem avaliacoes" on public.cw_avaliacoes;
create policy "dono e consultor leem avaliacoes" on public.cw_avaliacoes for select
  using ((cnpj = (select cnpj_membro())) or (select eh_consultor()));
