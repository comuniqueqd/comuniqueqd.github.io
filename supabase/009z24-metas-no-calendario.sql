-- 009z24 "Metas no calendário" (28/11/2026, pedido do usuário)
-- As metas do mês da empresa (planilha "Metas Log 2026", fora do repositório: os números são carregados por um SQL privado
-- ou pela tela, por um moderador das restrições). No Calendário, cada dia ganha:
--   +1 ponto se a % de entregas em até 30 min (chamado → entregue) ficou abaixo da meta de tempo do mês;
--   +1 ponto se a % de cancelamentos passou da meta do mês.
-- Dia que ainda vai acontecer: conta pelo mesmo dia da semana passada. Os níveis continuam os mesmos (decisão do usuário).
-- A meta de entregas é um total do mês da empresa toda e fica de fora dos pontos (todo dia ficaria abaixo).
-- Calendário ganha "Todas as cidades" (p_cidade = '*'): as cidades da Regras de equipe somadas.
-- Feriados (pedido do usuário): +1 ponto no dia de feriado. Nacionais calculados aqui (inclusive Carnaval, Sexta-feira Santa e
-- Corpus Christi, pela Páscoa); estaduais numa lista fixa dos estados das cidades (PE, SE, BA, AL, PB); municipais cadastrados
-- no Calendário por monitorador ou moderador das restrições. Em "Todas as cidades" só os nacionais dão ponto.
-- O detalhe do dia avisa quando o mesmo dia da semana passada ou do mês passado foi feriado (a comparação pode enganar).
-- Pode rodar de novo.

create table if not exists public.metas_mes (
  mes date primary key check (mes = date_trunc('month', mes)::date),
  tempo_pct numeric check (tempo_pct between 0 and 100),   -- % de entregas em até 30 min
  canc_pct numeric check (canc_pct between 0 and 100),     -- % de cancelamentos
  por_nome text,
  em timestamptz not null default now());
alter table public.metas_mes enable row level security;

-- ---------- feriados ----------
create table if not exists public.feriados (
  id uuid primary key default gen_random_uuid(),
  dia date,                 -- feriado de um ano só
  mes_dia text check (mes_dia ~ '^\d{2}-\d{2}$'),  -- todo ano (MM-DD)
  uf text,                  -- estadual
  cidade text,              -- municipal (CIDADE - UF)
  nome text not null check (length(btrim(nome)) between 2 and 80),
  por_nome text,
  em timestamptz not null default now(),
  check ((dia is null) <> (mes_dia is null)),
  check ((uf is null) <> (cidade is null)));
alter table public.feriados enable row level security;
create unique index if not exists feriados_estaduais_uidx on public.feriados (uf, mes_dia) where uf is not null;
insert into public.feriados (mes_dia, uf, nome) values
  ('03-06', 'PE', 'Data Magna de Pernambuco'),
  ('07-08', 'SE', 'Emancipação Política de Sergipe'),
  ('07-02', 'BA', 'Independência da Bahia'),
  ('06-24', 'AL', 'São João'),
  ('06-29', 'AL', 'São Pedro'),
  ('09-16', 'AL', 'Emancipação Política de Alagoas'),
  ('08-05', 'PB', 'Fundação do Estado da Paraíba')
on conflict (uf, mes_dia) where uf is not null do nothing;

-- domingo de Páscoa (algoritmo de Meeus/Jones/Butcher, calendário gregoriano)
create or replace function public.pascoa(p_ano integer)
returns date language plpgsql immutable as $$
declare a int; b int; c int; d int; e int; f int; g int; h int; i int; k int; l int; m int; mes int; dia int;
begin
  a := p_ano % 19; b := p_ano / 100; c := p_ano % 100; d := b / 4; e := b % 4; f := (b + 8) / 25; g := (b - f + 1) / 3;
  h := (19 * a + b - d - g + 15) % 30; i := c / 4; k := c % 4; l := (32 + 2 * e + 2 * i - h - k) % 7;
  m := (a + 11 * h + 22 * l) / 451; mes := (h + l - 7 * m + 114) / 31; dia := ((h + l - 7 * m + 114) % 31) + 1;
  return make_date(p_ano, mes, dia);
end $$;

