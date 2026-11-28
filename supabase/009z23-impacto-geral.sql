-- 009z23 (28/11/2026, defeito real visto pelo usuário): com uma cidade escolhida na aba Entregadores, o "Impacto no SLA
-- geral" saía igual ao "da cidade", porque o total geral também era filtrado pela cidade. Agora o geral usa os pedidos
-- de todas as cidades da Regras de equipe no mesmo período. Pode rodar de novo.

create or replace function public.monitor_entregadores(p_dias integer default 30, p_cidade text default null, p_busca text default null,
  p_min integer default 30, p_modo text default 'pesa', p_limite integer default 10)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare ate date; de date; lim integer;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  select max(dia) into ate from public.pedidos_resumo_entregador where (p_cidade is null or cidade = p_cidade) and public.cidade_monitorada(cidade);
  select analise_atraso_min into lim from public.parametros_pedidos where unico;
  if ate is null then
    return jsonb_build_object('vazio', true, 'cidades', coalesce((select jsonb_agg(distinct cidade order by cidade) from public.pedidos_resumo_entregador where public.cidade_monitorada(cidade)), '[]'));
  end if;
  de := ate - greatest(1, least(coalesce(p_dias, 30), 120)) + 1;
  return (with r as (select * from public.pedidos_resumo_entregador where dia between de and ate and (p_cidade is null or cidade = p_cidade)
                        and public.cidade_monitorada(cidade)),
    cid as (select cidade, sum(pedidos) pedidos, sum(atraso) atraso, sum(at_entregador) at_ent,
                   sum(soma_total) / nullif(sum(n_total), 0) tempo
              from r group by 1),
    tot as (select sum(pedidos) pedidos, sum(atraso) atraso, sum(at_ent) at_ent from cid),
    -- 009z23: o impacto "no SLA geral" é sempre contra os pedidos de todas as cidades, mesmo com uma cidade escolhida
    geral as (select sum(pedidos) pedidos from public.pedidos_resumo_entregador
               where dia between de and ate and public.cidade_monitorada(cidade)),
    e as (select r.chave, r.cidade, max(r.entregador_id) id, max(r.nome) nome, sum(r.pedidos) pedidos, sum(r.atraso) atraso,
                 sum(r.at_entregador) at_ent, sum(r.soma_total) / nullif(sum(r.n_total), 0) tempo
            from r group by 1, 2),
    x as (select e.*, c.tempo tempo_cidade,
                 case when coalesce(p_modo, 'pesa') = 'ajuda'
                      then (e.pedidos * c.atraso::numeric / nullif(c.pedidos, 0) - e.atraso)
                      else e.at_ent::numeric end ganho,
                 c.pedidos pedidos_cidade
            from e join cid c using (cidade)
           where e.pedidos >= coalesce(p_min, 0)
             and (p_busca is null or e.id ilike '%' || p_busca || '%' or e.nome ilike '%' || p_busca || '%')),
    y as (select x.* from x where x.ganho > 0)
    select jsonb_build_object(
      'de', de, 'ate', ate, 'limite', lim,
      'cidades', (select jsonb_agg(distinct cidade order by cidade) from public.pedidos_resumo_entregador where public.cidade_monitorada(cidade)),
      'pedidos', t.pedidos, 'atraso', t.atraso, 'at_entregador', t.at_ent,
      'sla', round(100 - t.atraso::numeric * 100 / nullif(t.pedidos, 0), 1),
      'n_cidades', (select count(*) from cid),
      'entregadores', (select count(*) from y),
      'lista', coalesce((select jsonb_agg(jsonb_build_object('chave', y.chave, 'id', y.id, 'nome', y.nome, 'cidade', y.cidade,
                 'pedidos', y.pedidos, 'atraso', y.atraso, 'at_entregador', y.at_ent,
                 'pct', round(y.atraso::numeric * 100 / nullif(y.pedidos, 0), 1),
                 'tempo', round(y.tempo, 1), 'dif', round(y.tempo - y.tempo_cidade, 1),
                 'impacto_geral', round(y.ganho * 100 / nullif((select pedidos from geral), 0), 2),
                 'impacto_cidade', round(y.ganho * 100 / nullif(y.pedidos_cidade, 0), 2)) order by y.ganho desc, y.nome)
          from (select * from y order by ganho desc, nome limit greatest(1, least(coalesce(p_limite, 10), 500))) y), '[]'))
    from tot t);
end $$;

grant execute on function public.monitor_entregadores(integer, text, text, integer, text, integer) to authenticated;
