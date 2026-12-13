-- 0.5.0 "Calendário que planeja", parte 1 (banco): resumos por hora, regras de ponto novas e o detalhe do dia.
-- Spec: docs/specs/calendario.md (itens 2, 3, 4 e 5). Pode rodar de novo (testado rodando duas vezes).
-- Depende de todas as migrações até a v0.4.1.

-- ---------------------------------------------------------------------------------------------------------------
-- Parâmetros (limites da spec, revisados pela Claudenice e pelo Claudão em 13/12/2026)
alter table public.parametros_monitor
  add column if not exists regra_calendario_em date,                 -- quando a regra nova de pontos começou (ícone "nível mudou" por 4 semanas)
  add column if not exists tempo_piora_min numeric not null default 6,       -- tempo de entrega: ponto só com piora acima disto (min)
  add column if not exists assoc_ponto_min numeric not null default 5,       -- associar: +1 acima disto (min)
  add column if not exists assoc_ponto_acima numeric not null default 1.6,   -- associar: +1 acima da referência + isto (min)
  add column if not exists olho_assoc_min numeric not null default 2,        -- "Fique de olho"/responsável: associar a partir disto
  add column if not exists olho_assoc_acima numeric not null default 0.5,    -- ... e pelo menos isto acima do normal
  add column if not exists sup_assoc_min numeric not null default 3,         -- aviso ao suporte
  add column if not exists sup_assoc_acima numeric not null default 1,
  add column if not exists olho_pedidos_dia int not null default 50,         -- associar só vale em dia com tantos pedidos
  add column if not exists olho_rota_pct numeric not null default 25,        -- rotas grandes (3+): % dos pedidos do horário
  add column if not exists sup_rota_pct numeric not null default 30,
  add column if not exists olho_rota_pedidos int not null default 30,        -- rotas grandes só em horário com tantos pedidos
  add column if not exists rota_alvo numeric not null default 1.25;          -- pedidos por rota em que o atraso fica no normal
update public.parametros_monitor set regra_calendario_em = public.hoje_brasilia() where unico and regra_calendario_em is null;

-- ---------------------------------------------------------------------------------------------------------------
-- Resumo por cidade × dia × hora (rotas, entregadores, associar) e por entregador × hora. Calculado no envio,
-- antes da limpeza, a partir de pedidos_log (que guarda o rota_n de cada pedido).
create table if not exists public.pedidos_resumo_hora (
  dia date not null, hora smallint not null, cidade text not null,
  pedidos int not null default 0, atraso int not null default 0,
  rota3 int not null default 0, rota3_atraso int not null default 0,       -- pedidos em rotas de 3 ou mais
  sozinho int not null default 0, sozinho_atraso int not null default 0,   -- pedidos sozinhos (rota de 1)
  saidas numeric not null default 0,                                        -- rotas que saíram (soma de 1/rota_n)
  entregadores int not null default 0,                                      -- entregadores distintos na hora
  n_associar int not null default 0, soma_associar numeric not null default 0,
  primary key (cidade, dia, hora));
alter table public.pedidos_resumo_hora enable row level security;

create table if not exists public.pedidos_resumo_entregador_hora (
  dia date not null, cidade text not null, hora smallint not null, chave text not null,
  entregador_id text, nome text, pedidos int not null default 0, atraso int not null default 0,
  primary key (cidade, dia, hora, chave));
create index if not exists pedidos_resumo_entregador_hora_chave on public.pedidos_resumo_entregador_hora (cidade, chave);
alter table public.pedidos_resumo_entregador_hora enable row level security;

-- Chamada por resumir_pedidos no fim (as tabelas temporárias _ped_base e _ped_troca ainda existem na transação).
create or replace function public.resumir_pedidos_hora()
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from public.pedidos_resumo_hora r using _ped_troca t where t.fin_ok and r.dia = t.dia and r.cidade = t.cidade;
  insert into public.pedidos_resumo_hora (dia, hora, cidade, pedidos, atraso, rota3, rota3_atraso, sozinho, sozinho_atraso,
      saidas, entregadores, n_associar, soma_associar)
  select q.dia, q.hora, q.cidade, count(*),
         count(*) filter (where q.atrasou),
         count(*) filter (where q.rota_n >= 3), count(*) filter (where q.rota_n >= 3 and q.atrasou),
         count(*) filter (where coalesce(q.rota_n, 1) <= 1), count(*) filter (where coalesce(q.rota_n, 1) <= 1 and q.atrasou),
         round(sum(1.0 / greatest(coalesce(q.rota_n, 1), 1)), 2),
         count(distinct coalesce(q.entregador_id, '?' || lower(q.entregador_nome))),
         count(*) filter (where q.t_aceitar between 0 and 240),
         coalesce(sum(q.t_aceitar) filter (where q.t_aceitar between 0 and 240), 0)
    from _ped_base q join _ped_troca t on t.fin_ok and t.dia = q.dia and t.cidade = q.cidade
   where q.status = 'finalizado'
   group by 1, 2, 3;

  delete from public.pedidos_resumo_entregador_hora r using _ped_troca t where t.fin_ok and r.dia = t.dia and r.cidade = t.cidade;
  insert into public.pedidos_resumo_entregador_hora (dia, cidade, hora, chave, entregador_id, nome, pedidos, atraso)
  select q.dia, q.cidade, q.hora, coalesce(q.entregador_id, '?' || lower(q.entregador_nome)), max(q.entregador_id), max(q.entregador_nome),
         count(*), count(*) filter (where q.atrasou)
    from _ped_base q join _ped_troca t on t.fin_ok and t.dia = q.dia and t.cidade = q.cidade
   where q.status = 'finalizado' and (q.entregador_id is not null or q.entregador_nome is not null)
   group by 1, 2, 3, 4;
end $$;

