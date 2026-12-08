-- 0.1.8 "Tempo de um estabelecimento" (08/12/2026, prévia aprovada pelo usuário)
-- Na tela Tarefas para hoje, um quadro para ver o tempo médio de um estabelecimento num dia escolhido,
-- com os dados do Tableau já resumidos em pedidos_resumo (dia × hora × cidade × loja).
-- Só funções novas; pode rodar de novo.

-- Estabelecimentos com pedidos nos últimos 35 dias (só as cidades da Regras de equipe); '*' ou nulo = todas
create or replace function public.lojas_estabelecimento(p_cidade text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  return (select coalesce(jsonb_agg(jsonb_build_object('loja', loja, 'cidade', cidade, 'pedidos', n) order by n desc), '[]')
    from (select loja, cidade, sum(pedidos)::int n from public.pedidos_resumo
           where dia >= current_date - 35 and loja <> 'Sem loja'
             and (coalesce(p_cidade, '*') = '*' or cidade = p_cidade)
             and cidade in (select cm_.nome from public.cidades cm_)
           group by 1, 2 having sum(pedidos) > 0 order by 3 desc limit 3000) z);
end $$;

-- O dia de um estabelecimento: tempo médio do pedido (chamado → entrega), preparo, espera na loja, associar,
-- pedidos e atrasos, hora a hora, contra o mesmo dia da semana nas 4 semanas antes e contra a cidade no dia.
-- Sem p_dia = o último dia com pedidos da loja.
create or replace function public.tempo_estabelecimento(p_cidade text, p_loja text, p_dia date default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare d date; lim integer;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if p_cidade is null or p_loja is null or p_cidade not in (select nome from public.cidades) then
    raise exception 'Escolha um estabelecimento da lista.';
  end if;
  select analise_atraso_min into lim from public.parametros_pedidos where unico;
  d := coalesce(p_dia, (select max(dia) from public.pedidos_resumo where cidade = p_cidade and loja = p_loja and pedidos > 0));
  if d is null then return jsonb_build_object('vazio', true, 'loja', p_loja, 'cidade', p_cidade); end if;
  return (with
    r as (select * from public.pedidos_resumo where cidade = p_cidade and loja = p_loja),
    dia as (select sum(pedidos) pedidos, sum(atraso) atraso,
                   sum(soma_total) / nullif(sum(n_total), 0) total, sum(soma_preparo) / nullif(sum(n_preparo), 0) preparo,
                   sum(soma_espera) / nullif(sum(n_espera), 0) espera, sum(soma_associar) / nullif(sum(n_associar), 0) associar,
                   sum(at_entregador) e, sum(at_loja) lj, sum(at_aceite) ac, sum(at_rota) ro, sum(at_outras) ou
              from r where dia = d),
    ant as (select sum(pedidos) pedidos, sum(atraso) atraso, count(distinct dia) dias,
                   sum(soma_total) / nullif(sum(n_total), 0) total, sum(soma_preparo) / nullif(sum(n_preparo), 0) preparo,
                   sum(soma_espera) / nullif(sum(n_espera), 0) espera
              from r where dia in (d - 7, d - 14, d - 21, d - 28) and pedidos > 0),
    cid as (select sum(pedidos) pedidos, sum(atraso) atraso, sum(soma_total) / nullif(sum(n_total), 0) total
              from public.pedidos_resumo where cidade = p_cidade and dia = d),
    h as (select hora, sum(pedidos) pedidos, sum(atraso) atraso, sum(soma_total) / nullif(sum(n_total), 0) total
            from r where dia = d group by 1 having sum(pedidos) > 0)
    select jsonb_build_object('loja', p_loja, 'cidade', p_cidade, 'dia', d, 'limite', lim,
      'dias', (select coalesce(jsonb_agg(x order by x desc), '[]') from
                (select dia x from r where dia >= d - 60 group by 1 having sum(pedidos) > 0 order by 1 desc limit 14) z),
      'pedidos', dia.pedidos, 'atraso', dia.atraso,
      'total', round(dia.total, 1), 'preparo', round(dia.preparo, 1), 'espera', round(dia.espera, 1), 'associar', round(dia.associar, 1),
      'causas', jsonb_build_object('entregador', dia.e, 'loja', dia.lj, 'aceite', dia.ac, 'rota', dia.ro, 'outras', dia.ou),
      'antes', jsonb_build_object('dias', ant.dias, 'pedidos', ant.pedidos, 'atraso', ant.atraso,
                 'total', round(ant.total, 1), 'preparo', round(ant.preparo, 1), 'espera', round(ant.espera, 1)),
      'cidade_dia', jsonb_build_object('pedidos', cid.pedidos, 'atraso', cid.atraso, 'total', round(cid.total, 1)),
      'horas', (select coalesce(jsonb_agg(jsonb_build_object('hora', hora, 'pedidos', pedidos, 'atraso', atraso, 'total', round(total, 1))
                 order by hora), '[]') from h))
    from dia, ant, cid);
end $$;

grant execute on function public.lojas_estabelecimento(text) to authenticated;
grant execute on function public.tempo_estabelecimento(text, text, date) to authenticated;
