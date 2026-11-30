-- 009z31 "Dias do horário" (30/11/2026, pedido do usuário)
-- Na aba Cidade do Monitoramento, cada quadrado do mapa "Quando acontece" soma todos os dias daquele dia da semana
-- no período (ex.: os 4 ou 5 domingos, das 18h às 18h59). Ao clicar no quadrado, o painel do lado mostra cada dia
-- que entrou na soma, com entregas, atrasos e cancelados, para achar o pior.
-- Só função nova (chamada só no clique, só a cidade e aquele dia da semana × hora). Pode rodar de novo.

create or replace function public.monitor_cidade_dias(p_cidade text, p_de date, p_ate date, p_dow integer, p_hora integer)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare lim integer;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if p_cidade is null or p_cidade not in (select c.nome from public.cidades c) then return '[]'::jsonb; end if;
  select analise_atraso_min into lim from public.parametros_pedidos where unico;
  return coalesce((select jsonb_agg(jsonb_build_object('dia', d.dia, 'pedidos', coalesce(r.pedidos, 0), 'atraso', coalesce(r.atraso, 0),
                     'cancelados', coalesce(c.canc, 0)) order by d.dia)
    from (select g::date dia from generate_series(p_de, p_ate, '1 day') g where extract(dow from g)::int = p_dow) d
    left join (select dia, sum(pedidos) pedidos, sum(atraso) atraso from public.pedidos_resumo
                where cidade = p_cidade and dia between p_de and p_ate and hora = p_hora and atraso_min = lim group by dia) r on r.dia = d.dia
    left join (select dia, sum(n) canc from public.pedidos_resumo_cancel
                where cidade = p_cidade and dia between p_de and p_ate and hora = p_hora group by dia) c on c.dia = d.dia
   where r.dia is not null or c.dia is not null), '[]'::jsonb);
end $$;

grant execute on function public.monitor_cidade_dias(text, date, date, integer, integer) to authenticated;