-- resumir_pedidos passa a chamar resumir_pedidos_hora no fim; fechar_importacao_pedidos limpa os resumos novos junto.
do $$
declare f text;
begin
  f := pg_get_functiondef('public.resumir_pedidos(timestamptz, timestamptz)'::regprocedure);
  if position('resumir_pedidos_hora' in f) = 0 then
    f := regexp_replace(f, 'end\s*\$function\$\s*$', E'  perform public.resumir_pedidos_hora();\nend $function$');
    execute f;
  end if;
  f := pg_get_functiondef('public.fechar_importacao_pedidos(timestamptz, timestamptz, text)'::regprocedure);
  if position('pedidos_resumo_hora' in f) = 0 then
    f := replace(f, 'delete from public.pedidos_resumo_entregador where dia < public.hoje_brasilia() - par.guardar_resumo_dias;',
      E'delete from public.pedidos_resumo_entregador where dia < public.hoje_brasilia() - par.guardar_resumo_dias;\n'
      '  delete from public.pedidos_resumo_hora where dia < public.hoje_brasilia() - par.guardar_resumo_dias;\n'
      '  delete from public.pedidos_resumo_entregador_hora where dia < public.hoje_brasilia() - par.guardar_resumo_dias;');
    if position('pedidos_resumo_hora' in f) = 0 then raise exception 'v0.5.0: não achei a limpeza dos resumos em fechar_importacao_pedidos'; end if;
    execute f;
  end if;
end $$;

