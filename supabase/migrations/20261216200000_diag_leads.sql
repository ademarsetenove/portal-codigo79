-- Novos leads (pedido do Ademar, 16/12): quem chama no WhatsApp com a palavra CONTROLE recebe o link público #diagnostico.
-- O formulário (sem login) grava só pela RPC diag_enviar (anon pode inserir, nunca ler). O consultor lê, edita o status e apaga.
create table if not exists public.diag_leads (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(nome) between 2 and 80),
  whats text not null check (whats ~ '^55[0-9]{10,11}$'),
  cidade text not null check (length(cidade) between 2 and 80),
  tipo text not null check (tipo in ('burgueria','pizzaria','restaurante','outro')),
  tipo_outro text not null default '' check (length(tipo_outro) <= 60),
  fat text not null check (fat in ('ate60','60a100','100a150','150mais')),
  func text not null check (func in ('1a5','6a10','11a20','21a40','40mais')),
  dor text not null check (dor in ('cmv','equipe','caixa','delivery')),
  escala text not null check (escala in ('6x1','5x2','12x36','outro')),
  escala_outro text not null default '' check (length(escala_outro) <= 60),
  tentou text not null default '' check (length(tentou) <= 1500),
  st text not null default 'novo' check (st in ('novo','diag','conversa','fechado','sem')),
  nota text not null default '' check (length(nota) <= 2000),
  origem text not null default '' check (length(origem) <= 60),
  ip_h text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists diag_leads_criado on public.diag_leads (criado_em desc);
create index if not exists diag_leads_ip on public.diag_leads (ip_h, criado_em desc);
alter table public.diag_leads enable row level security;
revoke all on public.diag_leads from anon;
create policy diag_leads_consultor on public.diag_leads for all to authenticated
  using (public.eh_consultor()) with check (public.eh_consultor());

-- Envio público: valida tudo no servidor e limita abuso (5 por aparelho/rede por hora, 300 por hora no total).
create or replace function public.diag_enviar(p jsonb) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare
  ip text := split_part(coalesce((nullif(current_setting('request.headers', true), '')::json)->>'x-forwarded-for', ''), ',', 1);
  h text := encode(extensions.digest(coalesce(ip, '') || ':c79diag', 'sha256'), 'hex');
  w text := regexp_replace(coalesce(p->>'whats', ''), '\D', '', 'g');
begin
  if jsonb_typeof(p) <> 'object' or pg_column_size(p) > 8000 then return jsonb_build_object('r', 'inv'); end if;
  if length(w) in (10, 11) then w := '55' || w; end if;
  if (select count(*) from public.diag_leads where ip_h = h and criado_em > now() - interval '1 hour') >= 5
     or (select count(*) from public.diag_leads where criado_em > now() - interval '1 hour') >= 300 then
    return jsonb_build_object('r', 'bloq');
  end if;
  -- mesmo WhatsApp em menos de 10 min: atualiza em vez de duplicar (a pessoa tocou duas vezes ou corrigiu algo)
  update public.diag_leads set nome = btrim(p->>'nome'), cidade = btrim(p->>'cidade'), tipo = p->>'tipo', tipo_outro = left(btrim(coalesce(p->>'tipo_outro', '')), 60),
    fat = p->>'fat', func = p->>'func', dor = p->>'dor', escala = p->>'escala', escala_outro = left(btrim(coalesce(p->>'escala_outro', '')), 60),
    tentou = left(btrim(coalesce(p->>'tentou', '')), 1500), atualizado_em = now()
  where whats = w and criado_em > now() - interval '10 minutes';
  if found then return jsonb_build_object('r', 'ok'); end if;
  insert into public.diag_leads (nome, whats, cidade, tipo, tipo_outro, fat, func, dor, escala, escala_outro, tentou, origem, ip_h)
  values (btrim(p->>'nome'), w, btrim(p->>'cidade'), p->>'tipo', left(btrim(coalesce(p->>'tipo_outro', '')), 60), p->>'fat', p->>'func', p->>'dor',
    p->>'escala', left(btrim(coalesce(p->>'escala_outro', '')), 60), left(btrim(coalesce(p->>'tentou', '')), 1500), left(coalesce(p->>'origem', ''), 60), h);
  return jsonb_build_object('r', 'ok');
exception when check_violation or not_null_violation then
  return jsonb_build_object('r', 'inv');
end $$;
revoke execute on function public.diag_enviar(jsonb) from public;
grant execute on function public.diag_enviar(jsonb) to anon, authenticated;
