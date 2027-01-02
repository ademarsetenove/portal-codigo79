-- Link do ponto: devolve também os horários da escala da própria pessoa (chegada, intervalo, volta e saída).
-- Só acrescenta o campo 'eh' na resposta de ponto_app; o resto da função fica igual ao que está no banco.
do $m$
declare f text := pg_get_functiondef('public.ponto_app(jsonb)'::regprocedure);
  a text := $a$'esc', d->'dia'->'esc'->v_wk->v_id,$a$;
begin
  if position($e$'eh', d->'dia'->'eh'$e$ in f) > 0 then return; end if;
  if position(a in f) = 0 then raise exception 'ponto_app mudou: trecho da escala não encontrado'; end if;
  execute replace(f, a, a || $b$ 'eh', d->'dia'->'eh'->v_wk->v_id,$b$);
end $m$;
