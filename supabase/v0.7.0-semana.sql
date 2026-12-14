-- 0.7.0 "A semana planejada" (banco). Pode rodar de novo. Roda depois da v0.6.2.
--  * Avisos para a equipe em faixas de 1 hora: várias convocações e pedidos de atenção no mesmo dia
--    (planejamento_faixas). A convocação é lembrada 1 hora antes, sem quantidade de entregadores
--    (é uma mensagem no grupo; os combinados são à parte).
--  * Repetir nas próximas semanas (2, 4 ou 8, ou até tirar): planejamento_repeticoes; os dias ganham as
--    faixas já gravadas (repetido), e tirar uma semana só marca "pulado".
--  * Citações por semana (domingo a sábado): citar em qualquer dia vai para a semana desse dia; a semana
--    tem observação própria (planejamento_semana) e "Salvar a semana".
--  * Horários graves (horas_graves) guardados na decisão do dia: "Atenção hoje" só com eles.
--  * Piores horários (até 3) no Movimento da cidade e na tela Tarefas para hoje.
--  * detalhe_semana_calendario: os 7 detalhes do dia numa chamada.

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------
create table if not exists public.planejamento_repeticoes (
  id uuid primary key default gen_random_uuid(),
  cidade text not null,
  dow smallint not null check (dow between 0 and 6),
  hora smallint not null check (hora between 0 and 23),
  tipo text not null check (tipo in ('convocacao', 'atencao')),
  desde date not null,
  ate date,
  por uuid,
  por_nome text,
  em timestamptz not null default now(),
  parada_em timestamptz
);
alter table public.planejamento_repeticoes enable row level security;

create table if not exists public.planejamento_faixas (
  id uuid primary key default gen_random_uuid(),
  cidade text not null,
  dia date not null,
  hora smallint not null check (hora between 0 and 23),
  tipo text not null check (tipo in ('convocacao', 'atencao')),
  repeticao_id uuid references public.planejamento_repeticoes (id) on delete set null,
  pulado boolean not null default false,
  avisado_em timestamptz,
  por uuid,
  por_nome text,
  em timestamptz not null default now(),
  unique (cidade, dia, hora, tipo)
);
alter table public.planejamento_faixas enable row level security;
create index if not exists planejamento_faixas_dia_idx on public.planejamento_faixas (dia, cidade);

create table if not exists public.planejamento_semana (
  cidade text not null,
  semana date not null,
  observacao text,
  por uuid,
  por_nome text,
  em timestamptz not null default now(),
  primary key (cidade, semana)
);
alter table public.planejamento_semana enable row level security;

-- citações: agora por semana (da_semana = citada na visão da semana; dia = o domingo)
alter table public.planejamento_citados add column if not exists semana date;
alter table public.planejamento_citados add column if not exists da_semana boolean not null default false;
update public.planejamento_citados set semana = dia - extract(dow from dia)::int where semana is null;
alter table public.planejamento_citados alter column semana set not null;
alter table public.planejamento_citados drop constraint if exists planejamento_citados_pkey;
alter table public.planejamento_citados drop constraint if exists planejamento_citados_quadro_check;
alter table public.planejamento_citados add constraint planejamento_citados_quadro_check
  check (quadro in ('jatemos', 'movimento', 'previsao', 'comecaram', 'bons', 'tarefas', 'novos', 'ativos'));
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'planejamento_citados_unico') then
    alter table public.planejamento_citados add constraint planejamento_citados_unico unique (cidade, dia, quadro, da_semana);
  end if;
end $$;
create index if not exists planejamento_citados_semana_idx on public.planejamento_citados (cidade, semana);

-- horários graves da decisão do dia
alter table public.avisos_calendario add column if not exists graves jsonb;

-- ---------------------------------------------------------------------------
-- Auxiliares
-- ---------------------------------------------------------------------------
create or replace function public.semana_de(d date)
returns date language sql immutable as $$ select d - extract(dow from d)::int $$;

-- horas com 5+ pedidos e atraso 5 pontos acima da média do dia e 30% acima (a regra do horário com mais problema)
create or replace function public.horas_graves(p_horas jsonb)
returns int[] language sql immutable as $$
  with h as (select (e->>'hora')::int hora, (e->>'pedidos')::numeric p, (e->>'atraso_pct')::numeric a
               from jsonb_array_elements(coalesce(p_horas, '[]')) e),
       m as (select sum(a * p) / nullif(sum(p), 0) m from h where a is not null)
  select coalesce(array_agg(hora order by hora), '{}') from h, m
   where p >= 5 and a is not null and a >= coalesce(m.m, 0) + 5 and a >= coalesce(m.m, 0) * 1.3
$$;

-- horas seguidas viram faixas {de, ate}
create or replace function public.faixas_de_horas(p_horas int[])
returns jsonb language sql immutable as $$
  select coalesce(jsonb_agg(jsonb_build_object('de', de, 'ate', ate) order by de), '[]') from (
    select min(h) de, max(h) + 1 ate from (select h, h - row_number() over (order by h) g from unnest(coalesce(p_horas, '{}')) h) z group by g) w
$$;

create or replace function public.faixas_json(p_cidade text, p_dia date)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'hora', f.hora, 'tipo', f.tipo, 'repetido', f.repeticao_id is not null,
           'repeticao_id', f.repeticao_id, 'repeticao_ate', r.ate, 'por_nome', f.por_nome, 'avisado', f.avisado_em is not null)
           order by f.hora, f.tipo), '[]')
    from public.planejamento_faixas f left join public.planejamento_repeticoes r on r.id = f.repeticao_id
   where f.cidade = p_cidade and f.dia = p_dia and not f.pulado
