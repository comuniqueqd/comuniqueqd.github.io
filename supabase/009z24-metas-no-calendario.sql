-- 009z24 "Metas no calendário" (28/11/2026, pedido do usuário)
-- As metas do mês da empresa (planilha "Metas Log 2026", fora do repositório: os números são carregados por um SQL privado
-- ou pela tela, por um moderador das restrições). No Calendário, cada dia ganha:
--   +1 ponto se a % de entregas em até 30 min (chamado → entregue) ficou abaixo da meta de tempo do mês;
--   +1 ponto se a % de cancelamentos passou da meta do mês.
-- Dia que ainda vai acontecer: conta pelo mesmo dia da semana passada. Os níveis continuam os mesmos (decisão do usuário).
-- A meta de entregas é um total do mês da empresa toda e fica de fora dos pontos (todo dia ficaria abaixo).
-- Calendário ganha "Todas as cidades" (p_cidade = '*'): as cidades da Regras de equipe somadas.
-- Pode rodar de novo.

create table if not exists public.metas_mes (
  mes date primary key check (mes = date_trunc('month', mes)::date),
  tempo_pct numeric check (tempo_pct between 0 and 100),   -- % de entregas em até 30 min
  canc_pct numeric check (canc_pct between 0 and 100),     -- % de cancelamentos
  por_nome text,
  em timestamptz not null default now());
alter table public.metas_mes enable row level security;

