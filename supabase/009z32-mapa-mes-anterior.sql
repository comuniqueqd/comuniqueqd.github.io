-- 009z32 "Mapa contra o mês anterior" (30/11/2026, pedido do usuário)
-- Na aba Cidade do Monitoramento, cada quadrado do mapa "Quando acontece" ganha uma seta quando ficou melhor ou pior
-- que o mesmo dia da semana × hora no mesmo período do mês anterior (o período inteiro voltado um mês, como o
-- "mesmo dia do mês passado" do Calendário). Esta função devolve o mapa desse período anterior.
-- Só função nova; pode rodar de novo.

create or replace function public.monitor_cidade_mapa_mes(p_cidade text, p_de date, p_ate date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare lim integer; cde date; cate date;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if p_cidade is null or p_cidade not in (select c.nome from public.cidades c) or p_de is null or p_ate is null then
    return jsonb_build_object('mapa', '[]'::jsonb);
  end if;
  select analise_atraso_min into lim from public.parametros_pedidos where unico;
  cde := (p_de - interval '1 month')::date;
  cate := (p_ate - interval '1 month')::date;
  return jsonb_build_object('de', cde, 'ate', cate, 'mapa', coalesce((with
    m as (select extract(dow from dia)::int dow, hora, sum(pedidos) pedidos, sum(atraso) atraso
            from public.pedidos_resumo where cidade = p_cidade and dia between cde and cate and atraso_min = lim group by 1, 2),
    mc as (select extract(dow from dia)::int dow, hora, sum(n) canc
             from public.pedidos_resumo_cancel where cidade = p_cidade and dia between cde and cate group by 1, 2)
    select jsonb_agg(jsonb_build_object('dow', coalesce(m.dow, mc.dow), 'hora', coalesce(m.hora, mc.hora),
             'pedidos', coalesce(m.pedidos, 0), 'atraso', coalesce(m.atraso, 0), 'cancelados', coalesce(mc.canc, 0)))
      from m full join mc using (dow, hora)), '[]'::jsonb));
end $$;

grant execute on function public.monitor_cidade_mapa_mes(text, date, date) to authenticated;
