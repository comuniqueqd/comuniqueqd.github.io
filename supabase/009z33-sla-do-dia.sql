-- 009z33 "SLA do dia" (30/11/2026, pedido do usuário)
-- Na lista "Dias neste horário" (009z31), cada data mostra também o SLA da cidade no dia inteiro
-- (entregas em até analise_atraso_min, sobre todas as entregas do dia), além do número daquele horário.
-- monitor_cidade_dias com corpo inteiro: devolve pedidos_dia e atraso_dia em cada data. Pode rodar de novo.

create or replace function public.monitor_cidade_dias(p_cidade text, p_de date, p_ate date, p_dow integer, p_hora integer)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare lim integer;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if p_cidade is null or p_cidade not in (select c.nome from public.cidades c) then return '[]'::jsonb; end if;
  select analise_atraso_min into lim from public.parametros_pedidos where unico;
  return coalesce((select jsonb_agg(jsonb_build_object('dia', d.dia, 'pedidos', coalesce(r.pedidos, 0), 'atraso', coalesce(r.atraso, 0),
                     'cancelados', coalesce(c.canc, 0), 'pedidos_dia', coalesce(t.pedidos, 0), 'atraso_dia', coalesce(t.atraso, 0)) order by d.dia)
    from (select g::date dia from generate_series(p_de, p_ate, '1 day') g where extract(dow from g)::int = p_dow) d
    left join (select dia, sum(pedidos) pedidos, sum(atraso) atraso from public.pedidos_resumo
                where cidade = p_cidade and dia between p_de and p_ate and hora = p_hora and atraso_min = lim group by dia) r on r.dia = d.dia
    left join (select dia, sum(n) canc from public.pedidos_resumo_cancel
                where cidade = p_cidade and dia between p_de and p_ate and hora = p_hora group by dia) c on c.dia = d.dia
    -- o dia inteiro da cidade (todas as horas)
    left join (select dia, sum(pedidos) pedidos, sum(atraso) atraso from public.pedidos_resumo
                where cidade = p_cidade and dia between p_de and p_ate and extract(dow from dia)::int = p_dow and atraso_min = lim group by dia) t on t.dia = d.dia
   where r.dia is not null or c.dia is not null), '[]'::jsonb);
end $$;

grant execute on function public.monitor_cidade_dias(text, date, date, integer, integer) to authenticated;