create or replace function public.metas_monitor(p_ano integer default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  return (select coalesce(jsonb_agg(jsonb_build_object('mes', mes, 'tempo_pct', tempo_pct, 'canc_pct', canc_pct, 'por', por_nome) order by mes), '[]')
            from public.metas_mes where extract(year from mes) = coalesce(p_ano, extract(year from public.hoje_brasilia())));
end $$;

create or replace function public.salvar_meta_mes(p_mes date, p_tempo_pct numeric, p_canc_pct numeric)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.exigir_bloq('moderador');
  if p_mes is null then raise exception 'Escolha o mês.'; end if;
  if p_tempo_pct is not null and (p_tempo_pct < 0 or p_tempo_pct > 100) or p_canc_pct is not null and (p_canc_pct < 0 or p_canc_pct > 100) then
    raise exception 'As metas são porcentagens entre 0 e 100.'; end if;
  insert into public.metas_mes as m (mes, tempo_pct, canc_pct, por_nome)
  values (date_trunc('month', p_mes)::date, p_tempo_pct, p_canc_pct, public.nome_de(auth.uid()))
  on conflict (mes) do update set tempo_pct = excluded.tempo_pct, canc_pct = excluded.canc_pct, por_nome = excluded.por_nome, em = now();
end $$;

create or replace function public.monitor_calendario(p_cidade text default null, p_mes date default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid text; todas boolean; ini date; fim date; hoje date := public.hoje_brasilia(); ult date;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  cid := (select coalesce(p_cidade, (select cidade from public.pedidos_resumo where public.cidade_monitorada(cidade) group by 1 order by sum(pedidos) desc limit 1))
          where p_cidade is null or p_cidade = '*' or public.cidade_monitorada(p_cidade));
  todas := cid = '*';
  if cid is null then return jsonb_build_object('vazio', true); end if;
  ini := date_trunc('month', coalesce(p_mes, hoje))::date;
  fim := (ini + interval '1 month - 1 day')::date;
  select max(dia) into ult from public.pedidos_resumo where (todas and public.cidade_monitorada(cidade)) or cidade = cid;
  return (with
    dias as (select generate_series(ini, fim, '1 day')::date dia),
    v as (select r.dia, sum(r.pedidos) pedidos, sum(r.soma_total) / nullif(sum(r.n_total), 0) tempo,
                 sum(r.soma_associar) / nullif(sum(r.n_associar), 0) assoc, sum(r.atraso) atraso
            from public.pedidos_resumo r where ((todas and public.cidade_monitorada(r.cidade)) or r.cidade = cid) and r.dia between ini - 40 and fim group by 1),
    vc as (select dia, sum(n) canc from public.pedidos_resumo_cancel
            where ((todas and public.cidade_monitorada(cidade)) or cidade = cid) and dia between ini - 40 and fim group by 1),
    val as (select v.dia, v.pedidos, v.tempo, v.assoc, v.atraso, coalesce(vc.canc, 0) canc,
                   coalesce(vc.canc, 0)::numeric * 100 / nullif(v.pedidos + coalesce(vc.canc, 0), 0) canc_pct,
                   100 - v.atraso::numeric * 100 / nullif(v.pedidos, 0) sla
              from v left join vc using (dia)),
    media as (select avg(tempo) tempo, avg(canc_pct) canc_pct from val where dia between ult - 27 and ult),
    x as (select d.dia, d.dia > coalesce(ult, hoje - 1) futuro,
                 a.pedidos, a.tempo, a.assoc, a.canc, a.canc_pct,
                 a.sla, s.sla s_sla, mt.tempo_pct meta_tempo, mt.canc_pct meta_canc,
                 s.dia s_dia, s.pedidos s_pedidos, s.tempo s_tempo, s.assoc s_assoc, s.canc_pct s_canc,
                 m.dia m_dia, m.tempo m_tempo, m.canc_pct m_canc,
                 c.chance, c.chuva_mm, c.descricao, c.das, c.ate,
                 pl.cidade is not null planejado, pl.convocar, pl.reforco_de, pl.reforco_ate, pl.acoes, pl.observacao, pl.por_nome
            from dias d
            left join val a on a.dia = d.dia
            left join val s on s.dia = d.dia - 7
            left join val m on m.dia = (d.dia - interval '1 month')::date
            left join public.metas_mes mt on mt.mes = date_trunc('month', d.dia)::date
            left join public.clima_dia c on c.cidade = cid and c.dia = d.dia
            left join public.planejamentos_dia pl on pl.cidade = cid and pl.dia = d.dia),
    pts as (select x.*,
                 case when coalesce(x.chance >= 70, false) or coalesce(x.chuva_mm >= 5, false) then 2
                      when coalesce(x.chance >= 40, false) or coalesce(x.chuva_mm >= 1, false) then 1 else 0 end p_clima,
                 case when not x.futuro then (coalesce(x.tempo > x.s_tempo * 1.1, false))::int + (coalesce(x.tempo > x.m_tempo * 1.1, false))::int
                      else (coalesce(x.s_tempo > (select tempo from media) * 1.1, false))::int + (coalesce(x.m_tempo > (select tempo from media) * 1.1, false))::int end p_tempo,
                 case when not x.futuro then (coalesce(x.canc_pct > x.s_canc + 1, false))::int + (coalesce(x.canc_pct > x.m_canc + 1, false))::int
                      else (coalesce(x.s_canc > (select canc_pct from media) + 1, false))::int + (coalesce(x.m_canc > (select canc_pct from media) + 1, false))::int end p_canc,
                 -- meta do mês (009z24): +1 se a % entregue em até 30 min ficou abaixo da meta, +1 se os cancelamentos passaram da meta.
                 -- Dia que ainda vai acontecer: conta pelo mesmo dia da semana passada.
                 (coalesce(case when x.futuro then x.s_sla else x.sla end < x.meta_tempo, false))::int p_meta_tempo,
                 (coalesce(case when x.futuro then x.s_canc else x.canc_pct end > x.meta_canc, false))::int p_meta_canc
            from x),
    pt as (select pts.*, p_clima + p_tempo + p_canc + p_meta_tempo + p_meta_canc total from pts)
    select jsonb_build_object('cidade', cid, 'mes', ini, 'hoje', hoje, 'ultimo_dado', ult,
      'todas', todas,
      'clima_em', (select max(buscado_em) from public.clima_dia where cidade = cid),
      'tem_chave', (select clima_chave is not null from public.parametros_monitor where unico),
      'cidades', (select coalesce(jsonb_agg(c order by c), '[]') from (select distinct cidade c from public.pedidos_resumo where public.cidade_monitorada(cidade)) z),
      'media', (select jsonb_build_object('tempo', round(tempo, 1), 'canc_pct', round(canc_pct, 1)) from media),
      'dias', jsonb_agg(jsonb_build_object('dia', p.dia, 'futuro', p.futuro, 'pontos', p.total,
          'p_clima', p.p_clima, 'p_tempo', p.p_tempo, 'p_canc', p.p_canc, 'p_meta_tempo', p.p_meta_tempo, 'p_meta_canc', p.p_meta_canc,
          'nivel', case when p.total >= 5 then 4 when p.total = 4 then 3 when p.total = 3 then 2 when p.total = 2 then 1 else 0 end,
          'sla', round(p.sla, 1), 's_sla', round(p.s_sla, 1), 'meta_tempo', p.meta_tempo, 'meta_canc', p.meta_canc,
          'pedidos', p.pedidos, 'tempo', round(p.tempo, 1), 'assoc', round(p.assoc, 1), 'canc_pct', round(p.canc_pct, 1),
          's_dia', p.s_dia, 's_pedidos', p.s_pedidos, 's_tempo', round(p.s_tempo, 1), 's_assoc', round(p.s_assoc, 1), 's_canc', round(p.s_canc, 1),
          'm_dia', p.m_dia, 'm_tempo', round(p.m_tempo, 1), 'm_canc', round(p.m_canc, 1),
          'chance', p.chance, 'chuva_mm', p.chuva_mm, 'descricao', p.descricao, 'das', p.das, 'ate', p.ate,
          'planejado', p.planejado, 'plano', case when p.planejado then jsonb_build_object('convocar', p.convocar, 'reforco_de', p.reforco_de,
             'reforco_ate', p.reforco_ate, 'acoes', p.acoes, 'observacao', p.observacao, 'por', p.por_nome) end,
          'pior_hora', (select r.hora from public.pedidos_resumo r where ((todas and public.cidade_monitorada(r.cidade)) or r.cidade = cid) and r.dia = p.dia
                         group by 1 order by sum(r.atraso) desc, 1 limit 1))
        order by p.dia))
    from pt p);
end $$;

grant execute on function public.monitor_calendario(text, date) to authenticated;
grant execute on function public.metas_monitor(integer) to authenticated;
grant execute on function public.salvar_meta_mes(date, numeric, numeric) to authenticated;