$$;

-- os campos antigos do planejamento (calendário, avisos ao suporte) seguem as faixas
create or replace function public.sincronizar_faixas(p_cidade text, p_dia date)
returns void language plpgsql security definer set search_path = public as $$
declare a_de int; a_ate int; c_de int; tem_a boolean; tem_c boolean;
begin
  select min(hora), max(hora) + 1, count(*) > 0 into a_de, a_ate, tem_a from public.planejamento_faixas
   where cidade = p_cidade and dia = p_dia and tipo = 'atencao' and not pulado;
  select min(hora), count(*) > 0 into c_de, tem_c from public.planejamento_faixas
   where cidade = p_cidade and dia = p_dia and tipo = 'convocacao' and not pulado;
  update public.planejamentos_dia
     set atencao_de = coalesce(a_de, c_de), atencao_ate = coalesce(a_ate, case when c_de is not null then c_de + 1 end),
         convocacao = tem_c, convocacao_hora = case when tem_c then greatest(c_de - 1, 0) end, convocacao_qtd = null,
         aviso_atencao = tem_a,
         reforco_de = case when coalesce(a_de, c_de) is not null then lpad(coalesce(a_de, c_de)::text, 2, '0') || ':00' end,
         reforco_ate = case when coalesce(a_ate, c_de + 1) is not null then lpad(least(coalesce(a_ate, c_de + 1), 23)::text, 2, '0')
                            || case when coalesce(a_ate, c_de + 1) = 24 then ':59' else ':00' end end,
         acoes = array(select a from unnest(acoes) a where a <> 'mensagem' and a <> 'aviso_geral')
                 || case when tem_c then array['mensagem'] else '{}' end || case when tem_a then array['aviso_geral'] else '{}' end,
         migrado = true
   where cidade = p_cidade and dia = p_dia;
end $$;

-- as repetições "até eu tirar" ganham as próximas 12 semanas
create or replace function public.estender_repeticoes()
returns void language plpgsql security definer set search_path = public as $$
declare r public.planejamento_repeticoes; d date; hoje date := public.hoje_brasilia(); lim date;
begin
  for r in select * from public.planejamento_repeticoes where parada_em is null and coalesce(ate, hoje + 84) >= hoje loop
    lim := least(coalesce(r.ate, hoje + 84), hoje + 84);
    d := greatest(r.desde, hoje);
    d := d + ((r.dow - extract(dow from d)::int + 7) % 7);
    while d <= lim loop
      insert into public.planejamentos_dia (cidade, dia, por, por_nome, migrado) values (r.cidade, d, r.por, r.por_nome, true) on conflict (cidade, dia) do nothing;
      insert into public.planejamento_faixas (cidade, dia, hora, tipo, repeticao_id, por, por_nome)
      values (r.cidade, d, r.hora, r.tipo, r.id, r.por, r.por_nome) on conflict (cidade, dia, hora, tipo) do nothing;
      if found then perform public.sincronizar_faixas(r.cidade, d); end if;
      d := d + 7;
    end loop;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Planejamento do dia: faixas, citações do dia e da semana
-- ---------------------------------------------------------------------------
create or replace function public.planejamento_json(p_cidade text, p_dia date, p_valores boolean)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when pl.cidade is null and not exists (select 1 from public.planejamento_combinados c where c.cidade = p_cidade and c.dia = p_dia)
                   and not exists (select 1 from public.planejamento_citados c where c.cidade = p_cidade and c.dia = p_dia and not c.da_semana)
                   and not exists (select 1 from public.planejamento_faixas f where f.cidade = p_cidade and f.dia = p_dia and not f.pulado)
              then null else jsonb_build_object(
    'cidade', p_cidade, 'dia', p_dia,
    'atencao_de', pl.atencao_de, 'atencao_ate', pl.atencao_ate,
    'convocar', pl.convocar, 'convocacao', coalesce(pl.convocacao, false), 'convocacao_hora', pl.convocacao_hora,
    'aviso_atencao', coalesce(pl.aviso_atencao, false), 'missao_cidade', coalesce('missao' = any (pl.acoes), false),
    'observacao', pl.observacao, 'por_nome', pl.por_nome, 'em', pl.em,
    'faixas', public.faixas_json(p_cidade, p_dia),
    'combinados', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'id_app', c.id_app, 'nome', coalesce(c.nome, public.nome_do_id(c.id_app)),
                       'turno', c.turno, 'de', c.de, 'ate', c.ate, 'por_nome', c.por_nome, 'em', c.em,
                       'com_valor', c.valor is not null,
                       'valor', case when p_valores then c.valor end, 'forma', case when p_valores then c.forma end,
                       'cobre', case when pl.atencao_de is null then null
                                     when c.de <= pl.atencao_de and c.ate >= pl.atencao_ate then 'atencao'
                                     when c.de < pl.atencao_ate and c.ate > pl.atencao_de then 'parte' else 'fora' end)
                     order by c.de, c.em), '[]')
                    from public.planejamento_combinados c where c.cidade = p_cidade and c.dia = p_dia),
    'citados', (select coalesce(jsonb_agg(jsonb_build_object('quadro', c.quadro, 'frase', c.frase, 'numeros', c.numeros, 'por_nome', c.por_nome, 'em', c.em)
                     order by c.em), '[]')
                  from public.planejamento_citados c where c.cidade = p_cidade and c.dia = p_dia and not c.da_semana),
    'semana', public.semana_de(p_dia),
    'citados_semana', (select coalesce(jsonb_agg(jsonb_build_object('quadro', c.quadro, 'frase', c.frase, 'dia', case when not c.da_semana then c.dia end,
                       'por_nome', c.por_nome, 'em', c.em) order by c.em), '[]')
                  from public.planejamento_citados c where c.cidade = p_cidade and c.semana = public.semana_de(p_dia)),
    'observacao_semana', (select s.observacao from public.planejamento_semana s where s.cidade = p_cidade and s.semana = public.semana_de(p_dia))) end
    from (select 1) um left join public.planejamentos_dia pl on pl.cidade = p_cidade and pl.dia = p_dia
