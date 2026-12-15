-- 0.8.3 (15/12/2026, pedido do usuário): "Começaram a rodar" mostra o SLA de cada entregador
-- (entregas em até 30 min do chamado, sobre as entregas dele na cidade, o mesmo período de "entregas").
-- Só acrescenta o campo `sla` em entregadores_do_dia().comecaram, via pg_get_functiondef. Pode rodar de novo.
do $$
declare d text := pg_get_functiondef('public.entregadores_do_dia(text,date)'::regprocedure); n text;
begin
  if position('''sla'', a.sla) order by a.primeira' in d) > 0 then return; end if;
  if (select count(*) from regexp_matches(d, '''entregas'', a\.entregas\) order by a\.primeira', 'g')) <> 1
     or (select count(*) from regexp_matches(d, 'and e\.cidade = p_cidade\) entregas', 'g')) <> 1 then
    raise exception 'entregadores_do_dia: não achei o trecho de Começaram a rodar';
  end if;
  n := replace(d, '''entregas'', a.entregas) order by a.primeira', '''entregas'', a.entregas, ''sla'', a.sla) order by a.primeira');
  n := replace(n, 'and e.cidade = p_cidade) entregas',
    'and e.cidade = p_cidade) entregas,
                               (select round(100 - 100.0 * sum(e.atraso) / nullif(sum(e.pedidos), 0), 1) from public.pedidos_resumo_entregador e where lower(e.entregador_id) = lower(c.id_app) and e.cidade = p_cidade) sla');
  execute n;
end $$;
