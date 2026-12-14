-- Parceiros (marcas que patrocinam o Ademar): pedidos de campanha pelo link público #marca/<tk>.
-- O cadastro das marcas fica em consultor_dados (k='cons') -> par -> lista; o token tk de cada marca libera o link.
-- Aplicada pelo MCP do Supabase em 14/12/2026 (migração parceiros_demandas).
create table if not exists public.parceiro_demandas(
  id uuid primary key default gen_random_uuid(), tk text not null, pid text not null, titulo text not null,
  briefing text not null default '', formato text not null default '', prazo date, links text not null default '',
  quem text not null default '',
  st text not null default 'nova' check (st in ('nova','fazendo','aprovar','ajuste','aprovado','feito')),
  post text not null default '', nota text not null default '', resp text not null default '',
  criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now());
-- RLS: só o consultor (eh_consultor) lê e escreve direto. A marca usa as RPCs parceiro_link,
-- parceiro_demanda_nova (até 20 por dia) e parceiro_demanda_resp (aprovar, pedir ajuste, cancelar pedido novo).