$$;

-- a convocação e a atenção saíram daqui (são faixas); ficam a missão, o "convocar" da missão e a observação
create or replace function public.salvar_planejamento_dia(p_cidade text, p_dia date, p_atencao_de integer, p_atencao_ate integer,
  p_convocar integer, p_convocacao boolean, p_convocacao_hora integer, p_convocacao_qtd integer, p_aviso_atencao boolean,
  p_missao_cidade boolean, p_observacao text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare cid text := public.preparar_planejamento(p_cidade, p_dia);
begin
  if p_convocar is not null and (p_convocar < 0 or p_convocar > 500) then raise exception 'Quantidade de entregadores inválida.'; end if;
  update public.planejamentos_dia
     set convocar = p_convocar,
         acoes = array(select a from unnest(acoes) a where a <> 'missao') || case when coalesce(p_missao_cidade, false) then array['missao'] else '{}' end,
         observacao = left(nullif(btrim(coalesce(p_observacao, '')), ''), 600),
         por = auth.uid(), por_nome = public.nome_de(auth.uid()), em = now(), migrado = true
   where cidade = cid and dia = p_dia;
  perform public.sincronizar_faixas(cid, p_dia);
  return public.planejamento_json(cid, p_dia, true);
end $$;

-- marca ou tira faixas de 1 hora. p_itens = [{dia, hora, tipo}]. p_repetir: 0 = só esta semana, 2/4/8 = mais N semanas,
-- -1 = até tirar. Tirar uma faixa repetida só pula aquela semana.
create or replace function public.marcar_faixas(p_cidade text, p_itens jsonb, p_marcar boolean, p_repetir integer default 0)
returns jsonb language plpgsql security definer set search_path = public as $$
declare cid text := upper(btrim(coalesce(p_cidade, ''))); i jsonb; d date; h int; t text; rid uuid; hoje date := public.hoje_brasilia(); n int := 0;
begin
  perform public.exigir_bloq('moderador', 'monitorador');
  if jsonb_typeof(coalesce(p_itens, 'null')) <> 'array' or jsonb_array_length(p_itens) = 0 then raise exception 'Escolha pelo menos um horário.'; end if;
  if jsonb_array_length(p_itens) > 120 then raise exception 'Horários demais de uma vez.'; end if;
  if coalesce(p_repetir, 0) not in (0, 2, 4, 8, -1) then raise exception 'Repetição inválida.'; end if;
  for i in select e from jsonb_array_elements(p_itens) e loop
    d := (i->>'dia')::date; h := (i->>'hora')::int; t := i->>'tipo';
    if t is null or t not in ('convocacao', 'atencao') then raise exception 'Tipo de aviso inválido.'; end if;
    if h is null or h < 0 or h > 23 then raise exception 'Horário inválido.'; end if;
    cid := public.preparar_planejamento(cid, d);
    if coalesce(p_marcar, true) then
      insert into public.planejamento_faixas (cidade, dia, hora, tipo, por, por_nome)
      values (cid, d, h, t, auth.uid(), public.nome_de(auth.uid()))
      on conflict (cidade, dia, hora, tipo) do update set pulado = false, avisado_em = null, por = excluded.por, por_nome = excluded.por_nome, em = now();
      if coalesce(p_repetir, 0) <> 0 then
        insert into public.planejamento_repeticoes (cidade, dow, hora, tipo, desde, ate, por, por_nome)
        values (cid, extract(dow from d)::int, h, t, d, case when p_repetir > 0 then d + 7 * p_repetir end, auth.uid(), public.nome_de(auth.uid()))
        returning id into rid;
        update public.planejamento_faixas set repeticao_id = rid where cidade = cid and dia = d and hora = h and tipo = t;
      end if;
    else
      update public.planejamento_faixas set pulado = true where cidade = cid and dia = d and hora = h and tipo = t and repeticao_id is not null;
      delete from public.planejamento_faixas where cidade = cid and dia = d and hora = h and tipo = t and repeticao_id is null;
    end if;
    perform public.sincronizar_faixas(cid, d);
    n := n + 1;
  end loop;
  if coalesce(p_repetir, 0) <> 0 then perform public.estender_repeticoes(); end if;
  return jsonb_build_object('feitos', n);
end $$;

-- para de repetir: as faixas desta repetição de hoje em diante saem
create or replace function public.parar_repeticao(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r public.planejamento_repeticoes; d date;
begin
  perform public.exigir_bloq('moderador', 'monitorador');
  select * into r from public.planejamento_repeticoes where id = p_id;
  if r.id is null then return; end if;
  update public.planejamento_repeticoes set parada_em = now() where id = p_id and parada_em is null;
  for d in select distinct dia from public.planejamento_faixas where repeticao_id = p_id and dia >= public.hoje_brasilia() loop
    delete from public.planejamento_faixas where repeticao_id = p_id and dia = d;
    perform public.sincronizar_faixas(r.cidade, d);
  end loop;
end $$;

-- citar: p_semana = citado na visão da semana; senão, no dia (que vai para a semana dele)
drop function if exists public.citar_no_planejamento(text, date, text, text, jsonb, boolean);
create or replace function public.citar_no_planejamento(p_cidade text, p_dia date, p_quadro text, p_frase text, p_numeros jsonb, p_citar boolean,
  p_semana boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare cid text := upper(btrim(coalesce(p_cidade, ''))); sem date := public.semana_de(p_dia); dia_c date;
begin
  if coalesce(p_semana, false) then
    perform public.exigir_bloq('moderador', 'monitorador');
    if not (cid in (select cm_.nome from public.cidades cm_)) then raise exception 'Escolha uma cidade para planejar a semana.'; end if;
    if p_dia is null or sem + 6 < public.hoje_brasilia() then raise exception 'Só dá para planejar esta semana ou uma que ainda vai acontecer.'; end if;
    dia_c := sem;
  else
    cid := public.preparar_planejamento(cid, p_dia);
    dia_c := p_dia;
  end if;
  if coalesce(p_quadro, '') not in ('jatemos', 'movimento', 'previsao', 'comecaram', 'bons', 'tarefas', 'novos', 'ativos') then raise exception 'Quadro desconhecido.'; end if;
  if not coalesce(p_citar, true) then
    delete from public.planejamento_citados where cidade = cid and dia = dia_c and quadro = p_quadro and da_semana = coalesce(p_semana, false);
    return;
  end if;
  if nullif(btrim(coalesce(p_frase, '')), '') is null then raise exception 'Falta a frase do quadro.'; end if;
  if p_numeros is not null and jsonb_typeof(p_numeros) <> 'array' or length(coalesce(p_numeros::text, '')) > 6000 then raise exception 'Números do quadro inválidos.'; end if;
  insert into public.planejamento_citados (cidade, dia, quadro, frase, numeros, por, por_nome, semana, da_semana)
  values (cid, dia_c, p_quadro, left(btrim(p_frase), 600), coalesce(p_numeros, '[]'), auth.uid(), public.nome_de(auth.uid()), sem, coalesce(p_semana, false))
  on conflict (cidade, dia, quadro, da_semana) do update set frase = excluded.frase, numeros = excluded.numeros, por = excluded.por, por_nome = excluded.por_nome, em = now();
end $$;

-- ---------------------------------------------------------------------------
-- A semana
-- ---------------------------------------------------------------------------
create or replace function public.planejamento_semana_json(p_cidade text, p_ini date, p_valores boolean)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('cidade', p_cidade, 'inicio', p_ini, 'fim', p_ini + 6,
    'observacao', s.observacao, 'obs_por_nome', s.por_nome, 'obs_em', s.em,
    'citados', (select coalesce(jsonb_agg(jsonb_build_object('quadro', c.quadro, 'frase', c.frase, 'numeros', c.numeros,
                  'dia', case when not c.da_semana then c.dia end, 'da_semana', c.da_semana, 'por_nome', c.por_nome, 'em', c.em) order by c.em), '[]')
                  from public.planejamento_citados c where c.cidade = p_cidade and c.semana = p_ini),
    'dias', (select jsonb_agg(jsonb_build_object('dia', d.dia, 'faixas', public.faixas_json(p_cidade, d.dia),
               'planejado', exists (select 1 from public.planejamentos_dia pl where pl.cidade = p_cidade and pl.dia = d.dia),
               'missao_cidade', exists (select 1 from public.planejamentos_dia pl where pl.cidade = p_cidade and pl.dia = d.dia and 'missao' = any (pl.acoes)),
               'combinados', (select count(*) from public.planejamento_combinados k where k.cidade = p_cidade and k.dia = d.dia)) order by d.dia)
               from (select p_ini + i dia from generate_series(0, 6) i) d),
    'repeticoes', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'dow', r.dow, 'hora', r.hora, 'tipo', r.tipo, 'ate', r.ate, 'por_nome', r.por_nome)
                     order by r.dow, r.hora), '[]')
                     from public.planejamento_repeticoes r where r.cidade = p_cidade and r.parada_em is null and r.desde <= p_ini + 6
                      and coalesce(r.ate, p_ini) >= p_ini))
    from (select 1) um left join public.planejamento_semana s on s.cidade = p_cidade and s.semana = p_ini
