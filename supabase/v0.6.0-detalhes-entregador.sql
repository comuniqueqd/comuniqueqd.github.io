-- 0.6.0 "Detalhes de um entregador" (13/12/2026, pedido do usuário)
-- Na tela Tarefas para hoje, ao lado do "Tempo de um estabelecimento", um quadro para ver um entregador:
-- SLA, tempo médio (no período e por dia), as lojas em que mais entrega, os dias da semana e os horários em que
-- mais roda e os horários em que a cidade tem pedidos e ele quase nunca está.
-- Fonte: os resumos do Tableau (pedidos_resumo_entregador, pedidos_resumo_entregador_hora) e um resumo novo
-- por entregador × loja, preenchido no envio (os dias antigos entram no reenvio; os últimos 7 dias já entram agora).
-- Pode rodar de novo.

create table if not exists public.pedidos_resumo_entregador_loja (
  dia date not null, cidade text not null, chave text not null, loja text not null,
  pedidos int not null default 0, atraso int not null default 0,
  n_total int not null default 0, soma_total numeric not null default 0,
  primary key (cidade, dia, chave, loja));
create index if not exists pedidos_resumo_entregador_loja_chave on public.pedidos_resumo_entregador_loja (cidade, chave, dia);
alter table public.pedidos_resumo_entregador_loja enable row level security;

-- Chamada por resumir_pedidos no fim (as tabelas temporárias _ped_base e _ped_troca ainda existem na transação).
create or replace function public.resumir_pedidos_entregador_loja()
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from public.pedidos_resumo_entregador_loja r using _ped_troca t where t.fin_ok and r.dia = t.dia and r.cidade = t.cidade;
  insert into public.pedidos_resumo_entregador_loja (dia, cidade, chave, loja, pedidos, atraso, n_total, soma_total)
  select q.dia, q.cidade, coalesce(q.entregador_id, '?' || lower(q.entregador_nome)), q.loja,
         count(*), count(*) filter (where q.atrasou),
         count(*) filter (where q.t_total between 0 and 600), coalesce(sum(q.t_total) filter (where q.t_total between 0 and 600), 0)
    from _ped_base q join _ped_troca t on t.fin_ok and t.dia = q.dia and t.cidade = q.cidade
   where q.status = 'finalizado' and (q.entregador_id is not null or q.entregador_nome is not null)
   group by 1, 2, 3, 4;
end $$;

do $$
declare f text;
begin
  f := pg_get_functiondef('public.resumir_pedidos(timestamptz, timestamptz)'::regprocedure);
  if position('resumir_pedidos_entregador_loja' in f) = 0 then
    f := regexp_replace(f, 'end\s*\$function\$\s*$', E'  perform public.resumir_pedidos_entregador_loja();\nend $function$');
    if position('resumir_pedidos_entregador_loja' in f) = 0 then raise exception 'v0.6.0: não achei o fim de resumir_pedidos'; end if;
    execute f;
  end if;
  f := pg_get_functiondef('public.fechar_importacao_pedidos(timestamptz, timestamptz, text)'::regprocedure);
  if position('pedidos_resumo_entregador_loja' in f) = 0 then
    f := replace(f, '  delete from public.pedidos_resumo_entregador_hora where dia < public.hoje_brasilia() - par.guardar_resumo_dias;',
      E'  delete from public.pedidos_resumo_entregador_hora where dia < public.hoje_brasilia() - par.guardar_resumo_dias;\n'
      '  delete from public.pedidos_resumo_entregador_loja where dia < public.hoje_brasilia() - par.guardar_resumo_dias;');
    if position('pedidos_resumo_entregador_loja' in f) = 0 then raise exception 'v0.6.0: não achei a limpeza dos resumos em fechar_importacao_pedidos'; end if;
    execute f;
  end if;
end $$;

-- Preenche com o que ainda está em pedidos_log (os últimos dias)
do $$
declare par public.parametros_pedidos;
begin
  select * into par from public.parametros_pedidos where unico;
  if not exists (select 1 from public.pedidos_resumo_entregador_loja) then
    create temporary table _ped_base on commit drop as
    select (p.chamado_em at time zone 'America/Sao_Paulo')::date dia, p.cidade, coalesce(p.loja, 'Sem loja') loja, p.status, p.t_total,
           p.entregador_id, p.entregador_nome, coalesce(p.t_total > par.analise_atraso_min, false) atrasou
      from public.pedidos_log p where p.chamado_em is not null and p.cidade is not null;
    create temporary table _ped_troca on commit drop as
    select dia, cidade, true fin_ok from _ped_base group by 1, 2;
    perform public.resumir_pedidos_entregador_loja();
    drop table _ped_base; drop table _ped_troca;
  end if;
end $$;

