-- 0.12.0 "Calendário mais útil" (spec docs/specs/inicio-ficha-calendario.md, parte F, itens 1, 2, 3, 5 e 9).
-- Rodar inteiro no SQL Editor do Supabase, depois da v0.11.0. Pode rodar de novo; não apaga dados.
--   1. Voltam de restrição: quem volta em cada dia e a que horas.
--   2. Convocação pronta: as horas sem gente do dia e quem costuma rodar nelas; combinar vários de uma vez.
--   3. Dia parecido: o dia passado mais parecido com um dia que ainda vai acontecer, e como ele foi.
--   5. Clima por hora: a previsão guardada em blocos de 3 horas.
--   9. Resumo da semana: os números da semana contra a anterior e a meta.
-- Nenhuma função daqui muda os pontos nem o nível dos dias (monitor_calendario fica igual).

-- ---------- clima por hora ----------
alter table public.clima_dia add column if not exists horas jsonb;   -- [{h, chance, mm}]: h = começo do bloco de 3 horas

create or replace function public.salvar_clima(p_cidade text, p_itens jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if jsonb_typeof(p_itens) is distinct from 'array' or jsonb_array_length(p_itens) > 10 then raise exception 'Previsão inválida.'; end if;
  insert into public.clima_dia as c (cidade, dia, chance, chuva_mm, descricao, das, ate, horas)
  select upper(btrim(p_cidade)), x.dia, least(greatest(x.chance, 0), 100), least(greatest(x.chuva_mm, 0), 500), left(x.descricao, 80), left(x.das, 10), left(x.ate, 10),
         case when jsonb_typeof(x.horas) = 'array' and jsonb_array_length(x.horas) between 1 and 8 then
           (select jsonb_agg(jsonb_build_object('h', h.h, 'chance', least(greatest(coalesce(h.chance, 0), 0), 100), 'mm', least(greatest(coalesce(h.mm, 0), 0), 200)) order by h.h)
              from jsonb_to_recordset(x.horas) h(h integer, chance integer, mm numeric) where h.h between 0 and 23) end
    from jsonb_to_recordset(p_itens) x(dia date, chance integer, chuva_mm numeric, descricao text, das text, ate text, horas jsonb)
   where x.dia between public.hoje_brasilia() - 1 and public.hoje_brasilia() + 7
  on conflict (cidade, dia) do update set chance = excluded.chance, chuva_mm = excluded.chuva_mm, descricao = excluded.descricao,
         das = excluded.das, ate = excluded.ate, horas = coalesce(excluded.horas, c.horas), buscado_em = now();
end $$;

-- ---------- voltam de restrição ----------
-- Quem tem a última restrição terminando entre os dois dias (Brasília). Fica de fora quem não tem prazo para voltar
-- (preventiva, encerramento), quem foi liberado antes e a infração leve. Interna.
create or replace function public.voltas_de_restricao(p_cidade text, p_de date, p_ate date)
returns table (dia date, id_app text, bloqueio_id uuid, fim timestamptz)
language sql stable security definer set search_path = public as $$
  with a as (select b.id, lower(b.id_app) ida, b.cidade, b.fim
               from public.bloqueios b
              where not b.leve and b.liberado_em is null
                and (b.fim is null or b.fim >= (p_de::timestamp at time zone 'America/Sao_Paulo'))),
       u as (select distinct on (a.ida) a.* from a order by a.ida, a.fim desc nulls first)
  select (u.fim at time zone 'America/Sao_Paulo')::date, u.ida, u.id, u.fim
    from u
   where u.fim is not null and (u.fim at time zone 'America/Sao_Paulo')::date between p_de and p_ate
     and (u.cidade = p_cidade or (p_cidade = '*' and u.cidade in (select cm_.nome from public.cidades cm_)))
$$;

-- As etiquetas do mês: quantos voltam em cada dia (de hoje em diante) e a previsão por hora.
create or replace function public.calendario_etiquetas(p_cidade text, p_mes date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid text := upper(btrim(coalesce(p_cidade, ''))); hoje date := public.hoje_brasilia();
        ini date := date_trunc('month', coalesce(p_mes, hoje))::date; fim date := (date_trunc('month', coalesce(p_mes, hoje)) + interval '1 month - 1 day')::date;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if cid <> '*' and not (cid in (select cm_.nome from public.cidades cm_)) then return jsonb_build_object('dias', '{}'::jsonb); end if;
  return jsonb_build_object('cidade', cid, 'mes', ini,
    'clima_horas_em', (select max(c.buscado_em) from public.clima_dia c where c.cidade = cid and c.horas is not null),
    'dias', coalesce((select jsonb_object_agg(d.dia, jsonb_strip_nulls(jsonb_build_object('voltam', v.n, 'horas', c.horas)))
       from (select generate_series(greatest(ini, hoje), fim, interval '1 day')::date dia) d
       left join (select z.dia, count(*) n from public.voltas_de_restricao(cid, greatest(ini, hoje), fim) z group by z.dia) v on v.dia = d.dia
       left join public.clima_dia c on c.cidade = cid and c.dia = d.dia
      where v.n is not null or c.horas is not null), '{}'::jsonb));
end $$;

-- Quem volta num dia, com a restrição (para a mensagem) e o que a pessoa costuma fazer na cidade.
create or replace function public.voltam_no_dia(p_cidade text, p_dia date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid text := upper(btrim(coalesce(p_cidade, ''))); ult date;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if p_dia is null or p_dia < public.hoje_brasilia() or not (cid in (select cm_.nome from public.cidades cm_)) then return '[]'::jsonb; end if;
  ult := (select max(pd.dia) from public.pedidos_dia pd where pd.cidade = cid);
  return coalesce((select jsonb_agg(jsonb_build_object('id', v.id_app, 'fim', v.fim, 'ja_voltou', v.fim <= now(),
        'nome', coalesce(public.nome_do_id(v.id_app), b.nome_entregador, e.nome), 'restricao', public.json_bloqueio(b),
        'entregas', e.entregas, 'sla', e.sla,
        'combinado', exists (select 1 from public.planejamento_combinados c where c.cidade = cid and c.dia = p_dia and c.id_app = v.id_app)) order by v.fim, v.id_app)
      from public.voltas_de_restricao(cid, p_dia, p_dia) v
      join public.bloqueios b on b.id = v.bloqueio_id
      left join lateral (select max(r.nome) nome, sum(r.pedidos) entregas, round(100 - sum(r.atraso) * 100.0 / nullif(sum(r.pedidos), 0), 1) sla
                           from public.pedidos_resumo_entregador r where r.cidade = cid and lower(r.chave) = v.id_app and r.dia > ult - 30) e on true), '[]'::jsonb);
end $$;

-- ---------- convocação pronta ----------
-- Horas sem gente do dia: nos últimos 4 dias iguais da semana, a hora (com 5 pedidos ou mais) em que o tempo até associar
-- ou o tamanho da rota passou do alvo; até 4 horas, as de mais pedidos. Horas seguidas viram uma faixa.
-- Em cada faixa, quem rodou nela em 2 dias ou mais dos últimos 28 com dados, sem quem estará com restrição, já está
-- combinado ou é dedicado nesse dia.
create or replace function public.convocacao_do_dia(p_cidade text, p_dia date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid text := upper(btrim(coalesce(p_cidade, ''))); pm public.parametros_monitor; ult date; refs date[];
begin
  perform public.exigir_bloq('moderador', 'monitorador');
  if p_dia is null or p_dia < public.hoje_brasilia() or not (cid in (select cm_.nome from public.cidades cm_)) then return jsonb_build_object('faixas', '[]'::jsonb); end if;
  select * into pm from public.parametros_monitor where unico;
  ult := (select max(h.dia) from public.pedidos_resumo_hora h where h.cidade = cid and h.dia < public.hoje_brasilia());
  select coalesce(array_agg(z.dia), '{}') into refs from (
    select distinct h.dia from public.pedidos_resumo_hora h
     where h.cidade = cid and h.dia <= ult and h.dia > ult - 35 and extract(dow from h.dia) = extract(dow from p_dia) order by h.dia desc limit 4) z;
  return jsonb_build_object('cidade', cid, 'dia', p_dia, 'semanas', coalesce(array_length(refs, 1), 0), 'faixas', coalesce((
    with hs as (select h.hora, avg(h.pedidos) pedidos, avg(h.entregadores) ent, sum(h.soma_associar) / nullif(sum(h.n_associar), 0) assoc,
                       sum(h.pedidos)::numeric / nullif(sum(h.saidas), 0) rota, sum(h.saidas)::numeric / nullif(sum(h.entregadores), 0) rotas_ent
                  from public.pedidos_resumo_hora h where h.cidade = cid and h.dia = any (refs) group by h.hora),
         -- a mesma conta do "precisa" da Previsão para o dia (detalhe_dia_calendario), menos os que costumam rodar
         ruins as (select hs.*, greatest(1, ceil(hs.pedidos / pm.rota_alvo / greatest(hs.rotas_ent, 0.5)) - round(hs.ent), public.ent_suficientes(hs.pedidos) - round(hs.ent))::int falta
                     from hs where hs.pedidos >= 5 and (coalesce(hs.assoc, 0) > pm.assoc_alvo or coalesce(hs.rota, 0) > pm.rota_alvo)
                    order by hs.pedidos desc, hs.hora limit 4),
         g as (select r.*, r.hora - row_number() over (order by r.hora) grp from ruins r),
         f as (select min(g.hora)::int de, max(g.hora)::int + 1 ate, max(g.falta) falta, round(max(g.assoc), 1) assoc, sum(g.pedidos) pedidos from g group by g.grp),
         fora as (select lower(b.id_app) ida, b.fim from public.bloqueios b where b.liberado_em is null and not b.leve and (b.fim is null or b.fim > now()))
    select jsonb_agg(jsonb_build_object('de', f.de, 'ate', f.ate, 'falta', f.falta, 'assoc', f.assoc,
             'quem', (select coalesce(jsonb_agg(q.j order by q.dias desc, q.entregas desc, q.ida), '[]'::jsonb) from (
                 select z.ida, z.dias, z.entregas, jsonb_build_object('id', z.id, 'nome', coalesce(public.nome_do_id(z.ida), z.nome), 'dias', z.dias, 'entregas', z.entregas,
                          'sla', (select round(100 - sum(e.atraso) * 100.0 / nullif(sum(e.pedidos), 0), 1) from public.pedidos_resumo_entregador e
                                   where e.cidade = cid and lower(e.chave) = z.ida and e.dia > ult - 28),
                          'volta', (select max(o.fim) from fora o where o.ida = z.ida)) j
                   from (select lower(h.chave) ida, max(h.entregador_id) id, max(h.nome) nome, count(distinct h.dia) dias, sum(h.pedidos) entregas
                           from public.pedidos_resumo_entregador_hora h
                          where h.cidade = cid and h.dia > ult - 28 and h.dia <= ult and h.hora >= f.de and h.hora < f.ate and h.pedidos > 0 and h.chave not like '?%'
                          group by lower(h.chave) having count(distinct h.dia) >= 2) z
                  where not exists (select 1 from fora o where o.ida = z.ida and (o.fim is null or o.fim > ((p_dia + make_interval(hours => f.de)) at time zone 'America/Sao_Paulo')))
                    and not exists (select 1 from public.planejamento_combinados c where c.cidade = cid and c.dia = p_dia and c.id_app = z.ida)
                    and not exists (select 1 from public.entregadores_dedicados d where lower(d.id_app) = z.ida and public.dedicado_no_dia(d, p_dia))
                  order by z.dias desc, z.entregas desc, z.ida limit 20) q)) order by f.pedidos desc, f.de)
      from f), '[]'::jsonb));
end $$;

-- Quem aceitou a convocação entra nos combinados de uma vez, no mesmo horário e sem valor (o valor se ajusta em cada um).
-- Não mexe em quem já está combinado no dia; pula quem ainda estará com restrição no começo do horário.
create or replace function public.combinar_em_lote(p_cidade text, p_dia date, p_ids text[], p_de int, p_ate int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare cid text := public.preparar_planejamento(p_cidade, p_dia); idn text; feitos int := 0; ja text[] := '{}'; restritos text[] := '{}';
        turno text := case when p_de = 10 and p_ate = 14 then 'manha' when p_de = 14 and p_ate = 18 then 'tarde' when p_de = 18 and p_ate = 23 then 'noite' when p_de = 10 and p_ate = 23 then 'dia' else 'outro' end;
begin
  if coalesce(array_length(p_ids, 1), 0) = 0 then raise exception 'Marque pelo menos um entregador.'; end if;
  if array_length(p_ids, 1) > 40 then raise exception 'Entregadores demais de uma vez.'; end if;
  for idn in select distinct lower(btrim(x)) from unnest(p_ids) x where btrim(coalesce(x, '')) <> '' loop
    if exists (select 1 from public.planejamento_combinados c where c.cidade = cid and c.dia = p_dia and c.id_app = idn) then
      ja := ja || idn;
    elsif exists (select 1 from public.bloqueios b where lower(b.id_app) = idn and not b.leve and b.liberado_em is null
                    and (b.fim is null or b.fim > greatest(now(), (p_dia + make_interval(hours => coalesce(p_de, 0))) at time zone 'America/Sao_Paulo'))) then
      restritos := restritos || coalesce(public.nome_do_id(idn), idn);
    else
      perform public.combinar_entregador(cid, p_dia, idn, turno, p_de, p_ate);
      feitos := feitos + 1;
    end if;
  end loop;
  return jsonb_build_object('feitos', feitos, 'ja', coalesce(array_length(ja, 1), 0), 'restritos', to_jsonb(restritos));
end $$;

-- ---------- dia parecido ----------
-- Entre os últimos 70 dias com dados inteiros, o mesmo dia da semana mais parecido: feriado (pesa 3), chuva prevista
-- (pesa 2 por degrau) e volume de pedidos perto do esperado (a média dos últimos 4). Empate: o mais recente.
create or replace function public.dia_parecido(p_cidade text, p_dia date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid text := upper(btrim(coalesce(p_cidade, ''))); hoje date := public.hoje_brasilia(); esperado numeric; fer text; ch int; r jsonb;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if p_dia is null or p_dia < hoje or not (cid in (select cm_.nome from public.cidades cm_)) then return null; end if;
  fer := public.feriado_do_dia(cid, p_dia);
  ch := (select case when c.chance is null and c.chuva_mm is null then null when c.chance >= 70 or c.chuva_mm >= 5 then 2 when c.chance >= 40 or c.chuva_mm >= 1 then 1 else 0 end
           from public.clima_dia c where c.cidade = cid and c.dia = p_dia);
  with t as (select s.dia, sum(s.pedidos) pedidos, sum(s.atraso) atraso, avg(sum(s.pedidos)) over (order by s.dia rows between 14 preceding and 1 preceding) media
               from public.pedidos_resumo s where s.cidade = cid and s.dia >= hoje - 90 and s.dia < hoje group by s.dia),
       c0 as (select t.* from t where t.dia >= hoje - 70 and extract(dow from t.dia) = extract(dow from p_dia) and (t.media is null or t.pedidos >= t.media * 0.5)),
       ex as (select avg(y.pedidos) p from (select pedidos from c0 order by dia desc limit 4) y),
       c1 as (select c0.*, public.feriado_do_dia(cid, c0.dia) feriado, cl.chance,
                     case when cl.chance is null and cl.chuva_mm is null then null when cl.chance >= 70 or cl.chuva_mm >= 5 then 2 when cl.chance >= 40 or cl.chuva_mm >= 1 then 1 else 0 end chuva
                from c0 left join public.clima_dia cl on cl.cidade = cid and cl.dia = c0.dia),
       m as (select c1.*, ex.p, 3 * ((c1.feriado is not null) <> (fer is not null))::int
                    + case when ch is null then 0 when c1.chuva is null then 1 else 2 * abs(c1.chuva - ch) end
                    + 5 * abs(c1.pedidos / nullif(ex.p, 0) - 1) dist from c1, ex order by dist, c1.dia desc limit 1)
  select jsonb_build_object('dia', m.dia, 'pedidos', m.pedidos, 'esperado', round(m.p), 'feriado', m.feriado, 'mesmo_feriado', (m.feriado is not null) = (fer is not null),
           'chuva', m.chuva, 'chance', m.chance, 'chuva_dia', ch, 'mesma_chuva', case when ch is null or m.chuva is null then null else m.chuva = ch end,
           'sla', round(100 - m.atraso * 100.0 / nullif(m.pedidos, 0), 1),
           'pior', (select jsonb_build_object('hora', h.hora, 'assoc', round(h.soma_associar / h.n_associar, 1)) from public.pedidos_resumo_hora h
                     where h.cidade = cid and h.dia = m.dia and h.pedidos >= 5 and h.n_associar > 0 order by h.soma_associar / h.n_associar desc, h.hora limit 1),
           'cancelados', k.n, 'canc_pct', round(k.n * 100.0 / nullif(m.pedidos + k.n, 0), 1))
    into r from m, lateral (select coalesce(sum(x.n), 0) n from public.pedidos_resumo_cancel x where x.cidade = cid and x.dia = m.dia) k;
  return r;
end $$;

-- ---------- resumo da semana ----------
-- Segunda a domingo. Só os dias que já têm os pedidos; a semana anterior é comparada nos mesmos dias. A meta de entregas
-- do mês entra na proporção desses dias.
create or replace function public.numeros_da_semana(p_cidade text, p_dia date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid text := upper(btrim(coalesce(p_cidade, ''))); ini date := public.semana_de(p_dia); hoje date := public.hoje_brasilia(); ult date; ds date[]; da date[];
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if p_dia is null or not (cid in (select cm_.nome from public.cidades cm_)) then return null; end if;
  select max(z.dia) into ult from (
    select s.dia, sum(s.pedidos) p, avg(sum(s.pedidos)) over (order by s.dia rows between 14 preceding and 1 preceding) m
      from public.pedidos_resumo s where s.cidade = cid group by s.dia) z where z.m is null or z.p >= z.m * 0.5;
  select coalesce(array_agg(distinct s.dia), '{}') into ds from public.pedidos_resumo s where s.cidade = cid and s.dia between ini and least(ini + 6, ult);
  select coalesce(array_agg(x - 7), '{}') into da from unnest(ds) x;
  return (with
    lados(lado, dias) as (values ('semana', ds), ('antes', da)),
    n as (select l.lado, p.pedidos, p.atraso, c.canc, e.ativos
            from lados l,
                 lateral (select sum(s.pedidos) pedidos, sum(s.atraso) atraso from public.pedidos_resumo s where s.cidade = cid and s.dia = any (l.dias)) p,
                 lateral (select coalesce(sum(x.n), 0) canc from public.pedidos_resumo_cancel x where x.cidade = cid and x.dia = any (l.dias)) c,
                 lateral (select count(distinct r.chave) ativos from public.pedidos_resumo_entregador r where r.cidade = cid and r.dia = any (l.dias) and r.chave not like '?%') e),
    j as (select n.lado, case when n.pedidos is null then null else jsonb_build_object('entregas', n.pedidos, 'no_prazo', round(100 - n.atraso * 100.0 / nullif(n.pedidos, 0), 1),
                   'cancelados', n.canc, 'canc_pct', round(n.canc * 100.0 / nullif(n.pedidos + n.canc, 0), 1), 'ativos', n.ativos) end v from n),
    mt as (select coalesce(mc.tempo_pct, mm.tempo_pct) tempo, coalesce(mc.canc_pct, mm.canc_pct) canc, mc.mes is not null da_cidade
             from (select date_trunc('month', coalesce(ds[array_upper(ds, 1)], ini))::date mes) q
             left join public.metas_mes mm on mm.mes = q.mes left join public.metas_cidade mc on mc.mes = q.mes and mc.cidade = cid),
    me as (select case when count(*) = count(mc.entregas) then round(sum(mc.entregas::numeric / extract(day from date_trunc('month', d) + interval '1 month - 1 day'))) end entregas
             from unnest(ds) d left join public.metas_cidade mc on mc.cidade = cid and mc.mes = date_trunc('month', d)::date)
    select jsonb_build_object('cidade', cid, 'inicio', ini, 'fim', ini + 6, 'hoje', hoje, 'dias', coalesce(array_length(ds, 1), 0), 'ate', ds[array_upper(ds, 1)],
      'semana', (select v from j where lado = 'semana'), 'antes', (select v from j where lado = 'antes'),
      'meta', (select jsonb_build_object('no_prazo', mt.tempo, 'canc_pct', mt.canc, 'da_cidade', mt.da_cidade, 'entregas', case when coalesce(array_length(ds, 1), 0) > 0 then me.entregas end) from mt, me)));
end $$;

-- ---------- modelos de mensagem (só entram se ainda não existirem) ----------
insert into public.modelos_mensagem (chave, grupo, tipo, opcao, titulo, texto, ordem) values
  ('convocacao', 'entregador', 'convocacao', 1, 'Convocação para um dia',
   'Olá, pessoal! Estamos precisando de entregadores em {cidade} {dia}, {horas}. É um horário com bastante pedido. Quem pode rodar? Responda esta mensagem para a gente contar com você.', 25),
  ('volta_restricao', 'entregador', 'volta_restricao', 1, 'Volta de restrição',
   'Olá, {nome}! A sua restrição temporária termina em {termino}. Depois desse horário, você já pode voltar a rodar em {cidade}. {contato_final}', 26)
on conflict (chave) do nothing;

-- ---------- permissões ----------
grant execute on function public.salvar_clima(text, jsonb) to authenticated;
grant execute on function public.calendario_etiquetas(text, date) to authenticated;
grant execute on function public.voltam_no_dia(text, date) to authenticated;
grant execute on function public.convocacao_do_dia(text, date) to authenticated;
grant execute on function public.combinar_em_lote(text, date, text[], int, int) to authenticated;
grant execute on function public.dia_parecido(text, date) to authenticated;
grant execute on function public.numeros_da_semana(text, date) to authenticated;
revoke execute on function public.calendario_etiquetas(text, date), public.voltam_no_dia(text, date), public.convocacao_do_dia(text, date),
  public.combinar_em_lote(text, date, text[], int, int), public.dia_parecido(text, date), public.numeros_da_semana(text, date) from public, anon;
revoke execute on function public.voltas_de_restricao(text, date, date) from public, anon, authenticated;
notify pgrst, 'reload schema';
