-- v0.7.3 "Entregadores pelo serviço" (14/12/2026, pedido do usuário)
-- O quadro "Entregadores novos" do detalhe do dia decidia "faltam entregadores" só pela quantidade de gente
-- (ativos de antes × demanda). Agora decide pelo serviço das últimas 2 semanas, nas horas da cidade:
--   * tempo até associar até parametros_monitor.novos_assoc_alvo (1 min) e
--   * pedidos por rota até parametros_monitor.rota_alvo (1,25: pedidos não empilham num entregador só).
-- Com os dois no alvo, não faltam entregadores (mesmo com o saldo negativo). Com um deles acima, a falta vem
-- das horas que passaram do alvo: quantos entregadores ao mesmo tempo faltaram (tabela associar_referencia,
-- da v0.7.2) convertidos em entregadores ativos (ativos ÷ entregadores ao mesmo tempo, em média).
-- Cidade sem o resumo por hora continua com a conta antiga. Pode rodar de novo.

alter table public.parametros_monitor add column if not exists novos_assoc_alvo numeric not null default 1.0;

-- mesma regra de ent_suficientes, com o alvo de associar dado
create or replace function public.ent_suficientes_alvo(p_pedidos numeric, p_alvo numeric)
returns int language sql stable security definer set search_path = public as $$
  select coalesce(
    (select min(r.entregadores) from public.associar_referencia r, public.parametros_monitor pm
      where pm.unico and r.faixa = public.faixa_pedidos_hora(p_pedidos) and r.media <= p_alvo and coalesce(r.rota, 9) <= pm.rota_alvo),
    (select max(r.entregadores) + 1 from public.associar_referencia r
      where r.faixa = public.faixa_pedidos_hora(p_pedidos) and r.faixa <= 4))
$$;

create or replace function public.servico_entregadores(p_cidade text, p_ate date)
returns jsonb language plpgsql stable security definer set search_path = public as $function$
declare u date; alvo numeric; ralvo numeric; r record; ativos int;
begin
  select pm.novos_assoc_alvo, pm.rota_alvo into alvo, ralvo from public.parametros_monitor pm where pm.unico;
  u := least(coalesce(p_ate, public.hoje_brasilia()), (select max(dia) from public.pedidos_resumo_hora where cidade = p_cidade));
  if u is null then return null; end if;
  with h as (
    select hr.pedidos, hr.saidas, hr.entregadores, hr.soma_associar, hr.n_associar,
           (coalesce(hr.soma_associar / nullif(hr.n_associar, 0), 0) > alvo
             or coalesce(hr.pedidos::numeric / nullif(hr.saidas, 0), 0) > ralvo) fora
      from public.pedidos_resumo_hora hr
     where hr.cidade = p_cidade and hr.dia > u - 14 and hr.dia <= u and hr.pedidos > 0)
  select sum(pedidos) ped, sum(soma_associar) / nullif(sum(n_associar), 0) assoc,
         sum(pedidos)::numeric / nullif(sum(saidas), 0) rota,
         sum(pedidos) filter (where fora) ped_fora,
         sum(pedidos) filter (where coalesce(soma_associar / nullif(n_associar, 0), 0) > alvo) ped_assoc, count(*) filter (where fora) horas_fora, count(*) horas,
         sum(entregadores * pedidos)::numeric / nullif(sum(pedidos), 0) simult,
         sum(greatest(0, coalesce(public.ent_suficientes_alvo(pedidos, alvo), entregadores + 1) - entregadores) * pedidos) filter (where fora)
           / nullif(sum(pedidos) filter (where fora), 0) falta_simult
    into r from h;
  if coalesce(r.ped, 0) < 50 or r.assoc is null then return null; end if;
  ativos := (select count(distinct chave) from public.pedidos_resumo_entregador
              where cidade = p_cidade and dia > u - 14 and dia <= u and chave not like '?%');
  return jsonb_build_object('ate', u, 'alvo', alvo, 'rota_alvo', ralvo,
    'assoc', round(r.assoc, 2), 'rota', round(r.rota, 2),
    'pct_fora', round(100.0 * coalesce(r.ped_fora, 0) / r.ped), 'pct_assoc', round(100.0 * coalesce(r.ped_assoc, 0) / r.ped), 'horas_fora', r.horas_fora, 'horas', r.horas,
    'simult', round(r.simult, 1), 'falta_simult', round(coalesce(r.falta_simult, 0), 1), 'ativos', ativos,
    'ok', r.assoc <= alvo and coalesce(r.rota, 0) <= ralvo,
    'faltam', case when r.assoc <= alvo and coalesce(r.rota, 0) <= ralvo then 0
                   else greatest(1, ceil(coalesce(r.falta_simult, 0) * ativos / nullif(r.simult, 0)))::int end);
end $function$;

-- entregadores_do_dia: a falta vem do serviço; o quadro recebe novos.servico
do $$
declare f text;
begin
  f := pg_get_functiondef('public.entregadores_do_dia(text, date)'::regprocedure);
  if position('servico_entregadores' in f) = 0 then
    f := regexp_replace(f, 'faltam int;\s*aprov int;', 'faltam int; aprov int; serv jsonb;');
    f := regexp_replace(f, '(faltam := greatest\(0, precisa - coalesce\(a_ini, 0\)\);)',
      E'\\1\n  serv := public.servico_entregadores(p_cidade, ult);\n  if serv is not null then faltam := coalesce((serv->>''faltam'')::int, 0); end if;');
    f := replace(f, $q$'conversao', conv,$q$, $q$'conversao', conv, 'servico', serv,$q$);
    if position('serv jsonb' in f) = 0 or position('servico_entregadores' in f) = 0 or position('''servico''' in f) = 0 then
      raise exception 'v0.7.3: entregadores_do_dia mudou; confira o trecho de faltam.';
    end if;
    execute f;
  end if;
end $$;

revoke all on function public.ent_suficientes_alvo(numeric, numeric) from public, anon, authenticated;
revoke all on function public.servico_entregadores(text, date) from public, anon, authenticated;

notify pgrst, 'reload schema';