-- Entregadores com entregas nos últimos 35 dias (só as cidades da Regras de equipe); '*' ou nulo = todas
create or replace function public.lista_entregadores_tableau(p_cidade text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  return (select coalesce(jsonb_agg(jsonb_build_object('chave', chave, 'id', id, 'nome', nome, 'cidade', cidade, 'pedidos', n) order by n desc), '[]')
    from (select chave, max(entregador_id) id, max(nome) nome, cidade, sum(pedidos)::int n from public.pedidos_resumo_entregador
           where dia >= current_date - 35
             and (coalesce(p_cidade, '*') = '*' or cidade = p_cidade)
             and cidade in (select cm_.nome from public.cidades cm_)
           group by chave, cidade having sum(pedidos) > 0 order by 5 desc limit 3000) z);
end $$;

-- Os detalhes de um entregador numa cidade, nos últimos p_dias (7 ou 30) até o último dia com dados da cidade.
-- horas: entregas e dias em que rodou em cada hora + a parte dos pedidos da cidade naquela hora;
-- semana: dias da semana em que rodou (de quantos possíveis no período); por_dia: os dias com entrega.
create or replace function public.detalhes_entregador(p_cidade text, p_chave text, p_dias integer default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare ate date; de date; lim integer; nd integer := case when p_dias = 7 then 7 else 30 end;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if p_cidade is null or p_chave is null or p_cidade not in (select nome from public.cidades) then
    raise exception 'Escolha um entregador da lista.';
  end if;
  select analise_atraso_min into lim from public.parametros_pedidos where unico;
  ate := (select max(dia) from public.pedidos_dia where cidade = p_cidade and pedidos > 0);
  if ate is null then return jsonb_build_object('vazio', true, 'cidade', p_cidade, 'chave', p_chave); end if;
  de := ate - (nd - 1);
  return (with
    e as (select * from public.pedidos_resumo_entregador where cidade = p_cidade and chave = p_chave and dia between de and ate and pedidos > 0),
    tot as (select sum(pedidos) pedidos, sum(atraso) atraso, sum(at_entregador) at_ent, sum(em_rota) em_rota,
                   sum(soma_total) / nullif(sum(n_total), 0) total, count(*) dias from e),
    cid as (select sum(pedidos) pedidos, sum(atraso) atraso, sum(soma_total) / nullif(sum(n_total), 0) total
              from public.pedidos_resumo_entregador where cidade = p_cidade and dia between de and ate),
    ant as (select sum(pedidos) pedidos, sum(atraso) atraso, sum(soma_total) / nullif(sum(n_total), 0) total
              from public.pedidos_resumo_entregador where cidade = p_cidade and chave = p_chave and dia between de - nd and de - 1),
    eh as (select hora, sum(pedidos) pedidos, sum(atraso) atraso, count(distinct dia) dias
             from public.pedidos_resumo_entregador_hora where cidade = p_cidade and chave = p_chave and dia between de and ate group by 1),
    ch as (select hora, sum(pedidos) pedidos from public.pedidos_resumo_hora where cidade = p_cidade and dia between de and ate group by 1),
    ctot as (select nullif(sum(pedidos), 0) n from ch),
    dd as (select d::date dia from generate_series(de, ate, interval '1 day') d
            where exists (select 1 from public.pedidos_dia pd where pd.cidade = p_cidade and pd.dia = d::date and pd.pedidos > 0)),
    sem as (select extract(dow from dd.dia)::int dow, count(*) possiveis,
                   count(e.dia) rodou, coalesce(sum(e.pedidos), 0) pedidos
              from dd left join e on e.dia = dd.dia group by 1),
    lj as (select loja, sum(pedidos) pedidos, sum(atraso) atraso, sum(soma_total) / nullif(sum(n_total), 0) total
             from public.pedidos_resumo_entregador_loja where cidade = p_cidade and chave = p_chave and dia between de and ate
            group by 1 order by 2 desc limit 6)
    select jsonb_build_object('cidade', p_cidade, 'chave', p_chave, 'de', de, 'ate', ate, 'dias_periodo', nd, 'limite', lim,
      'id', (select max(entregador_id) from public.pedidos_resumo_entregador where cidade = p_cidade and chave = p_chave),
      'nome', (select max(nome) from public.pedidos_resumo_entregador where cidade = p_cidade and chave = p_chave),
      'dias_com_dados', (select count(*) from dd),
      'pedidos', coalesce(tot.pedidos, 0), 'atraso', coalesce(tot.atraso, 0), 'at_entregador', coalesce(tot.at_ent, 0),
      'em_rota', coalesce(tot.em_rota, 0), 'total', round(tot.total, 1), 'dias', tot.dias,
      'cidade_periodo', jsonb_build_object('pedidos', cid.pedidos, 'atraso', cid.atraso, 'total', round(cid.total, 1)),
      'antes', jsonb_build_object('pedidos', ant.pedidos, 'atraso', ant.atraso, 'total', round(ant.total, 1)),
      'por_dia', (select coalesce(jsonb_agg(jsonb_build_object('dia', dia, 'pedidos', pedidos, 'atraso', atraso,
                    'total', round(soma_total / nullif(n_total, 0), 1)) order by dia desc), '[]') from e),
      'semana', (select coalesce(jsonb_agg(jsonb_build_object('dow', dow, 'possiveis', possiveis, 'rodou', rodou, 'pedidos', pedidos) order by dow), '[]') from sem),
      'horas', (select coalesce(jsonb_agg(jsonb_build_object('hora', coalesce(ch.hora, eh.hora), 'pedidos', coalesce(eh.pedidos, 0), 'atraso', coalesce(eh.atraso, 0),
                    'dias', coalesce(eh.dias, 0), 'cidade_pct', coalesce(round(ch.pedidos * 100.0 / ctot.n, 1), 0)) order by coalesce(ch.hora, eh.hora)), '[]')
                  from ch full join eh on eh.hora = ch.hora cross join ctot),
      'lojas', (select coalesce(jsonb_agg(jsonb_build_object('loja', loja, 'pedidos', pedidos, 'atraso', atraso, 'total', round(total, 1))
                    order by pedidos desc), '[]') from lj))
    from tot, cid, ant);
end $$;

grant execute on function public.lista_entregadores_tableau(text) to authenticated;
grant execute on function public.detalhes_entregador(text, text, integer) to authenticated;
revoke execute on function public.resumir_pedidos_entregador_loja() from public, anon, authenticated;