-- nomes dos feriados do dia na cidade ('*' = só os nacionais); nulo = dia comum
create or replace function public.feriado_do_dia(p_cidade text, p_dia date)
returns text language sql stable security definer set search_path = public as $$
  with pa as (select public.pascoa(extract(year from p_dia)::int) d),
  n(dia, nome) as (values
    (make_date(extract(year from p_dia)::int, 1, 1), 'Confraternização Universal'),
    ((select d from pa) - 48, 'Carnaval'), ((select d from pa) - 47, 'Carnaval'),
    ((select d from pa) - 2, 'Sexta-feira Santa'),
    (make_date(extract(year from p_dia)::int, 4, 21), 'Tiradentes'),
    (make_date(extract(year from p_dia)::int, 5, 1), 'Dia do Trabalho'),
    ((select d from pa) + 60, 'Corpus Christi'),
    (make_date(extract(year from p_dia)::int, 9, 7), 'Independência do Brasil'),
    (make_date(extract(year from p_dia)::int, 10, 12), 'Nossa Senhora Aparecida'),
    (make_date(extract(year from p_dia)::int, 11, 2), 'Finados'),
    (make_date(extract(year from p_dia)::int, 11, 15), 'Proclamação da República'),
    (make_date(extract(year from p_dia)::int, 11, 20), 'Dia da Consciência Negra'),
    (make_date(extract(year from p_dia)::int, 12, 25), 'Natal')),
  todos as (select nome from n where dia = p_dia
            union all
            select f.nome from public.feriados f
             where p_cidade is distinct from '*'
               and (f.dia = p_dia or f.mes_dia = to_char(p_dia, 'MM-DD'))
               and (f.cidade = p_cidade or f.uf = split_part(p_cidade, ' - ', 2)))
  select string_agg(distinct nome, ' · ') from todos;
$$;

create or replace function public.feriados_da_cidade(p_cidade text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'dia', dia, 'mes_dia', mes_dia, 'nome', nome, 'estadual', uf is not null, 'por', por_nome)
            order by coalesce(mes_dia, to_char(dia, 'MM-DD')), dia), '[]')
            from public.feriados where cidade = p_cidade or uf = split_part(p_cidade, ' - ', 2));
end $$;

create or replace function public.salvar_feriado(p_cidade text, p_dia date, p_nome text, p_todo_ano boolean default true)
returns uuid language plpgsql security definer set search_path = public as $$
declare novo uuid;
begin
  perform public.exigir_bloq('moderador', 'monitorador');
  if p_dia is null then raise exception 'Escolha o dia do feriado.'; end if;
  if not public.cidade_monitorada(upper(btrim(p_cidade))) then raise exception 'Escolha uma cidade da Regras de equipe.'; end if;
  if length(btrim(coalesce(p_nome, ''))) < 2 then raise exception 'Escreva o nome do feriado.'; end if;
  insert into public.feriados (dia, mes_dia, cidade, nome, por_nome)
  values (case when p_todo_ano then null else p_dia end, case when p_todo_ano then to_char(p_dia, 'MM-DD') end,
          upper(btrim(p_cidade)), left(btrim(p_nome), 80), public.nome_de(auth.uid()))
  returning id into novo;
  return novo;
end $$;

create or replace function public.excluir_feriado(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.exigir_bloq('moderador', 'monitorador');
  if exists (select 1 from public.feriados where id = p_id and uf is not null) then raise exception 'Os feriados estaduais não se apagam por aqui.'; end if;
  delete from public.feriados where id = p_id and cidade is not null;
end $$;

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
                 public.feriado_do_dia(cid, d.dia) feriado, public.feriado_do_dia(cid, d.dia - 7) s_feriado,
                 public.feriado_do_dia(cid, (d.dia - interval '1 month')::date) m_feriado,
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
                 (coalesce(case when x.futuro then x.s_canc else x.canc_pct end > x.meta_canc, false))::int p_meta_canc,
                 (x.feriado is not null)::int p_feriado
            from x),
    pt as (select pts.*, p_clima + p_tempo + p_canc + p_meta_tempo + p_meta_canc + p_feriado total from pts)
    select jsonb_build_object('cidade', cid, 'mes', ini, 'hoje', hoje, 'ultimo_dado', ult,
      'todas', todas,
      'clima_em', (select max(buscado_em) from public.clima_dia where cidade = cid),
      'tem_chave', (select clima_chave is not null from public.parametros_monitor where unico),
      'cidades', (select coalesce(jsonb_agg(c order by c), '[]') from (select distinct cidade c from public.pedidos_resumo where public.cidade_monitorada(cidade)) z),
      'media', (select jsonb_build_object('tempo', round(tempo, 1), 'canc_pct', round(canc_pct, 1)) from media),
      'dias', jsonb_agg(jsonb_build_object('dia', p.dia, 'futuro', p.futuro, 'pontos', p.total,
          'p_clima', p.p_clima, 'p_tempo', p.p_tempo, 'p_canc', p.p_canc, 'p_meta_tempo', p.p_meta_tempo, 'p_meta_canc', p.p_meta_canc,
          'p_feriado', p.p_feriado, 'feriado', p.feriado, 's_feriado', p.s_feriado, 'm_feriado', p.m_feriado,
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
revoke all on function public.feriado_do_dia(text, date) from public, anon, authenticated;
grant execute on function public.feriados_da_cidade(text) to authenticated;
grant execute on function public.salvar_feriado(text, date, text, boolean) to authenticated;
grant execute on function public.excluir_feriado(uuid) to authenticated;