-- Preenche os resumos novos com os pedidos que ainda estão em pedidos_log (os dias mais antigos ficam vazios até o
-- reenvio; a tela usa as semanas que houver).
do $$
declare par public.parametros_pedidos;
begin
  select * into par from public.parametros_pedidos where unico;
  if not exists (select 1 from public.pedidos_resumo_hora) then
    create temporary table _ped_base on commit drop as
    select (p.chamado_em at time zone 'America/Sao_Paulo')::date dia, extract(hour from p.chamado_em at time zone 'America/Sao_Paulo')::smallint hora,
           p.cidade, p.status, p.rota_n, p.t_aceitar, p.entregador_id, p.entregador_nome, coalesce(p.t_total > par.analise_atraso_min, false) atrasou
      from public.pedidos_log p where p.chamado_em is not null and p.cidade is not null;
    create temporary table _ped_troca on commit drop as
    select dia, cidade, true fin_ok from _ped_base group by 1, 2;
    perform public.resumir_pedidos_hora();
    drop table _ped_base; drop table _ped_troca;
  end if;
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- monitor_calendario (corpo inteiro). Mudanças da 0.5.0:
--  * tempo de entrega: ponto só com piora acima de tempo_piora_min (6 min), não mais 10%;
--  * tempo até associar: +1 acima de 5 min, +1 acima da referência + 1,6 min (p_assoc, até 2);
--  * nivel_antigo (regra de antes) nas 4 semanas depois da publicação;
--  * pedidos e cancelados do mês passado, média de 4 semanas (do mesmo dia da semana) e cancelados em número;
--  * plano traz também o que a parte 2 grava (combinados, citações...), quando existir.
create or replace function public.monitor_calendario(p_cidade text default null, p_mes date default null)
returns jsonb language plpgsql stable security definer set search_path = public as $function$
declare cid text; todas boolean; ini date; fim date; hoje date := public.hoje_brasilia(); ult date; pm public.parametros_monitor;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  select * into pm from public.parametros_monitor where unico;
  cid := (select coalesce(p_cidade, (select cidade from public.pedidos_dia where pedidos > 0 and (cidade in (select cm_.nome from public.cidades cm_)) group by 1 order by sum(pedidos) desc limit 1))
          where p_cidade is null or p_cidade = '*' or (p_cidade in (select cm_.nome from public.cidades cm_)));
  todas := cid = '*';
  if cid is null then return jsonb_build_object('vazio', true); end if;
  ini := date_trunc('month', coalesce(p_mes, hoje))::date;
  fim := (ini + interval '1 month - 1 day')::date;
  select max(dia) into ult from (
    select dia, sum(pedidos) p, avg(sum(pedidos)) over (order by dia rows between 14 preceding and 1 preceding) m
      from public.pedidos_resumo where (todas and (cidade in (select cm_.nome from public.cidades cm_))) or cidade = cid group by dia) z
   where z.m is null or z.p >= z.m * 0.5;
  return (with
    dias as (select generate_series(ini, fim, '1 day')::date dia),
    v as (select r.dia, sum(r.pedidos) pedidos, sum(r.soma_total) / nullif(sum(r.n_total), 0) tempo,
                 sum(r.soma_associar) / nullif(sum(r.n_associar), 0) assoc, sum(r.atraso) atraso
            from public.pedidos_resumo r where ((todas and (r.cidade in (select cm_.nome from public.cidades cm_))) or r.cidade = cid) and r.dia between least(ini, coalesce(ult, ini)) - 70 and fim group by 1),
    vc as (select dia, sum(n) canc from public.pedidos_resumo_cancel
            where ((todas and (cidade in (select cm_.nome from public.cidades cm_))) or cidade = cid) and dia between least(ini, coalesce(ult, ini)) - 70 and fim group by 1),
    val as (select v.dia, v.pedidos, v.tempo, v.assoc, v.atraso, coalesce(vc.canc, 0) canc,
                   coalesce(vc.canc, 0)::numeric * 100 / nullif(v.pedidos + coalesce(vc.canc, 0), 0) canc_pct,
                   100 - v.atraso::numeric * 100 / nullif(v.pedidos, 0) sla
              from v left join vc using (dia)
             where v.dia <= coalesce(ult, hoje - 1)),
    media as (select avg(tempo) tempo, avg(canc_pct) canc_pct, avg(assoc) assoc from val where dia between ult - 27 and ult),
    x as (select d.dia, d.dia > coalesce(ult, hoje - 1) futuro,
                 a.pedidos, a.tempo, a.assoc, a.canc, a.canc_pct,
                 a.sla, s.sla s_sla, coalesce(mtc.tempo_pct, mt.tempo_pct) meta_tempo, coalesce(mtc.canc_pct, mt.canc_pct) meta_canc, mtc.mes is not null meta_cidade, case when todas then mt.entregas else mtc.entregas end meta_entregas,
                 s.dia s_dia, s.pedidos s_pedidos, s.tempo s_tempo, s.assoc s_assoc, s.canc_pct s_canc, s.canc s_canc_n,
                 m.dia m_dia, m.pedidos m_pedidos, m.tempo m_tempo, m.canc_pct m_canc, m.canc m_canc_n, m.assoc m_assoc,
                 q.n q_semanas, q.pedidos q_pedidos, q.tempo q_tempo, q.canc_pct q_canc, q.assoc q_assoc, q.sla q_sla,
                 c.chance, c.chuva_mm, c.descricao, c.das, c.ate,
                 public.feriado_do_dia(cid, d.dia) feriado, public.feriado_do_dia(cid, d.dia - 7) s_feriado,
                 public.feriado_do_dia(cid, (d.dia - interval '1 month')::date) m_feriado,
                 pl.cidade is not null planejado, pl.convocar, pl.reforco_de, pl.reforco_ate, pl.acoes, pl.observacao, pl.por_nome
            from dias d
            left join val a on a.dia = d.dia
            left join lateral (select v2.* from val v2
                                where case when d.dia - 7 > coalesce(ult, d.dia - 7) then v2.dia <= ult and extract(dow from v2.dia) = extract(dow from d.dia)
                                           else v2.dia = d.dia - 7 end
                                order by v2.dia desc limit 1) s on true
            left join val m on m.dia = (d.dia - interval '1 month')::date
            -- média do mesmo dia da semana nas 4 semanas antes (com menos semanas, as que houver)
            left join lateral (select count(*) n, avg(z.pedidos) pedidos, avg(z.tempo) tempo, avg(z.canc_pct) canc_pct, avg(z.assoc) assoc, avg(z.sla) sla
                                 from (select v3.* from val v3 where v3.dia < d.dia and extract(dow from v3.dia) = extract(dow from d.dia)
                                        order by v3.dia desc limit 4) z) q on true
            left join public.metas_mes mt on mt.mes = date_trunc('month', d.dia)::date
            left join public.metas_cidade mtc on not todas and mtc.cidade = cid and mtc.mes = date_trunc('month', d.dia)::date
            left join public.clima_dia c on c.cidade = cid and c.dia = d.dia
            left join public.planejamentos_dia pl on pl.cidade = cid and pl.dia = d.dia),
    pts as (select x.*,
                 case when coalesce(x.chance >= 70, false) or coalesce(x.chuva_mm >= 5, false) then 2
                      when coalesce(x.chance >= 40, false) or coalesce(x.chuva_mm >= 1, false) then 1 else 0 end p_clima,
                 case when not x.futuro then (coalesce(x.tempo > x.s_tempo + pm.tempo_piora_min, false))::int + (coalesce(x.tempo > x.m_tempo + pm.tempo_piora_min, false))::int
                      else (coalesce(x.s_tempo > (select tempo from media) + pm.tempo_piora_min, false))::int + (coalesce(x.m_tempo > (select tempo from media) + pm.tempo_piora_min, false))::int end p_tempo,
                 -- a regra de antes (10%), só para o ícone "nível mudou"
                 case when not x.futuro then (coalesce(x.tempo > x.s_tempo * 1.1, false))::int + (coalesce(x.tempo > x.m_tempo * 1.1, false))::int
                      else (coalesce(x.s_tempo > (select tempo from media) * 1.1, false))::int + (coalesce(x.m_tempo > (select tempo from media) * 1.1, false))::int end p_tempo_antes,
                 -- tempo até associar: o valor do dia (no futuro, o do dia de referência) contra a referência
                 (coalesce(case when x.futuro then x.s_assoc else x.assoc end > pm.assoc_ponto_min, false))::int
                 + (coalesce(case when x.futuro then x.s_assoc > (select assoc from media) + pm.assoc_ponto_acima
                                  else x.assoc > x.s_assoc + pm.assoc_ponto_acima end, false))::int p_assoc,
                 case when not x.futuro then (coalesce(x.canc_pct > x.s_canc + 1, false))::int + (coalesce(x.canc_pct > x.m_canc + 1, false))::int
                      else (coalesce(x.s_canc > (select canc_pct from media) + 1, false))::int + (coalesce(x.m_canc > (select canc_pct from media) + 1, false))::int end p_canc,
                 (coalesce(case when x.futuro then x.s_sla else x.sla end < x.meta_tempo, false))::int p_meta_tempo,
                 (coalesce(case when x.futuro then x.s_canc else x.canc_pct end > x.meta_canc, false))::int p_meta_canc,
                 (x.feriado is not null)::int p_feriado
            from x),
    pt as (select pts.*, p_clima + p_tempo + p_assoc + p_canc + p_meta_tempo + p_meta_canc + p_feriado total,
                  p_clima + p_tempo_antes + p_canc + p_meta_tempo + p_meta_canc + p_feriado total_antes from pts)
    select jsonb_build_object('cidade', cid, 'mes', ini, 'hoje', hoje, 'ultimo_dado', ult,
      'todas', todas,
      'clima_em', (select max(buscado_em) from public.clima_dia where cidade = cid),
      'tem_chave', (select clima_chave is not null from public.parametros_monitor where unico),
      'cidades', (select coalesce(jsonb_agg(c order by c), '[]') from (select distinct cidade c from public.pedidos_dia where pedidos > 0 and (cidade in (select cm_.nome from public.cidades cm_))) z),
      'media', (select jsonb_build_object('tempo', round(tempo, 1), 'canc_pct', round(canc_pct, 1), 'assoc', round(assoc, 1)) from media),
      'regras', jsonb_build_object('tempo_piora_min', pm.tempo_piora_min, 'assoc_ponto_min', pm.assoc_ponto_min, 'assoc_ponto_acima', pm.assoc_ponto_acima,
                                   'regra_em', pm.regra_calendario_em, 'transicao', hoje <= pm.regra_calendario_em + 28),
      'dias', jsonb_agg(jsonb_build_object('dia', p.dia, 'futuro', p.futuro, 'pontos', p.total,
          'p_clima', p.p_clima, 'p_tempo', p.p_tempo, 'p_assoc', p.p_assoc, 'p_canc', p.p_canc, 'p_meta_tempo', p.p_meta_tempo, 'p_meta_canc', p.p_meta_canc,
          'p_feriado', p.p_feriado, 'feriado', p.feriado, 's_feriado', p.s_feriado, 'm_feriado', p.m_feriado,
          'nivel', case when p.total >= 5 then 4 when p.total = 4 then 3 when p.total = 3 then 2 when p.total = 2 then 1 else 0 end,
          'nivel_antigo', case when hoje <= pm.regra_calendario_em + 28 and
                                    (case when p.total >= 5 then 4 when p.total = 4 then 3 when p.total = 3 then 2 when p.total = 2 then 1 else 0 end)
                                    <> (case when p.total_antes >= 5 then 4 when p.total_antes = 4 then 3 when p.total_antes = 3 then 2 when p.total_antes = 2 then 1 else 0 end)
                               then case when p.total_antes >= 5 then 4 when p.total_antes = 4 then 3 when p.total_antes = 3 then 2 when p.total_antes = 2 then 1 else 0 end end,
          'p_tempo_antes', p.p_tempo_antes) || jsonb_build_object(
          'sla', round(p.sla, 1), 's_sla', round(p.s_sla, 1), 'meta_tempo', p.meta_tempo, 'meta_canc', p.meta_canc, 'meta_cidade', p.meta_cidade, 'meta_entregas', p.meta_entregas,
          'pedidos', p.pedidos, 'tempo', round(p.tempo, 1), 'assoc', round(p.assoc, 1), 'canc_pct', round(p.canc_pct, 1), 'canc', p.canc,
          's_dia', p.s_dia, 's_pedidos', p.s_pedidos, 's_tempo', round(p.s_tempo, 1), 's_assoc', round(p.s_assoc, 1), 's_canc', round(p.s_canc, 1), 's_canc_n', p.s_canc_n,
          'm_dia', p.m_dia, 'm_pedidos', p.m_pedidos, 'm_tempo', round(p.m_tempo, 1), 'm_canc', round(p.m_canc, 1), 'm_canc_n', p.m_canc_n, 'm_assoc', round(p.m_assoc, 1),
          'q_semanas', p.q_semanas, 'q_pedidos', round(p.q_pedidos), 'q_tempo', round(p.q_tempo, 1), 'q_canc', round(p.q_canc, 1),
          'q_assoc', round(p.q_assoc, 1), 'q_sla', round(p.q_sla, 1),
          'chance', p.chance, 'chuva_mm', p.chuva_mm, 'descricao', p.descricao, 'das', p.das, 'ate', p.ate,
          'planejado', p.planejado, 'plano', case when p.planejado then jsonb_build_object('convocar', p.convocar, 'reforco_de', p.reforco_de,
             'reforco_ate', p.reforco_ate, 'acoes', p.acoes, 'observacao', p.observacao, 'por', p.por_nome) end,
          'pior_hora', (select r.hora from public.pedidos_resumo r where ((todas and (r.cidade in (select cm_.nome from public.cidades cm_))) or r.cidade = cid) and r.dia = p.dia
                         group by 1 order by sum(r.atraso) desc, 1 limit 1))
        order by p.dia))
    from pt p);
