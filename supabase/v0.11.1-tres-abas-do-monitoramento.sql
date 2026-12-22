-- 0.11.1 "As três abas do Monitoramento" (proposta aprovada pelo usuário em 22/12/2026).
-- Só funções novas, só de leitura; não muda nem apaga nada. Pode rodar de novo.
--   parceiros_caminho(): os parceiros ativados nos últimos 30 dias e quando cada um fez o primeiro pedido.
--   entregadores_etiquetas(): quem tem horário combinado nos próximos 7 dias e quem é dedicado (sem o valor).
--   entregadores_comparar(p_de, p_ate, p_cidade): por entregador, as etapas do atraso no período e os últimos 7 dias
--     contra os 7 anteriores.
--   entregadores_novos(p_cidade): os aprovados nos últimos 30 dias, com a primeira entrega, as entregas e o SLA.
--   avisos_proximos(p_cidade): os horários com aviso já planejado de hoje até daqui a 7 dias.

-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.parceiros_caminho()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.exigir_papel('moderador', 'monitorador', 'suporte');
  return (select coalesce(jsonb_agg(jsonb_build_object('estabelecimento', z.estabelecimento, 'cidade', z.cidade, 'ativado', z.ativado,
             'primeiro', z.primeiro,
             -- quem já chamava antes de ser registrado conta como "já chamou", mas não entra na média de dias
             'dias', case when z.primeiro >= z.ativado then z.primeiro - z.ativado end) order by z.ativado), '[]') from (
    select p.estabelecimento, p.cidade, (p.criado_em at time zone 'America/Sao_Paulo')::date ativado, p.primeiro_pedido_em primeiro
      from public.parceiros p
     where (p.criado_em at time zone 'America/Sao_Paulo')::date > public.hoje_brasilia() - 30
       and p.cidade in (select cm_.nome from public.cidades cm_)
       -- sem dados do Tableau da cidade não dá para saber se já chamou
       and exists (select 1 from public.pedidos_dia d where d.cidade = p.cidade and d.pedidos > 0)) z);
end $$;

-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.entregadores_etiquetas()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare hoje date := public.hoje_brasilia();
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  return jsonb_build_object('hoje', hoje,
    'combinados', (select coalesce(jsonb_object_agg(z.id, z.j), '{}') from (
        select distinct on (lower(c.id_app)) lower(c.id_app) id,
               jsonb_build_object('dia', c.dia, 'de', c.de, 'ate', c.ate, 'cidade', c.cidade) j
          from public.planejamento_combinados c where c.dia between hoje and hoje + 7
         order by lower(c.id_app), c.dia, c.de) z),
    'dedicados', (select coalesce(jsonb_object_agg(lower(d.id_app), jsonb_build_object('dias', to_jsonb(d.dias), 'turnos', d.turnos, 'cidade', d.cidade)), '{}')
                    from public.entregadores_dedicados d where d.encerrado_em is null));
end $$;

-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.entregadores_comparar(p_de date, p_ate date, p_cidade text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid text := nullif(upper(btrim(coalesce(p_cidade, ''))), '');
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if p_de is null or p_ate is null or p_ate < p_de or p_ate - p_de > 120 then raise exception 'Período inválido.'; end if;
  return (select coalesce(jsonb_object_agg(z.cidade || '|' || z.chave, jsonb_build_object(
             'chegada', z.chegada, 'tela', z.tela, 'pedidos', z.p7, 'atraso', z.a7, 'pedidos_antes', z.p14, 'atraso_antes', z.a14)), '{}') from (
    select e.cidade, e.chave,
           coalesce(sum(e.chegada) filter (where e.dia >= p_de), 0) chegada, coalesce(sum(e.tela) filter (where e.dia >= p_de), 0) tela,
           coalesce(sum(e.pedidos) filter (where e.dia > p_ate - 7), 0) p7, coalesce(sum(e.at_entregador) filter (where e.dia > p_ate - 7), 0) a7,
           coalesce(sum(e.pedidos) filter (where e.dia between p_ate - 13 and p_ate - 7), 0) p14,
           coalesce(sum(e.at_entregador) filter (where e.dia between p_ate - 13 and p_ate - 7), 0) a14
      from public.pedidos_resumo_entregador e
     where e.dia between least(p_de, p_ate - 13) and p_ate and (cid is null or e.cidade = cid)
       and e.cidade in (select cm_.nome from public.cidades cm_)
     group by e.cidade, e.chave
    -- só quem atrasou por culpa dele em algum dos períodos: os outros não têm motivo nem comparação para mostrar
    having sum(e.at_entregador) > 0) z);
end $$;

-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.entregadores_novos(p_cidade text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid text := upper(btrim(coalesce(p_cidade, ''))); hoje date := public.hoje_brasilia();
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if not (cid in (select cm_.nome from public.cidades cm_)) then return '[]'::jsonb; end if;
  return (with ap as (
      select lower(c.id_app) id, max(c.id_app) id_app, min((ev.em at time zone 'America/Sao_Paulo')::date) aprovado
        from public.cadastros c join public.eventos ev on ev.cadastro_id = c.id and ev.tipo = 'aprovado'
       where c.cidade = cid and c.status = 'aprovado' and c.id_app is not null
       group by lower(c.id_app)
      having min((ev.em at time zone 'America/Sao_Paulo')::date) > hoje - 30),
    en as (
      select lower(e.entregador_id) id, max(e.nome) nome, min(e.dia) primeira, max(e.dia) ultima, sum(e.pedidos) entregas, sum(e.atraso) atraso
        from public.pedidos_resumo_entregador e
       where e.cidade = cid and lower(e.entregador_id) in (select ap.id from ap) group by 1)
    select coalesce(jsonb_agg(jsonb_build_object('id', ap.id_app, 'nome', coalesce(public.nome_do_id(ap.id), en.nome),
             'aprovado', ap.aprovado, 'dias', hoje - ap.aprovado, 'primeira', en.primeira, 'primeira_dias', hoje - en.primeira, 'ultima', en.ultima,
             'entregas', coalesce(en.entregas, 0), 'sla', round(100 - 100.0 * en.atraso / nullif(en.entregas, 0)),
             'contato', (select jsonb_build_object('id', a.id, 'por', coalesce(a.aceita_por_nome, a.criada_por_nome)) from public.atividades a
                          where a.tipo = 'contato_entregador' and a.status in ('aberta', 'aceita') and lower(a.campos->>'id_app') = ap.id
                          order by a.criada_em desc limit 1))
             -- primeiro quem ainda não rodou, do que espera há mais tempo para o mais novo
             order by (en.primeira is not null), ap.aprovado, ap.id), '[]')
      from ap left join en on en.id = ap.id);
end $$;

-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.avisos_proximos(p_cidade text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid text := upper(btrim(coalesce(p_cidade, ''))); hoje date := public.hoje_brasilia();
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  return (select coalesce(jsonb_agg(jsonb_build_object('dia', f.dia, 'hora', f.hora, 'tipo', f.tipo) order by f.dia, f.hora, f.tipo), '[]')
            from public.planejamento_faixas f where f.cidade = cid and f.dia between hoje and hoje + 7 and not f.pulado);
end $$;

grant execute on function public.parceiros_caminho(), public.entregadores_etiquetas(), public.entregadores_comparar(date, date, text),
  public.entregadores_novos(text), public.avisos_proximos(text) to authenticated;
