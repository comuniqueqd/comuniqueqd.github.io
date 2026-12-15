-- =====================================================================
-- 0.8.0 "Semana de segunda" (pedido do usuário, 15/12/2026)
-- Em todas as telas a semana vai de segunda a domingo (antes: terça a segunda nas análises, metas e parceiros;
-- domingo a sábado no planejamento do Calendário). A apresentação de resultados da reunião de terça continua
-- puxando os dados de terça a segunda direto do Tableau (fora do Comunique).
-- "Ativos nesta semana": quando a semana atual ainda não tem entregas (os dados chegam com 1 dia de atraso),
-- mostra a última semana com dados.
-- Pode rodar de novo.
-- =====================================================================

-- 1. as duas funções de semana passam a começar na segunda (isodow: segunda = 1 ... domingo = 7)
create or replace function public.inicio_semana(p_data date)
returns date language sql immutable as $$
  select p_data - (extract(isodow from p_data)::integer - 1)
$$;

create or replace function public.semana_de(d date)
returns date language sql immutable as $$
  select d - (extract(isodow from d)::integer - 1)
$$;

-- 2. o que já estava gravado com a semana de domingo
-- citação feita na visão da semana: o dia era o domingo do início; vira a segunda seguinte
update public.planejamento_citados set dia = dia + 1 where da_semana and extract(isodow from dia) = 7;
update public.planejamento_citados set semana = public.semana_de(dia) where semana is distinct from public.semana_de(dia);
update public.planejamento_semana set semana = semana + 1 where extract(isodow from semana) = 7;

-- 3. "Ativos nesta semana": semana sem entregas ainda = a última semana com dados
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public.entregadores_do_dia(text,date)'::regprocedure);
  if position('0.8.0: semana sem dados' in d) > 0 then return; end if;
  n := regexp_replace(d,
    '(ult := \(select max\(dia\) from public\.pedidos_resumo_entregador where cidade = p_cidade\);)',
    E'\\1\n  -- 0.8.0: semana sem dados ainda (chegam com 1 dia de atraso) = a última semana com dados\n  if ult is not null and ult < ini_sem then ini_sem := public.inicio_semana(ult); end if;');
  if n = d then raise exception '0.8.0: não achei onde ajustar entregadores_do_dia'; end if;
  execute n;
end $$;

-- 4. "Começaram a rodar" (pedido do usuário): fica quem fez a 1ª entrega há até 20 dias e sai ao completar 20 dias;
-- vale para quem foi aprovado nos últimos 60 dias (os resumos guardam 70 dias, então a 1ª entrega é a de verdade)
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public.entregadores_do_dia(text,date)'::regprocedure);
  if position('0.8.0: 1ª entrega há até 20 dias' in d) > 0 then return; end if;
  n := regexp_replace(d,
    'having min\(ev\.em\)::date > hoje - 30\) a\s+where a\.primeira >= ini_sem\)',
    E'having min(ev.em)::date > hoje - 60) a\n                 where a.primeira > hoje - 20 /* 0.8.0: 1ª entrega há até 20 dias */)');
  if n = d then raise exception '0.8.0: não achei o trecho de Começaram a rodar'; end if;
  execute n;
end $$;

notify pgrst, 'reload schema';
