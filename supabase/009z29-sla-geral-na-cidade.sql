-- 009z29 "SLA geral na Cidade" (30/11/2026, pedido do usuário)
-- monitor_cidade_causas (corpo inteiro) devolve também pedidos_geral (entregas de todas as cidades da Regras de equipe
-- no mesmo período) e, em cada motivo, impacto_geral = atrasos do motivo / entregas de todas as cidades × 100.
-- O site mostra o impacto no SLA da cidade e no geral, no horário escolhido do mapa e nos maiores motivos.
-- Pode rodar de novo.

create or replace function public.monitor_cidade_causas(p_cidade text, p_de date, p_ate date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare lim integer;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if p_cidade is null or p_cidade not in (select c.nome from public.cidades c) then
    return jsonb_build_object('pedidos', 0, 'pedidos_geral', 0, 'causas', '[]'::jsonb, 'etapas', '[]'::jsonb, 'celulas', '[]'::jsonb);
  end if;
  select analise_atraso_min into lim from public.parametros_pedidos where unico;
  return (with
    r as (select extract(dow from dia)::int dow, hora, pedidos, atraso, at_entregador, at_loja, at_aceite, at_rota, at_outras
            from public.pedidos_resumo where cidade = p_cidade and dia between p_de and p_ate and atraso_min = lim),
    t as (select sum(pedidos) pedidos, sum(atraso) atraso, sum(at_entregador) entregador, sum(at_loja) loja, sum(at_aceite) aceite,
                 sum(at_rota) rota, sum(at_outras) outras from r),
    rc as (select extract(dow from dia)::int dow, hora, etapa, n from public.pedidos_resumo_cancel
            where cidade = p_cidade and dia between p_de and p_ate),
    tc as (select sum(n) canc from rc),
    -- entregas de todas as cidades da Regras de equipe no mesmo período (impacto no SLA geral)
    g as (select sum(pedidos) pedidos from public.pedidos_resumo
           where dia between p_de and p_ate and atraso_min = lim and cidade in (select c.nome from public.cidades c)),
    -- motivo de atraso mais comum por dia da semana × hora
    ca as (select distinct on (dow, hora) dow, hora, k causa, n n_causa
             from (select dow, hora, k, sum(n) n from r,
                     lateral (values ('entregador', at_entregador), ('loja', at_loja), ('aceite', at_aceite), ('rota', at_rota), ('outras', at_outras)) v(k, n)
                    group by 1, 2, 3) z
            where n > 0 order by dow, hora, n desc, k),
    ce as (select distinct on (dow, hora) dow, hora, etapa, n n_etapa
             from (select dow, hora, etapa, sum(n) n from rc group by 1, 2, 3) z
            where n > 0 order by dow, hora, n desc, etapa)
    select jsonb_build_object('pedidos', coalesce(t.pedidos, 0), 'atraso', coalesce(t.atraso, 0), 'cancelados', coalesce(tc.canc, 0),
      'pedidos_geral', coalesce(g.pedidos, 0),
      'causas', coalesce((select jsonb_agg(jsonb_build_object('causa', k, 'n', n,
                            'impacto', round(n * 100.0 / nullif(t.pedidos, 0), 2),
                            'impacto_geral', round(n * 100.0 / nullif(g.pedidos, 0), 2),
                            'pct', round(n * 100.0 / nullif(t.atraso, 0), 1)) order by n desc, k)
                           from (values ('entregador', t.entregador), ('loja', t.loja), ('aceite', t.aceite),
                                        ('rota', t.rota), ('outras', t.outras)) v(k, n)
                          where n > 0), '[]'::jsonb),
      'etapas', coalesce((select jsonb_agg(jsonb_build_object('etapa', etapa, 'n', n,
                            'pct', round(n * 100.0 / nullif(tc.canc, 0), 1)) order by n desc, etapa)
                           from (select etapa, sum(n) n from rc group by 1) z where n > 0), '[]'::jsonb),
      'celulas', coalesce((select jsonb_agg(jsonb_build_object('dow', coalesce(ca.dow, ce.dow), 'hora', coalesce(ca.hora, ce.hora),
                            'causa', ca.causa, 'n_causa', ca.n_causa, 'etapa', ce.etapa, 'n_etapa', ce.n_etapa))
                           from ca full join ce on ce.dow = ca.dow and ce.hora = ca.hora), '[]'::jsonb))
      from t, tc, g);
end $$;

grant execute on function public.monitor_cidade_causas(text, date, date) to authenticated;