end $function$;

-- ---------------------------------------------------------------------------------------------------------------
-- detalhe_dia_calendario: o detalhe de um dia (chamado só no clique). Horas do mesmo dia da semana (até 4 semanas,
-- as que houver), tempo até associar por turno, previsão por turno pela regra do tamanho da rota, "Fique de olho em",
-- motivos dos atrasos e dos cancelamentos e o dia da semana passada ("Movimento da cidade").
create or replace function public.detalhe_dia_calendario(p_cidade text, p_dia date)
returns jsonb language plpgsql stable security definer set search_path = public as $function$
declare pm public.parametros_monitor; hoje date := public.hoje_brasilia(); ult date; futuro boolean; refs date[]; sp date;
        r jsonb; dia_h jsonb; ref_h jsonb; olho jsonb := '[]'; v_assoc numeric; n_assoc numeric; ped_dia numeric; faixa record;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if p_cidade is null or p_cidade = '*' or not (p_cidade in (select cm_.nome from public.cidades cm_)) then
    return jsonb_build_object('vazio', true, 'motivo', case when p_cidade = '*' then 'todas' else 'cidade' end);
  end if;
  select * into pm from public.parametros_monitor where unico;
  select max(dia) into ult from (
    select dia, sum(pedidos) p, avg(sum(pedidos)) over (order by dia rows between 14 preceding and 1 preceding) m
      from public.pedidos_resumo where cidade = p_cidade group by dia) z where z.m is null or z.p >= z.m * 0.5;
  futuro := p_dia > coalesce(ult, hoje - 1);
  -- dias de referência: o mesmo dia da semana, antes do dia e com dados inteiros, até 4
  select coalesce(array_agg(dia order by dia desc), '{}') into refs from (
    select distinct h.dia from public.pedidos_resumo_hora h
     where h.cidade = p_cidade and h.dia < p_dia and h.dia <= coalesce(ult, hoje - 1) and extract(dow from h.dia) = extract(dow from p_dia)
     order by h.dia desc limit 4) z;
  sp := (select max(dia) from public.pedidos_resumo where cidade = p_cidade and dia < p_dia and dia <= coalesce(ult, hoje - 1)
           and extract(dow from dia) = extract(dow from p_dia));

  -- horas do próprio dia (se já aconteceu) e a média das referências
  select coalesce(jsonb_agg(jsonb_build_object('hora', h.hora, 'pedidos', h.pedidos,
           'atraso_pct', round(h.atraso * 100.0 / nullif(h.pedidos, 0), 1),
           'rota', round(h.pedidos / nullif(h.saidas, 0), 2), 'rota3_pct', round(h.rota3 * 100.0 / nullif(h.pedidos, 0), 1),
           'rota3_atraso', round(h.rota3_atraso * 100.0 / nullif(h.rota3, 0), 1), 'sozinho_atraso', round(h.sozinho_atraso * 100.0 / nullif(h.sozinho, 0), 1),
           'entregadores', h.entregadores, 'assoc', round(h.soma_associar / nullif(h.n_associar, 0), 1)) order by h.hora), '[]')
    into dia_h from public.pedidos_resumo_hora h where not futuro and h.cidade = p_cidade and h.dia = p_dia;
  select coalesce(jsonb_agg(jsonb_build_object('hora', z.hora, 'pedidos', round(z.pedidos, 1),
           'atraso_pct', round(z.atraso * 100.0 / nullif(z.pedidos, 0), 1),
           'rota', round(z.pedidos / nullif(z.saidas, 0), 2), 'rota3_pct', round(z.rota3 * 100.0 / nullif(z.pedidos, 0), 1),
           'rota3_atraso', round(z.rota3_atraso * 100.0 / nullif(z.rota3, 0), 1), 'sozinho_atraso', round(z.sozinho_atraso * 100.0 / nullif(z.sozinho, 0), 1),
           'entregadores', round(z.entregadores, 1), 'rotas_por_entregador', round(z.saidas / nullif(z.entregadores, 0), 2),
           'assoc', round(z.soma_associar / nullif(z.n_associar, 0), 1)) order by z.hora), '[]')
    into ref_h from (select h.hora, avg(h.pedidos) pedidos, avg(h.atraso) atraso, avg(h.saidas) saidas, avg(h.rota3) rota3, avg(h.rota3_atraso) rota3_atraso,
                            avg(h.sozinho) sozinho, avg(h.sozinho_atraso) sozinho_atraso, avg(h.entregadores) entregadores,
                            sum(h.soma_associar) soma_associar, sum(h.n_associar) n_associar
                       from public.pedidos_resumo_hora h where h.cidade = p_cidade and h.dia = any (refs) group by h.hora) z;

  -- Fique de olho: tempo até associar (dia com pedidos suficientes) e rotas grandes (horários seguidos viram uma faixa)
  if futuro then
    select sum(soma_associar) / nullif(sum(n_associar), 0), sum(pedidos) into v_assoc, ped_dia
      from public.pedidos_resumo where cidade = p_cidade and dia = sp;
  else
    select sum(soma_associar) / nullif(sum(n_associar), 0), sum(pedidos) into v_assoc, ped_dia
      from public.pedidos_resumo where cidade = p_cidade and dia = p_dia;
  end if;
  select sum(soma_associar) / nullif(sum(n_associar), 0) into n_assoc from public.pedidos_resumo
   where cidade = p_cidade and dia in (select d from (select distinct dia d from public.pedidos_resumo where cidade = p_cidade
          and dia < coalesce(case when futuro then sp + 1 else p_dia end, p_dia) and extract(dow from dia) = extract(dow from p_dia) order by 1 desc limit 4) y);
  if ped_dia >= pm.olho_pedidos_dia and v_assoc >= pm.olho_assoc_min and v_assoc >= coalesce(n_assoc, 0) + pm.olho_assoc_acima then
    olho := olho || jsonb_build_object('tipo', 'associar', 'valor', round(v_assoc, 1), 'normal', round(n_assoc, 1),
      'acima', round(v_assoc - n_assoc, 1), 'suporte', v_assoc >= pm.sup_assoc_min and v_assoc >= coalesce(n_assoc, 0) + pm.sup_assoc_acima);
  end if;
  for faixa in
    with hs as (select (e->>'hora')::int hora, (e->>'pedidos')::numeric pedidos, (e->>'rota3_pct')::numeric pct,
                       (e->>'rota3_atraso')::numeric at3, (e->>'sozinho_atraso')::numeric at1
                  from jsonb_array_elements(case when futuro then ref_h else dia_h end) e),
         m as (select * from hs where pedidos >= pm.olho_rota_pedidos and pct >= pm.olho_rota_pct),
         g as (select m.*, hora - row_number() over (order by hora) grp from m)
    select min(hora) de, max(hora) + 1 ate, round(max(pct)) pct, round(avg(at3)) at3, round(avg(at1)) at1, max(pct) >= pm.sup_rota_pct suporte
      from g group by grp order by 1
  loop
    olho := olho || jsonb_build_object('tipo', 'rotas', 'de', faixa.de, 'ate', faixa.ate, 'valor', faixa.pct,
      'atraso_rota', faixa.at3, 'atraso_sozinho', faixa.at1, 'suporte', faixa.suporte);
  end loop;

  r := jsonb_build_object('cidade', p_cidade, 'dia', p_dia, 'futuro', futuro, 'ultimo_dado', ult, 'semanas', coalesce(array_length(refs, 1), 0),
    'referencias', to_jsonb(refs), 'semana_passada', sp,
    'regras', jsonb_build_object('olho_assoc_min', pm.olho_assoc_min, 'olho_assoc_acima', pm.olho_assoc_acima, 'olho_pedidos_dia', pm.olho_pedidos_dia,
      'olho_rota_pct', pm.olho_rota_pct, 'olho_rota_pedidos', pm.olho_rota_pedidos, 'rota_alvo', pm.rota_alvo),
    'horas', dia_h, 'horas_ref', ref_h, 'olho', olho,
    -- associar por turno: o dia (ou, no futuro, o dia de referência) e a média das referências
    'turnos', (select coalesce(jsonb_agg(jsonb_build_object('turno', t.nome, 'de', t.de, 'ate', t.ate,
        'assoc', (select round(sum(h.soma_associar) / nullif(sum(h.n_associar), 0), 1) from public.pedidos_resumo_hora h
                   where h.cidade = p_cidade and h.dia = case when futuro then sp else p_dia end and h.hora >= t.de and h.hora < t.ate),
        'assoc_ref', (select round(sum(h.soma_associar) / nullif(sum(h.n_associar), 0), 1) from public.pedidos_resumo_hora h
                   where h.cidade = p_cidade and h.dia = any (refs) and h.hora >= t.de and h.hora < t.ate),
        'pedidos', (select round(sum((e->>'pedidos')::numeric)) from jsonb_array_elements(ref_h) e where (e->>'hora')::int >= t.de and (e->>'hora')::int < t.ate),
        'pico', (select (e->>'hora')::int from jsonb_array_elements(ref_h) e where (e->>'hora')::int >= t.de and (e->>'hora')::int < t.ate
                  order by (e->>'pedidos')::numeric desc limit 1),
        -- entregadores ao mesmo tempo no pico: pedidos da hora ÷ rota_alvo ÷ rotas que cada entregador faz por hora
        'precisa', (select ceil((e->>'pedidos')::numeric / pm.rota_alvo / nullif(greatest((e->>'rotas_por_entregador')::numeric, 0.5), 0))
                      from jsonb_array_elements(ref_h) e where (e->>'hora')::int >= t.de and (e->>'hora')::int < t.ate
                     order by (e->>'pedidos')::numeric desc limit 1),
        'costumam', (select round((e->>'entregadores')::numeric) from jsonb_array_elements(ref_h) e where (e->>'hora')::int >= t.de and (e->>'hora')::int < t.ate
                     order by (e->>'pedidos')::numeric desc limit 1),
        'rota_pico', (select (e->>'rota')::numeric from jsonb_array_elements(ref_h) e where (e->>'hora')::int >= t.de and (e->>'hora')::int < t.ate
                     order by (e->>'pedidos')::numeric desc limit 1)) order by t.de), '[]')
      from (values ('manha', 10, 14), ('tarde', 14, 18), ('noite', 18, 23)) t(nome, de, ate)),
    -- previsão: faixa de pedidos, atrasos e cancelamentos pelos dias de referência; entregadores que costumam rodar
    'previsao', (select jsonb_build_object(
        'pedidos_de', round(avg(p) - greatest((max(p) - min(p)) / 2.0, avg(p) * 0.04)), 'pedidos_ate', round(avg(p) + greatest((max(p) - min(p)) / 2.0, avg(p) * 0.04)),
        'atraso_de', round(min(a), 1), 'atraso_ate', round(max(a), 1), 'canc_de', round(min(c), 1), 'canc_ate', round(max(c), 1),
        'entregadores', round(avg(ent)))
      from (select pd.dia, sum(r2.pedidos) p, sum(r2.atraso) * 100.0 / nullif(sum(r2.pedidos), 0) a,
                   coalesce((select sum(n) from public.pedidos_resumo_cancel x where x.cidade = p_cidade and x.dia = pd.dia), 0) * 100.0
                     / nullif(sum(r2.pedidos) + coalesce((select sum(n) from public.pedidos_resumo_cancel x where x.cidade = p_cidade and x.dia = pd.dia), 0), 0) c,
                   (select count(distinct chave) from public.pedidos_resumo_entregador e where e.cidade = p_cidade and e.dia = pd.dia) ent
              from unnest(refs) pd(dia) join public.pedidos_resumo r2 on r2.cidade = p_cidade and r2.dia = pd.dia group by pd.dia) z),
    -- horário sugerido para combinar: onde as rotas saem maiores que o alvo; senão, o de mais atrasos
    'sugerido', (select jsonb_build_object('hora', (e->>'hora')::int, 'rota', (e->>'rota')::numeric, 'atraso_pct', (e->>'atraso_pct')::numeric,
                                           'por', case when (e->>'rota')::numeric > pm.rota_alvo then 'rota' else 'atraso' end)
                   from jsonb_array_elements(ref_h) e where (e->>'pedidos')::numeric >= 5
                  order by ((e->>'rota')::numeric > pm.rota_alvo) desc, (e->>'rota')::numeric * (e->>'pedidos')::numeric desc nulls last, (e->>'atraso_pct')::numeric desc nulls last limit 1),
    -- motivos dos atrasos e dos cancelamentos (o dia; no futuro, as referências)
    'motivos', (select jsonb_build_object('atrasos', sum(atraso), 'entregador', sum(at_entregador), 'loja', sum(at_loja), 'aceite', sum(at_aceite),
                                          'rota', sum(at_rota), 'outras', sum(at_outras))
                  from public.pedidos_resumo where cidade = p_cidade and (case when futuro then dia = any (refs) else dia = p_dia end)),
    'cancelados', (select coalesce(jsonb_object_agg(etapa, n), '{}') from (select etapa, sum(n) n from public.pedidos_resumo_cancel
                    where cidade = p_cidade and (case when futuro then dia = any (refs) else dia = p_dia end) group by 1) z),
    -- Movimento da cidade: o mesmo dia da semana passada
    'movimento', (select jsonb_build_object('dia', sp, 'pedidos', sum(r3.pedidos), 'sla', round(100 - sum(r3.atraso) * 100.0 / nullif(sum(r3.pedidos), 0), 1),
                    'assoc', round(sum(r3.soma_associar) / nullif(sum(r3.n_associar), 0), 1),
                    'pior_hora', (select hora from public.pedidos_resumo_hora where cidade = p_cidade and dia = sp and pedidos >= 5 order by atraso * 1.0 / pedidos desc limit 1),
                    'pior_hora_pct', (select round(atraso * 100.0 / pedidos, 1) from public.pedidos_resumo_hora where cidade = p_cidade and dia = sp and pedidos >= 5 order by atraso * 1.0 / pedidos desc limit 1),
                    'causa', (select k from (values ('rota', sum(r3.at_rota)), ('entregador', sum(r3.at_entregador)), ('loja', sum(r3.at_loja)),
                                                    ('aceite', sum(r3.at_aceite)), ('outras', sum(r3.at_outras))) w(k, n) where n > 0 order by n desc limit 1),
                    'causa_pct', round((select max(n) from (values (sum(r3.at_rota)), (sum(r3.at_entregador)), (sum(r3.at_loja)), (sum(r3.at_aceite)), (sum(r3.at_outras))) w(n)) * 100.0
                                       / nullif(sum(r3.atraso), 0)))
                    from public.pedidos_resumo r3 where r3.cidade = p_cidade and r3.dia = sp));
  return r;