$$;

create or replace function public.planejamento_da_semana(p_cidade text, p_dia date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid text := upper(btrim(coalesce(p_cidade, ''))); ini date := public.semana_de(p_dia); planeja boolean; ct jsonb;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if not (cid in (select cm_.nome from public.cidades cm_)) then return jsonb_build_object('vazio', true); end if;
  planeja := exists (select 1 from public.membros m where m.user_id = auth.uid() and m.papel_bloqueios in ('moderador', 'monitorador'));
  ct := public.contato_da_cidade(cid);
  return jsonb_build_object('cidade', cid, 'inicio', ini, 'fim', ini + 6, 'hoje', public.hoje_brasilia(),
    'pode_planejar', planeja and ini + 6 >= public.hoje_brasilia(), 'passou', ini + 6 < public.hoje_brasilia(),
    'responsavel', ct->>'nome_completo', 'semana', public.planejamento_semana_json(cid, ini, planeja));
end $$;

create or replace function public.salvar_semana(p_cidade text, p_dia date, p_observacao text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare cid text := upper(btrim(coalesce(p_cidade, ''))); ini date := public.semana_de(p_dia); hoje date := public.hoje_brasilia();
begin
  perform public.exigir_bloq('moderador', 'monitorador');
  if not (cid in (select cm_.nome from public.cidades cm_)) then raise exception 'Escolha uma cidade para planejar a semana.'; end if;
  if p_dia is null or ini + 6 < hoje then raise exception 'Só dá para planejar esta semana ou uma que ainda vai acontecer.'; end if;
  insert into public.planejamento_semana (cidade, semana, observacao, por, por_nome)
  values (cid, ini, left(nullif(btrim(coalesce(p_observacao, '')), ''), 800), auth.uid(), public.nome_de(auth.uid()))
  on conflict (cidade, semana) do update set observacao = excluded.observacao, por = excluded.por, por_nome = excluded.por_nome, em = now();
  -- cada dia com algo marcado vira o planejamento daquele dia
  insert into public.planejamentos_dia (cidade, dia, por, por_nome, migrado)
  select cid, d.dia, auth.uid(), public.nome_de(auth.uid()), true from (select ini + i dia from generate_series(0, 6) i) d
   where d.dia >= hoje and (exists (select 1 from public.planejamento_faixas f where f.cidade = cid and f.dia = d.dia and not f.pulado)
      or exists (select 1 from public.planejamento_combinados k where k.cidade = cid and k.dia = d.dia)
      or exists (select 1 from public.planejamento_citados c where c.cidade = cid and c.semana = ini))
  on conflict (cidade, dia) do nothing;
  return public.planejamento_da_semana(cid, p_dia);
end $$;

-- os 7 detalhes do dia da semana (domingo a sábado) numa chamada
create or replace function public.detalhe_semana_calendario(p_cidade text, p_dia date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare ini date := public.semana_de(p_dia);
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  return jsonb_build_object('cidade', p_cidade, 'inicio', ini, 'fim', ini + 6,
    'dias', (select jsonb_agg(public.detalhe_dia_calendario(p_cidade, ini + i) order by i) from generate_series(0, 6) i));
end $$;

-- resumo de cada semana do mês na grade do Calendário
create or replace function public.semanas_planejamento(p_cidade text, p_de date, p_ate date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid text := upper(btrim(coalesce(p_cidade, '')));
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if not (cid in (select cm_.nome from public.cidades cm_)) or p_ate - p_de > 50 then return '[]'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('semana', w.ini,
      'avisos', (select count(*) from public.planejamento_faixas f where f.cidade = cid and f.dia between w.ini and w.ini + 6 and not f.pulado),
      'trabalhados', (select count(*) from public.planejamento_citados c where c.cidade = cid and c.semana = w.ini),
      'observacao', exists (select 1 from public.planejamento_semana s where s.cidade = cid and s.semana = w.ini and s.observacao is not null),
      'dias_planejados', (select count(*) from public.planejamentos_dia pl where pl.cidade = cid and pl.dia between w.ini and w.ini + 6)) order by w.ini), '[]')
    from (select distinct public.semana_de(d::date) ini from generate_series(p_de, p_ate, interval '1 day') d) w);
end $$;

-- ---------------------------------------------------------------------------
-- Piores horários e horários graves no detalhe do dia; piores na tela Tarefas para hoje
-- ---------------------------------------------------------------------------
do $$
declare def text;
begin
  def := pg_get_functiondef('public.detalhe_dia_calendario(text, date)'::regprocedure);
  if position('horas_graves' in def) = 0 then
    def := replace(def, $x$'horas', dia_h, 'horas_ref', ref_h, 'olho', olho,$x$,
      $x$'horas', dia_h, 'horas_ref', ref_h, 'olho', olho, 'graves', to_jsonb(public.horas_graves(case when futuro then ref_h else dia_h end)),$x$);
    def := replace(def, $x$'pior_hora', (select hora from public.pedidos_resumo_hora where cidade = p_cidade and dia = sp and pedidos >= 5 order by atraso * 1.0 / pedidos desc limit 1),$x$,
      $x$'piores', (select coalesce(jsonb_agg(jsonb_build_object('hora', pz.hora, 'pct', round(pz.atraso * 100.0 / pz.pedidos, 1)) order by pz.atraso * 1.0 / pz.pedidos desc), '[]')
                                 from (select hora, atraso, pedidos from public.pedidos_resumo_hora where cidade = p_cidade and dia = sp and pedidos >= 5
                                        order by atraso * 1.0 / pedidos desc limit 3) pz),
                    'pior_hora', (select hora from public.pedidos_resumo_hora where cidade = p_cidade and dia = sp and pedidos >= 5 order by atraso * 1.0 / pedidos desc limit 1),$x$);
    if position('horas_graves' in def) = 0 or position('''piores''' in def) = 0 then raise exception 'detalhe_dia_calendario mudou: confira a v0.7.0.'; end if;
    execute def;
  end if;

  def := pg_get_functiondef('public.decidir_aviso_calendario(text, date)'::regprocedure);
  if position('horas_graves' in def) = 0 then
    def := replace(def, $x$insert into public.avisos_calendario (dia, cidade, tipo, de, ate, nivel, precisa_resp, precisa_sup, texto_resp, texto_sup)
  values (p_dia, p_cidade, 'decisao', fde, fate, nivel,$x$,
      $x$insert into public.avisos_calendario (dia, cidade, tipo, graves, de, ate, nivel, precisa_resp, precisa_sup, texto_resp, texto_sup)
  values (p_dia, p_cidade, 'decisao', to_jsonb(public.horas_graves(d->'horas_ref')), fde, fate, nivel,$x$);
    if position('horas_graves' in def) = 0 then raise exception 'decidir_aviso_calendario mudou: confira a v0.7.0.'; end if;
    execute def;
  end if;

  def := pg_get_functiondef('public.tarefas_hoje(text)'::regprocedure);
  if position('''piores''' in def) = 0 then
    def := replace(def, $x$order by sum(atraso)::numeric / sum(pedidos) desc, sum(pedidos) desc limit 1),$x$,
                        $x$order by sum(atraso)::numeric / sum(pedidos) desc, sum(pedidos) desc limit 3),$x$);
    def := replace(def, $x$'pior_hora', (select jsonb_build_object('dow', dow, 'hora', hora, 'pedidos', n, 'pct', round(a::numeric * 100 / n, 1)) from hr),$x$,
      $x$'pior_hora', (select jsonb_build_object('dow', dow, 'hora', hora, 'pedidos', n, 'pct', round(a::numeric * 100 / n, 1)) from hr order by a::numeric / n desc, n desc limit 1),
        'piores', (select jsonb_agg(jsonb_build_object('dow', dow, 'hora', hora, 'pedidos', n, 'pct', round(a::numeric * 100 / n, 1)) order by a::numeric / n desc, n desc) from hr),$x$);
    if position('''piores''' in def) = 0 or position('limit 3),' in def) = 0 then raise exception 'tarefas_hoje mudou: confira a v0.7.0.'; end if;
    execute def;
  end if;
end $$;

-- decisões de hoje sem os horários graves são refeitas pela rotina
delete from public.avisos_calendario where tipo = 'decisao' and graves is null and dia >= public.hoje_brasilia();

-- ---------------------------------------------------------------------------
-- Semana da cidade para o suporte: "Atenção hoje" só com horários graves; citações e observação das semanas
-- ---------------------------------------------------------------------------
create or replace function public.semana_cidade(p_cidade text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid text := upper(btrim(coalesce(p_cidade, ''))); hoje date := public.hoje_brasilia(); ct jsonb;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if cid in (select cm_.nome from public.cidades cm_) then ct := coalesce(public.contato_da_cidade(cid), '{}'); end if;
  return jsonb_build_object('cidade', cid, 'hoje', hoje,
    'responsavel', ct->>'nome_completo',
    'dias', case when ct is null then '[]'::jsonb else (select jsonb_agg(jsonb_build_object('dia', d.dia, 'plano', public.planejamento_json(cid, d.dia, false),
                     'aviso_responsavel', exists (select 1 from public.avisos_calendario a where a.dia = d.dia and a.cidade = cid and a.tipo = 'responsavel'))
                   order by d.dia) from (select (hoje + i) dia from generate_series(0, 6) i) d) end,
    -- o trabalho das semanas que os 7 dias tocam (citações e observação)
    'semanas', case when ct is null then '[]'::jsonb else (select jsonb_agg(jsonb_build_object('inicio', w.ini, 'fim', w.ini + 6,
                     'observacao', (select s.observacao from public.planejamento_semana s where s.cidade = cid and s.semana = w.ini),
                     'citados', (select coalesce(jsonb_agg(jsonb_build_object('quadro', c.quadro, 'frase', c.frase, 'dia', case when not c.da_semana then c.dia end,
                                   'por_nome', c.por_nome) order by c.em), '[]') from public.planejamento_citados c where c.cidade = cid and c.semana = w.ini))
                   order by w.ini) from (select distinct public.semana_de(hoje + i) ini from generate_series(0, 6) i) w) end,
    'atencao_hoje', (select coalesce(jsonb_agg(jsonb_build_object('cidade', a.cidade, 'nivel', a.nivel,
                        'faixas', public.faixas_de_horas(array(select jsonb_array_elements_text(a.graves)::int)),
                        'planejado', exists (select 1 from public.planejamentos_dia pl where pl.cidade = a.cidade and pl.dia = hoje)
                                  or exists (select 1 from public.planejamento_faixas f where f.cidade = a.cidade and f.dia = hoje and not f.pulado))
                      order by a.nivel desc nulls last, a.cidade), '[]')
                       from public.avisos_calendario a where a.dia = hoje and a.tipo = 'decisao' and jsonb_array_length(coalesce(a.graves, '[]')) > 0
                        and a.cidade in (select cm_.nome from public.cidades cm_)),
    'niveis_hoje', (select coalesce(jsonb_object_agg(a.cidade, a.nivel), '{}') from public.avisos_calendario a
                     where a.dia = hoje and a.tipo = 'decisao' and a.cidade in (select cm_.nome from public.cidades cm_)));
end $$;

-- ---------------------------------------------------------------------------
-- Rotina de 5 min: os avisos das faixas (convocação 1 hora antes, sem quantidade; atenção até o fim do horário)
-- ---------------------------------------------------------------------------
create or replace function public.verificar_avisos_calendario()
returns jsonb language plpgsql security definer set search_path = public as $$
declare hoje date := public.hoje_brasilia(); h_agora int := extract(hour from now() at time zone 'America/Sao_Paulo')::int;
        c text; n int := 0; feitos int := 0; enviados int := 0; r record; g record;
begin
  if not exists (select 1 from public.membros m where m.user_id = auth.uid() and m.papel_bloqueios is not null) then return jsonb_build_object('pulou', true); end if;
  insert into public.controle_rotinas (nome, valor, em) values ('avisos_calendario', '', now() - interval '1 hour') on conflict (nome) do nothing;
  update public.controle_rotinas set em = now() where nome = 'avisos_calendario' and em < now() - interval '1 minute';
  if not found then return jsonb_build_object('pulou', true); end if;

  perform public.estender_repeticoes();

  -- 1. decide até 2 cidades por chamada (o horário avisado fica gravado; um envio de dados depois não muda)
  if h_agora >= 6 and h_agora < 21 then
    for c in select cm_.nome from public.cidades cm_
              where not exists (select 1 from public.avisos_calendario a where a.dia = hoje and a.cidade = cm_.nome and a.tipo = 'decisao')
              order by cm_.nome limit 2 loop
      begin
        perform public.decidir_aviso_calendario(c, hoje);
      exception when others then
        insert into public.avisos_calendario (dia, cidade, tipo) values (hoje, c, 'decisao') on conflict do nothing;
      end;
      feitos := feitos + 1;
    end loop;
  end if;

  -- 2. aviso ao responsável (1 hora antes, só hoje, até as 21h, sem planejamento) e ao suporte
  if h_agora < 21 then
    create temp table if not exists _cal_env (cidade text, tipo text, texto text) on commit drop;
    truncate _cal_env;
    for r in select a.* from public.avisos_calendario a
              where a.dia = hoje and a.tipo = 'decisao' and (a.precisa_resp or a.precisa_sup) and a.de is not null
                and h_agora >= a.de - 1 and h_agora < a.ate and a.de - 1 < 21
                and a.cidade in (select cm_.nome from public.cidades cm_) loop
      if r.precisa_resp and not exists (select 1 from public.planejamentos_dia p where p.cidade = r.cidade and p.dia = hoje) then
        insert into public.avisos_calendario (dia, cidade, tipo, de, ate) values (hoje, r.cidade, 'responsavel', r.de, r.ate) on conflict do nothing;
        if found then insert into _cal_env values (r.cidade, 'responsavel', r.texto_resp); end if;
      end if;
      -- planejamento só com observação não desliga o aviso ao suporte
      if r.precisa_sup and not exists (select 1 from public.planejamento_faixas f where f.cidade = r.cidade and f.dia = hoje and not f.pulado)
                       and not exists (select 1 from public.planejamento_combinados k where k.cidade = r.cidade and k.dia = hoje) then
        insert into public.avisos_calendario (dia, cidade, tipo, de, ate) values (hoje, r.cidade, 'suporte', r.de, r.ate) on conflict do nothing;
        if found then insert into _cal_env values (r.cidade, 'suporte', r.texto_sup); end if;
      end if;
    end loop;
    insert into public.notificacoes (para, texto, link, chave)
    select q.para, left(string_agg(q.texto, ' · ' order by q.cidade), 500),
           case when count(*) = 1 then '#monitoramento/calendario/' || replace(min(q.cidade), ' ', '%20') || '/' || hoje else '#monitoramento/calendario' end,
           'calendario:' || hoje
      from (select distinct m.user_id para, e.cidade, e.texto from _cal_env e
              join public.membros m on m.user_id is not null and (
                   lower(m.email) = lower(public.responsavel_cidade_email(e.cidade))
                or lower(m.email) in (select lower(s.email) from public.cidades_sub s where s.cidade = e.cidade)
                or (public.responsavel_cidade_email(e.cidade) is null and (m.papel = 'moderador' or m.papel_bloqueios = 'moderador')))
             where e.tipo = 'responsavel') q
     group by q.para;
    get diagnostics n = row_count; enviados := enviados + n;
    insert into public.notificacoes (para, texto, link, categoria, cidade, chave)
    select m.user_id, left(string_agg(e.texto, ' · ' order by e.cidade), 500), '#atendimento', 'cidades',
           case when count(*) = 1 then min(e.cidade) end, 'calendario_sup:' || hoje
      from _cal_env e join public.membros m on m.user_id is not null and (m.papel = 'suporte' or m.papel_bloqueios = 'suporte')
     where e.tipo = 'suporte'
       and not ('cidades' = any (coalesce((select pa.silenciados from public.preferencias_aviso pa where pa.para = m.user_id), '{}')))
     group by m.user_id;
    get diagnostics n = row_count; enviados := enviados + n;
  end if;

  -- 3. faixas de hoje (horas seguidas do mesmo tipo viram um aviso só)
  for g in
    with f as (select pf.cidade, pf.tipo, pf.hora, pf.avisado_em, pf.por, pf.por_nome from public.planejamento_faixas pf where pf.dia = hoje and not pf.pulado and pf.cidade in (select cm_.nome from public.cidades cm_)),
         gg as (select f.*, f.hora - row_number() over (partition by f.cidade, f.tipo order by f.hora) grp from f)
    select gg.cidade, gg.tipo, min(gg.hora) de, max(gg.hora) + 1 ate, bool_and(gg.avisado_em is not null) feito,
           (array_agg(gg.por order by gg.hora))[1] por, (array_agg(gg.por_nome order by gg.hora))[1] por_nome
      from gg group by gg.cidade, gg.tipo, gg.grp
  loop
    continue when g.feito;
    if g.tipo = 'convocacao' and h_agora >= g.de - 1 and h_agora < g.ate then
      update public.planejamento_faixas set avisado_em = now()
       where cidade = g.cidade and dia = hoje and tipo = 'convocacao' and hora >= g.de and hora < g.ate and avisado_em is null;
      insert into public.avisos_rapidos (tipo, titulo, texto, expira_em, criado_por, criado_por_nome, cidade)
      values ('aviso', 'Aviso geral', format('%s: mandar a mensagem de convocação no grupo dos entregadores para hoje, das %s às %s.',
                public.cidade_curta(g.cidade), public.hora_txt(g.de), public.hora_txt(g.ate)),
              now() + interval '2 hours', g.por, g.por_nome, g.cidade);
      enviados := enviados + 1;
    elsif g.tipo = 'atencao' and h_agora >= least(g.de - 1, 9) and h_agora < g.ate then
      update public.planejamento_faixas set avisado_em = now()
       where cidade = g.cidade and dia = hoje and tipo = 'atencao' and hora >= g.de and hora < g.ate and avisado_em is null;
      insert into public.avisos_rapidos (tipo, titulo, texto, expira_em, criado_por, criado_por_nome, cidade)
      values ('aviso', 'Aviso geral', format('Atenção em %s hoje, das %s às %s: a equipe acompanha a cidade de perto. Fiquem de olho nos atrasos e nos cancelamentos.',
                public.cidade_curta(g.cidade), public.hora_txt(g.de), public.hora_txt(g.ate)),
              (hoje + make_interval(hours => g.ate)) at time zone 'America/Sao_Paulo', g.por, g.por_nome, g.cidade);
      enviados := enviados + 1;
    end if;
  end loop;
  delete from public.avisos_calendario where dia < hoje - 70;
  return jsonb_build_object('decididas', feitos, 'enviados', enviados);
end $$;

-- ---------------------------------------------------------------------------
-- Os planejamentos já gravados (de hoje em diante) passam a ter faixas
-- ---------------------------------------------------------------------------
insert into public.planejamento_faixas (cidade, dia, hora, tipo, por, por_nome, avisado_em)
select p.cidade, p.dia, h, 'atencao', p.por, p.por_nome,
       case when exists (select 1 from public.avisos_calendario a where a.dia = p.dia and a.cidade = p.cidade and a.tipo = 'atencao') then now() end
  from public.planejamentos_dia p, generate_series(p.atencao_de, p.atencao_ate - 1) h
 where p.dia >= public.hoje_brasilia() and p.aviso_atencao and p.atencao_de is not null and p.atencao_ate > p.atencao_de
on conflict (cidade, dia, hora, tipo) do nothing;
insert into public.planejamento_faixas (cidade, dia, hora, tipo, por, por_nome, avisado_em)
select p.cidade, p.dia, h, 'convocacao', p.por, p.por_nome,
       case when exists (select 1 from public.avisos_calendario a where a.dia = p.dia and a.cidade = p.cidade and a.tipo = 'convocacao') then now() end
  from public.planejamentos_dia p, generate_series(p.atencao_de, p.atencao_ate - 1) h
 where p.dia >= public.hoje_brasilia() and p.convocacao and p.atencao_de is not null and p.atencao_ate > p.atencao_de
on conflict (cidade, dia, hora, tipo) do nothing;

-- ---------------------------------------------------------------------------
-- Permissões
-- ---------------------------------------------------------------------------
grant execute on function public.salvar_planejamento_dia(text, date, integer, integer, integer, boolean, integer, integer, boolean, boolean, text) to authenticated;
grant execute on function public.citar_no_planejamento(text, date, text, text, jsonb, boolean, boolean) to authenticated;
grant execute on function public.marcar_faixas(text, jsonb, boolean, integer) to authenticated;
grant execute on function public.parar_repeticao(uuid) to authenticated;
grant execute on function public.planejamento_da_semana(text, date) to authenticated;
grant execute on function public.salvar_semana(text, date, text) to authenticated;
grant execute on function public.detalhe_semana_calendario(text, date) to authenticated;
grant execute on function public.semanas_planejamento(text, date, date) to authenticated;
grant execute on function public.semana_cidade(text) to authenticated;
grant execute on function public.verificar_avisos_calendario() to authenticated;
revoke execute on function public.semana_de(date) from public, anon, authenticated;
revoke execute on function public.horas_graves(jsonb) from public, anon, authenticated;
revoke execute on function public.faixas_de_horas(int[]) from public, anon, authenticated;
revoke execute on function public.faixas_json(text, date) from public, anon, authenticated;
revoke execute on function public.sincronizar_faixas(text, date) from public, anon, authenticated;
revoke execute on function public.estender_repeticoes() from public, anon, authenticated;
revoke execute on function public.planejamento_semana_json(text, date, boolean) from public, anon, authenticated;
revoke execute on function public.planejamento_json(text, date, boolean) from public, anon, authenticated;