end $function$;

-- ---------------------------------------------------------------------------------------------------------------
-- conversao_aprovados: a parte dos aprovados que começa a entregar em até 14 dias, puxada para a média do estado
-- (e o estado para a geral) com peso 5. Provisória (poucos aprovados). Interna.
create or replace function public.conversao_aprovados(p_cidade text)
returns jsonb language sql stable security definer set search_path = public as $function$
  with apr as (
    select c.cidade, lower(c.id_app) id, min(e.em)::date aprovado_em
      from public.cadastros c join public.eventos e on e.cadastro_id = c.id and e.tipo = 'aprovado'
     where c.id_app is not null and c.status = 'aprovado' and (c.cidade in (select cm_.nome from public.cidades cm_))
     group by 1, 2),
  pri as (select lower(entregador_id) id, cidade, min(dia) primeiro from public.pedidos_resumo_entregador where entregador_id is not null group by 1, 2),
  base as (select a.cidade, right(a.cidade, 2) uf, a.aprovado_em, p.primeiro,
                  (public.hoje_brasilia() - a.aprovado_em) idade
             from apr a left join pri p on p.id = a.id and p.cidade = a.cidade
            where p.primeiro is null or p.primeiro >= a.aprovado_em),            -- sem quem já entregava antes
  pesos as (select cidade, uf,
                   case when primeiro is not null and primeiro <= aprovado_em + 14 then 1.0 else 0 end comecou,
                   case when primeiro is not null and primeiro <= aprovado_em + 14 then 1.0
                        when idade < 3 then 0.65 when idade < 7 then 0.81 when idade < 14 then 0.94 else 1.0 end peso
              from base),
  geral as (select sum(comecou) / nullif(sum(peso), 0) g from pesos),
  est as (select uf, (sum(comecou) + 5 * (select g from geral)) / nullif(sum(peso) + 5, 0) e from pesos group by uf),
  cid as (select cidade, uf, sum(comecou) comecaram, sum(peso) aprovados from pesos where cidade = p_cidade group by 1, 2)
  select jsonb_build_object('cidade', p_cidade,
           'aprovados', round(coalesce((select aprovados from cid), 0), 1), 'comecaram', coalesce((select comecaram from cid), 0)::int,
           'bruta', round((select comecaram / nullif(aprovados, 0) from cid) * 100),
           'estado', round(coalesce((select e from est where uf = right(p_cidade, 2)), (select g from geral)) * 100),
           'conversao', round(((coalesce((select comecaram from cid), 0) + 5 * coalesce((select e from est where uf = right(p_cidade, 2)), (select g from geral), 0.4))
                               / (coalesce((select aprovados from cid), 0) + 5)) * 100),
           'total_aprovados', (select round(sum(peso)) from pesos), 'provisorio', true);
$function$;

-- ---------------------------------------------------------------------------------------------------------------
-- entregadores_do_dia: os quadros "Para planejar o dia" (Ativos nesta semana, Bons para combinar, Começaram a rodar,
-- Entregadores novos). As horas de cada entregador vêm em {hora: entregas}, e a tela calcula o encaixe para a faixa
-- escolhida no mapa. Telefone nunca sai daqui.
create or replace function public.entregadores_do_dia(p_cidade text, p_dia date)
returns jsonb language plpgsql stable security definer set search_path = public as $function$
declare hoje date := public.hoje_brasilia(); ini_sem date := public.inicio_semana(public.hoje_brasilia()); ult date;
        conv jsonb; a_ini int; a_ant int; p_ini numeric; p_ant numeric; precisa int; faltam int; aprov int;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if p_cidade is null or p_cidade = '*' or not (p_cidade in (select cm_.nome from public.cidades cm_)) then
    return jsonb_build_object('vazio', true);
  end if;
  ult := (select max(dia) from public.pedidos_resumo_entregador where cidade = p_cidade);
  conv := public.conversao_aprovados(p_cidade);
  -- entregadores novos: 14 dias até o último dado contra os 14 anteriores
  select count(distinct chave) filter (where dia > ult - 14), count(distinct chave) filter (where dia <= ult - 14),
         sum(pedidos) filter (where dia > ult - 14), sum(pedidos) filter (where dia <= ult - 14)
    into a_ini, a_ant, p_ini, p_ant
    from public.pedidos_resumo_entregador where cidade = p_cidade and dia > ult - 28 and chave not like '?%';
  precisa := ceil(coalesce(a_ant, 0) * coalesce(p_ini / nullif(p_ant, 0), 1));
  faltam := greatest(0, precisa - coalesce(a_ini, 0));
  aprov := ceil(faltam / greatest(coalesce((conv->>'conversao')::numeric, 40), 5) * 100);
  return jsonb_build_object('cidade', p_cidade, 'dia', p_dia, 'ultimo_dado', ult, 'semana_de', ini_sem,
    -- Ativos nesta semana (terça a segunda)
    'ativos', (select coalesce(jsonb_agg(z order by (z->>'entregas')::int desc), '[]') from (
        select jsonb_build_object('id', max(e.entregador_id), 'nome', max(e.nome), 'entregas', sum(e.pedidos), 'dias', count(distinct e.dia),
                 'horas', (select coalesce(jsonb_object_agg(hora, n), '{}') from (select h.hora, sum(h.pedidos) n from public.pedidos_resumo_entregador_hora h
                            where h.cidade = p_cidade and h.chave = e.chave and h.dia >= ini_sem group by 1) hh)) z
          from public.pedidos_resumo_entregador e where e.cidade = p_cidade and e.dia >= ini_sem and e.chave not like '?%'
         group by e.chave order by sum(e.pedidos) desc limit 200) w),
    -- Bons para combinar: últimos 30 dias, com SLA, horas e restrição
    'bons', (select coalesce(jsonb_agg(z order by (z->>'entregas')::int desc), '[]') from (
        select jsonb_build_object('id', max(e.entregador_id), 'nome', max(e.nome), 'entregas', sum(e.pedidos),
                 'sla', round(100 - sum(e.atraso) * 100.0 / nullif(sum(e.pedidos), 0), 1), 'ultima', max(e.dia),
                 'horas', (select coalesce(jsonb_object_agg(hora, n), '{}') from (select h.hora, sum(h.pedidos) n from public.pedidos_resumo_entregador_hora h
                            where h.cidade = p_cidade and h.chave = e.chave and h.dia > coalesce(ult, hoje) - 30 group by 1) hh),
                 'restricao', (select jsonb_build_object('fim', b.fim, 'preventiva', b.preventiva) from public.bloqueios b
                                where lower(b.id_app) = lower(max(e.entregador_id)) and public.situacao_bloqueio(b) in ('bloqueado', 'encerramento')
                                order by b.fim desc nulls first limit 1),
                 'aprovado_em', (select min(ev.em)::date from public.cadastros c join public.eventos ev on ev.cadastro_id = c.id and ev.tipo = 'aprovado'
                                   where lower(c.id_app) = lower(max(e.entregador_id)))) z
          from public.pedidos_resumo_entregador e where e.cidade = p_cidade and e.dia > coalesce(ult, hoje) - 30 and e.chave not like '?%'
         group by e.chave order by sum(e.pedidos) desc limit 60) w),
    -- Começaram a rodar: aprovados nos últimos 30 dias com a 1ª entrega nesta semana; e os que ainda não entregaram
    'comecaram', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'nome', a.nome, 'aprovado_em', a.aprovado_em, 'primeira', a.primeira,
                    'entregas', a.entregas) order by a.primeira), '[]')
                  from (select c.id_app id, coalesce(c.nome, (select nome from public.entregadores en where en.id_app = lower(c.id_app))) nome,
                               min(ev.em)::date aprovado_em,
                               (select min(dia) from public.pedidos_resumo_entregador e where lower(e.entregador_id) = lower(c.id_app) and e.cidade = p_cidade) primeira,
                               (select sum(pedidos) from public.pedidos_resumo_entregador e where lower(e.entregador_id) = lower(c.id_app) and e.cidade = p_cidade) entregas
                          from public.cadastros c join public.eventos ev on ev.cadastro_id = c.id and ev.tipo = 'aprovado'
                         where c.cidade = p_cidade and c.status = 'aprovado' and c.id_app is not null
                         group by c.id, c.id_app, c.nome having min(ev.em)::date > hoje - 30) a
                 where a.primeira >= ini_sem),
    'sem_primeira', (select count(*) from (select c.id_app, min(ev.em)::date ap from public.cadastros c join public.eventos ev on ev.cadastro_id = c.id and ev.tipo = 'aprovado'
                       where c.cidade = p_cidade and c.status = 'aprovado' and c.id_app is not null group by c.id, c.id_app having min(ev.em)::date > hoje - 30) a
                     where not exists (select 1 from public.pedidos_resumo_entregador e where lower(e.entregador_id) = lower(a.id_app))),
    -- Entregadores novos
    'novos', jsonb_build_object(
        'comecaram', (select count(*) from (select chave, min(dia) d from public.pedidos_resumo_entregador where cidade = p_cidade and chave not like '?%' group by 1) z
                       where z.d > ult - 14 and z.d > (select min(dia) from public.pedidos_resumo_entregador where cidade = p_cidade) + 14),
        'comecaram_antes', (select count(*) from (select chave, min(dia) d from public.pedidos_resumo_entregador where cidade = p_cidade and chave not like '?%' group by 1) z
                       where z.d > ult - 28 and z.d <= ult - 14 and z.d > (select min(dia) from public.pedidos_resumo_entregador where cidade = p_cidade) + 14),
        'pararam', (select count(*) from (select chave, max(dia) d from public.pedidos_resumo_entregador where cidade = p_cidade and chave not like '?%' and dia > ult - 28 group by 1) z
                       where z.d <= ult - 14),
        'ativos', a_ini, 'ativos_antes', a_ant, 'saldo', coalesce(a_ini, 0) - coalesce(a_ant, 0),
        'demanda_pct', round((p_ini / nullif(p_ant, 0) - 1) * 100),
        'faltam', faltam, 'aprovacoes', aprov, 'por_semana', ceil(aprov / 2.0), 'conversao', conv,
        'semanas', (select coalesce(jsonb_agg(jsonb_build_object('semana', s.ini, 'comecaram', s.c, 'pararam', s.p) order by s.ini), '[]') from (
                      select w.ini,
                             (select count(*) from (select chave, min(dia) d from public.pedidos_resumo_entregador where cidade = p_cidade and chave not like '?%' group by 1) z
                               where z.d between w.ini and w.ini + 6 and z.d > (select min(dia) from public.pedidos_resumo_entregador where cidade = p_cidade) + 14) c,
                             (select count(*) from (select chave, max(dia) d from public.pedidos_resumo_entregador where cidade = p_cidade and chave not like '?%' group by 1) z
                               where z.d between w.ini and w.ini + 6 and z.d <= ult - 14) p
                        from (select public.inicio_semana(ult) - 7 * k ini from generate_series(0, 7) k) w) s)));
end $function$;

-- ---------------------------------------------------------------------------------------------------------------
grant execute on function public.detalhe_dia_calendario(text, date), public.entregadores_do_dia(text, date) to authenticated;
revoke execute on function public.resumir_pedidos_hora(), public.conversao_aprovados(text) from public, anon, authenticated;
