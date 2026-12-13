-- 0.5.0b "Planejamento do dia" (parte 2 do banco da spec docs/specs/calendario.md)
-- Planejamento com atenção e convocação, combinados e citações em tabelas próprias (duas pessoas
-- não apagam o trabalho uma da outra), lembrete do adicional combinado, semana da cidade para o
-- suporte e os avisos automáticos dos itens 11 (responsável) e 12 (suporte).
-- Roda depois da v0.5.0-calendario.sql. Pode rodar de novo.

-- ---------------------------------------------------------------------------
-- Planejamento: campos novos (os antigos continuam para o calendário de hoje)
-- ---------------------------------------------------------------------------
alter table public.planejamentos_dia add column if not exists atencao_de smallint;
alter table public.planejamentos_dia add column if not exists atencao_ate smallint;
alter table public.planejamentos_dia add column if not exists convocacao boolean not null default false;
alter table public.planejamentos_dia add column if not exists convocacao_hora smallint;
alter table public.planejamentos_dia add column if not exists convocacao_qtd integer;
alter table public.planejamentos_dia add column if not exists aviso_atencao boolean not null default false;
alter table public.planejamentos_dia add column if not exists migrado boolean not null default false;

-- os já gravados passam o reforço, a mensagem, o aviso geral e o "convocar" para os campos novos
update public.planejamentos_dia
   set atencao_de = case when reforco_de ~ '^\d{2}:\d{2}$' then split_part(reforco_de, ':', 1)::smallint end,
       atencao_ate = case when reforco_ate ~ '^\d{2}:\d{2}$' then greatest(split_part(reforco_ate, ':', 1)::smallint
                          + case when split_part(reforco_ate, ':', 2) <> '00' then 1 else 0 end, 1)::smallint end,
       convocacao = 'mensagem' = any (acoes),
       convocacao_qtd = convocar,
       aviso_atencao = 'aviso_geral' = any (acoes),
       migrado = true
 where not migrado;

create table if not exists public.planejamento_combinados (
  id uuid primary key default gen_random_uuid(),
  cidade text not null,
  dia date not null,
  id_app text not null,
  nome text,
  turno text not null check (turno in ('dia', 'manha', 'tarde', 'noite', 'outro')),
  de smallint not null check (de between 0 and 23),
  ate smallint not null check (ate between 1 and 24 and ate > de),
  valor numeric(10, 2) check (valor > 0),
  forma text check (forma in ('turno', 'hora', 'entrega', 'garantia')),
  por uuid,
  por_nome text,
  em timestamptz not null default now(),
  lembrete_feito_em timestamptz,
  lembrete_resultado text check (lembrete_resultado in ('feito', 'nao_precisou')),
  unique (cidade, dia, id_app),
  check ((valor is null) = (forma is null))
);
alter table public.planejamento_combinados enable row level security;
create index if not exists planejamento_combinados_por_idx on public.planejamento_combinados (por, dia) where valor is not null;

create table if not exists public.planejamento_citados (
  cidade text not null,
  dia date not null,
  quadro text not null check (quadro in ('movimento', 'previsao', 'comecaram', 'bons', 'tarefas', 'novos', 'ativos')),
  frase text not null,
  numeros jsonb not null default '[]',
  por uuid,
  por_nome text,
  em timestamptz not null default now(),
  primary key (cidade, dia, quadro)
);
alter table public.planejamento_citados enable row level security;

-- decisões e marcas de "já avisado" (por dia, cidade e tipo): gravadas antes de mandar
create table if not exists public.avisos_calendario (
  dia date not null,
  cidade text not null,
  tipo text not null check (tipo in ('decisao', 'responsavel', 'suporte', 'convocacao', 'atencao')),
  de smallint,
  ate smallint,
  nivel smallint,
  precisa_resp boolean not null default false,
  precisa_sup boolean not null default false,
  texto_resp text,
  texto_sup text,
  em timestamptz not null default now(),
  primary key (dia, cidade, tipo)
);
alter table public.avisos_calendario enable row level security;

-- ---------------------------------------------------------------------------
-- Auxiliares
-- ---------------------------------------------------------------------------
create or replace function public.hora_txt(h integer)
returns text language sql immutable as $$ select h::text || 'h' $$;

create or replace function public.preparar_planejamento(p_cidade text, p_dia date)
returns text language plpgsql security definer set search_path = public as $$
declare cid text := upper(btrim(coalesce(p_cidade, '')));
begin
  perform public.exigir_bloq('moderador', 'monitorador');
  if cid = '' or cid = '*' or not (cid in (select cm_.nome from public.cidades cm_)) then
    raise exception 'Escolha uma cidade para planejar o dia.';
  end if;
  if p_dia is null or p_dia < public.hoje_brasilia() then raise exception 'Só dá para planejar hoje ou um dia que ainda vai acontecer.'; end if;
  insert into public.planejamentos_dia (cidade, dia, por, por_nome, migrado)
  values (cid, p_dia, auth.uid(), public.nome_de(auth.uid()), true)
  on conflict (cidade, dia) do nothing;
  return cid;
end $$;

create or replace function public.planejamento_json(p_cidade text, p_dia date, p_valores boolean)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when pl.cidade is null and not exists (select 1 from public.planejamento_combinados c where c.cidade = p_cidade and c.dia = p_dia)
                   and not exists (select 1 from public.planejamento_citados c where c.cidade = p_cidade and c.dia = p_dia)
              then null else jsonb_build_object(
    'cidade', p_cidade, 'dia', p_dia,
    'atencao_de', pl.atencao_de, 'atencao_ate', pl.atencao_ate,
    'convocar', pl.convocar, 'convocacao', coalesce(pl.convocacao, false), 'convocacao_hora', pl.convocacao_hora, 'convocacao_qtd', pl.convocacao_qtd,
    'aviso_atencao', coalesce(pl.aviso_atencao, false), 'missao_cidade', coalesce('missao' = any (pl.acoes), false),
    'observacao', pl.observacao, 'por_nome', pl.por_nome, 'em', pl.em,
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
                  from public.planejamento_citados c where c.cidade = p_cidade and c.dia = p_dia)) end
    from (select 1) um left join public.planejamentos_dia pl on pl.cidade = p_cidade and pl.dia = p_dia
$$;

-- ---------------------------------------------------------------------------
-- Planejar
-- ---------------------------------------------------------------------------
create or replace function public.salvar_planejamento_dia(p_cidade text, p_dia date, p_atencao_de integer, p_atencao_ate integer,
  p_convocar integer, p_convocacao boolean, p_convocacao_hora integer, p_convocacao_qtd integer, p_aviso_atencao boolean,
  p_missao_cidade boolean, p_observacao text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare cid text := public.preparar_planejamento(p_cidade, p_dia);
begin
  if (p_atencao_de is null) <> (p_atencao_ate is null) or p_atencao_de is not null and (p_atencao_de < 0 or p_atencao_ate > 24 or p_atencao_ate <= p_atencao_de) then
    raise exception 'Horário de atenção inválido.';
  end if;
  if coalesce(p_convocacao, false) and p_atencao_de is null then raise exception 'Escolha o horário de atenção para a mensagem de convocação.'; end if;
  if coalesce(p_aviso_atencao, false) and p_atencao_de is null then raise exception 'Escolha o horário de atenção para o aviso.'; end if;
  if p_convocacao_hora is not null and (p_convocacao_hora < 0 or p_convocacao_hora > 23) then raise exception 'Hora da convocação inválida.'; end if;
  if p_convocar is not null and (p_convocar < 0 or p_convocar > 500) or p_convocacao_qtd is not null and (p_convocacao_qtd < 0 or p_convocacao_qtd > 500) then
    raise exception 'Quantidade de entregadores inválida.';
  end if;
  update public.planejamentos_dia
     set atencao_de = p_atencao_de, atencao_ate = p_atencao_ate, convocar = p_convocar,
         convocacao = coalesce(p_convocacao, false),
         convocacao_hora = case when coalesce(p_convocacao, false) then coalesce(p_convocacao_hora, greatest(p_atencao_de - 2, 0)) end,
         convocacao_qtd = case when coalesce(p_convocacao, false) then coalesce(p_convocacao_qtd, p_convocar) end,
         aviso_atencao = coalesce(p_aviso_atencao, false),
         reforco_de = case when p_atencao_de is not null then lpad(p_atencao_de::text, 2, '0') || ':00' end,
         reforco_ate = case when p_atencao_ate is not null then lpad(least(p_atencao_ate, 23)::text, 2, '0') || case when p_atencao_ate = 24 then ':59' else ':00' end end,
         acoes = array(select a from unnest(acoes) a where a <> 'missao' and a <> 'mensagem' and a <> 'aviso_geral')
                 || case when coalesce(p_missao_cidade, false) then array['missao'] else '{}' end
                 || case when coalesce(p_convocacao, false) then array['mensagem'] else '{}' end
                 || case when coalesce(p_aviso_atencao, false) then array['aviso_geral'] else '{}' end,
         observacao = left(nullif(btrim(coalesce(p_observacao, '')), ''), 600),
         por = auth.uid(), por_nome = public.nome_de(auth.uid()), em = now(), migrado = true
   where cidade = cid and dia = p_dia;
  return public.planejamento_json(cid, p_dia, true);
end $$;

create or replace function public.combinar_entregador(p_cidade text, p_dia date, p_id_app text, p_turno text, p_de integer, p_ate integer,
  p_valor numeric default null, p_forma text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare cid text := public.preparar_planejamento(p_cidade, p_dia); idn text := lower(btrim(coalesce(p_id_app, ''))); c public.planejamento_combinados;
begin
  if idn = '' then raise exception 'Preencha o ID do entregador.'; end if;
  if coalesce(p_turno, '') not in ('dia', 'manha', 'tarde', 'noite', 'outro') then raise exception 'Escolha o turno do combinado.'; end if;
  if p_de is null or p_ate is null or p_de < 0 or p_ate > 24 or p_ate <= p_de then raise exception 'Horário do combinado inválido.'; end if;
  if p_valor is not null and (p_valor <= 0 or p_valor > 10000) then raise exception 'O valor precisa ser maior que zero.'; end if;
  if (p_valor is null) <> (p_forma is null) then raise exception 'Diga o valor e a forma do combinado.'; end if;
  if p_forma is not null and p_forma not in ('turno', 'hora', 'entrega', 'garantia') then raise exception 'Forma do valor inválida.'; end if;
  insert into public.planejamento_combinados as x (cidade, dia, id_app, nome, turno, de, ate, valor, forma, por, por_nome)
  values (cid, p_dia, idn, coalesce(public.nome_do_id(idn),
            (select max(e.nome) from public.pedidos_resumo_entregador e where e.cidade = cid and e.chave = idn)),
          p_turno, p_de, p_ate, round(p_valor, 2), p_forma, auth.uid(), public.nome_de(auth.uid()))
  on conflict (cidade, dia, id_app) do update set turno = excluded.turno, de = excluded.de, ate = excluded.ate,
     valor = excluded.valor, forma = excluded.forma, por = excluded.por, por_nome = excluded.por_nome, em = now(),
     lembrete_feito_em = null, lembrete_resultado = null
  returning * into c;
  return jsonb_build_object('id', c.id, 'nome', c.nome);
end $$;

create or replace function public.tirar_combinado(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare c public.planejamento_combinados;
begin
  perform public.exigir_bloq('moderador', 'monitorador');
  select * into c from public.planejamento_combinados where id = p_id;
  if c.id is null then return; end if;
  if c.dia < public.hoje_brasilia() then raise exception 'O planejamento de um dia que já passou fica só para ler.'; end if;
  delete from public.planejamento_combinados where id = p_id;
end $$;

create or replace function public.citar_no_planejamento(p_cidade text, p_dia date, p_quadro text, p_frase text, p_numeros jsonb, p_citar boolean)
returns void language plpgsql security definer set search_path = public as $$
declare cid text := public.preparar_planejamento(p_cidade, p_dia);
begin
  if coalesce(p_quadro, '') not in ('movimento', 'previsao', 'comecaram', 'bons', 'tarefas', 'novos', 'ativos') then raise exception 'Quadro desconhecido.'; end if;
  if not coalesce(p_citar, true) then
    delete from public.planejamento_citados where cidade = cid and dia = p_dia and quadro = p_quadro;
    return;
  end if;
  if nullif(btrim(coalesce(p_frase, '')), '') is null then raise exception 'Falta a frase do quadro.'; end if;
  if p_numeros is not null and jsonb_typeof(p_numeros) <> 'array' or length(coalesce(p_numeros::text, '')) > 6000 then raise exception 'Números do quadro inválidos.'; end if;
  insert into public.planejamento_citados (cidade, dia, quadro, frase, numeros, por, por_nome)
  values (cid, p_dia, p_quadro, left(btrim(p_frase), 600), coalesce(p_numeros, '[]'), auth.uid(), public.nome_de(auth.uid()))
  on conflict (cidade, dia, quadro) do update set frase = excluded.frase, numeros = excluded.numeros, por = excluded.por, por_nome = excluded.por_nome, em = now();
end $$;

-- leitura: quem planeja vê os valores; o suporte, não
create or replace function public.planejamento_do_dia(p_cidade text, p_dia date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid text := upper(btrim(coalesce(p_cidade, ''))); planeja boolean; ct jsonb;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if not (cid in (select cm_.nome from public.cidades cm_)) then return jsonb_build_object('vazio', true); end if;
  planeja := exists (select 1 from public.membros m where m.user_id = auth.uid() and m.papel_bloqueios in ('moderador', 'monitorador'));
  ct := public.contato_da_cidade(cid);
  return jsonb_build_object('cidade', cid, 'dia', p_dia, 'pode_planejar', planeja and p_dia >= public.hoje_brasilia(),
    'passou', p_dia < public.hoje_brasilia(),
    'responsavel', ct->>'nome_completo', 'sou_responsavel', coalesce((ct->>'sou_eu')::boolean, false),
    'plano', public.planejamento_json(cid, p_dia, planeja),
    'combinados_info', case when planeja then (
      select coalesce(jsonb_object_agg(c.id_app, jsonb_build_object(
               'entregas', (select sum(e.pedidos) from public.pedidos_resumo_entregador e where e.cidade = cid and e.chave = c.id_app and e.dia >= public.hoje_brasilia() - 30),
               'sla', (select round(100 - sum(e.atraso) * 100.0 / nullif(sum(e.pedidos), 0), 1) from public.pedidos_resumo_entregador e
                        where e.cidade = cid and e.chave = c.id_app and e.dia >= public.hoje_brasilia() - 30),
               'ultima', (select max(e.dia) from public.pedidos_resumo_entregador e where e.cidade = cid and e.chave = c.id_app),
               'restricao', (select jsonb_build_object('fim', b.fim, 'preventiva', b.preventiva) from public.bloqueios b
                              where lower(b.id_app) = c.id_app and public.situacao_bloqueio(b) = 'bloqueado' order by b.fim desc nulls first limit 1))), '{}')
        from public.planejamento_combinados c where c.cidade = cid and c.dia = p_dia) end,
    'aviso_responsavel', exists (select 1 from public.avisos_calendario a where a.dia = p_dia and a.cidade = cid and a.tipo = 'responsavel'));
end $$;

-- a semana da cidade (hoje e os 6 seguintes) para o quadro do suporte, sem valores;
-- e as cidades com atenção hoje (as decisões dos avisos do dia)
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
    'atencao_hoje', (select coalesce(jsonb_agg(jsonb_build_object('cidade', a.cidade, 'de', a.de, 'ate', a.ate, 'nivel', a.nivel,
                        'planejado', exists (select 1 from public.planejamentos_dia pl where pl.cidade = a.cidade and pl.dia = hoje))
                      order by a.nivel desc nulls last, a.cidade), '[]')
                       from public.avisos_calendario a where a.dia = hoje and a.tipo = 'decisao' and (a.precisa_resp or a.nivel >= 1)
                        and a.cidade in (select cm_.nome from public.cidades cm_)),
    'niveis_hoje', (select coalesce(jsonb_object_agg(a.cidade, a.nivel), '{}') from public.avisos_calendario a
                     where a.dia = hoje and a.tipo = 'decisao' and a.cidade in (select cm_.nome from public.cidades cm_)));
end $$;

-- ---------------------------------------------------------------------------
-- Lembrete do adicional combinado (Minha fila de quem combinou, no dia seguinte)
-- ---------------------------------------------------------------------------
create or replace function public.lembretes_combinados()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'id_app', c.id_app, 'nome', coalesce(c.nome, public.nome_do_id(c.id_app)),
           'cidade', c.cidade, 'dia', c.dia, 'valor', c.valor, 'forma', c.forma) order by c.dia, c.em), '[]')
    from public.planejamento_combinados c
   where c.por = auth.uid() and c.valor is not null and c.lembrete_feito_em is null and c.dia < public.hoje_brasilia()
     and c.dia >= public.hoje_brasilia() - 30
     and exists (select 1 from public.membros m where m.user_id = auth.uid())
$$;

create or replace function public.concluir_lembrete_combinado(p_id uuid, p_resultado text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if coalesce(p_resultado, '') not in ('feito', 'nao_precisou') then raise exception 'Diga se o adicional foi registrado ou não foi preciso.'; end if;
  update public.planejamento_combinados set lembrete_feito_em = now(), lembrete_resultado = p_resultado
   where id = p_id and por = auth.uid() and lembrete_feito_em is null;
  if not found then raise exception 'Esse lembrete não é seu ou já foi fechado.'; end if;
end $$;

-- ---------------------------------------------------------------------------
-- Avisos automáticos (itens 11 e 12) e os avisos gerais do planejamento
-- ---------------------------------------------------------------------------
-- decide uma cidade no dia: nível, horário com mais problema e o "Fique de olho"
create or replace function public.decidir_aviso_calendario(p_cidade text, p_dia date)
returns void language plpgsql security definer set search_path = public as $$
declare cal jsonb; d jsonb; x jsonb; nivel int; media numeric; fde int; fate int; tx_r text[] := '{}'; tx_s text[] := '{}';
        resp boolean := false; sup boolean := false; o jsonb; nome text := public.cidade_curta(p_cidade); cabe boolean;
begin
  cal := public.monitor_calendario(p_cidade, date_trunc('month', p_dia)::date);
  select e into x from jsonb_array_elements(coalesce(cal->'dias', '[]')) e where (e->>'dia')::date = p_dia;
  nivel := coalesce((x->>'nivel')::int, 0);
  d := public.detalhe_dia_calendario(p_cidade, p_dia);
  if coalesce((d->>'vazio')::boolean, false) or coalesce((d->>'semanas')::int, 0) = 0 then
    insert into public.avisos_calendario (dia, cidade, tipo, nivel) values (p_dia, p_cidade, 'decisao', nivel) on conflict do nothing;
    return;
  end if;
  -- horário com mais problema: horas seguidas (5+ pedidos) com atraso 5 pontos acima da média do dia e 30% acima
  select sum((e->>'atraso_pct')::numeric * (e->>'pedidos')::numeric) / nullif(sum((e->>'pedidos')::numeric), 0) into media
    from jsonb_array_elements(d->'horas_ref') e;
  select min(hora), max(hora) + 1 into fde, fate from (
    select hora, grp, min(hora) over (partition by grp) ini from (
      select (e->>'hora')::int hora, (e->>'hora')::int - row_number() over (order by (e->>'hora')::int) grp
        from jsonb_array_elements(d->'horas_ref') e
       where (e->>'pedidos')::numeric >= 5 and (e->>'atraso_pct')::numeric >= coalesce(media, 0) + 5
         and (e->>'atraso_pct')::numeric >= coalesce(media, 0) * 1.3) y) z
   where grp = (select min(grp) from (select (e->>'hora')::int - row_number() over (order by (e->>'hora')::int) grp
                                         from jsonb_array_elements(d->'horas_ref') e
                                        where (e->>'pedidos')::numeric >= 5 and (e->>'atraso_pct')::numeric >= coalesce(media, 0) + 5
                                          and (e->>'atraso_pct')::numeric >= coalesce(media, 0) * 1.3) w);
  if fde is not null then
    resp := true;
    tx_r := tx_r || format('os atrasos costumam passar de %s%% nesse horário', (select round(min((e->>'atraso_pct')::numeric))
              from jsonb_array_elements(d->'horas_ref') e where (e->>'hora')::int >= fde and (e->>'hora')::int < fate));
  end if;
  for o in select e from jsonb_array_elements(coalesce(d->'olho', '[]')) e loop
    resp := true;
    if o->>'tipo' = 'rotas' then
      if fde is null then fde := (o->>'de')::int; fate := (o->>'ate')::int; end if;
      tx_r := tx_r || format('%s%% dos pedidos saem em rotas de 3 ou mais', o->>'valor');
      if (o->>'suporte')::boolean then sup := true; tx_s := tx_s || format('%s%% dos pedidos saem em rotas de 3 ou mais', o->>'valor'); end if;
    else
      tx_r := tx_r || format('tempo até associar de %s min (normal %s min)', replace(o->>'valor', '.', ','), replace(coalesce(o->>'normal', '-'), '.', ','));
      if (o->>'suporte')::boolean then sup := true; tx_s := tx_s || format('tempo até associar de %s min', replace(o->>'valor', '.', ',')); end if;
    end if;
  end loop;
  if nivel >= 1 then resp := true; tx_r := array['dia de ' || case nivel when 1 then 'atenção' when 2 then 'nível alto' when 3 then 'nível crítico' else 'nível extremo' end || ' no calendário'] || tx_r; end if;
  if nivel >= 2 then sup := true; tx_s := array['dia de ' || case nivel when 2 then 'nível alto' when 3 then 'nível crítico' else 'nível extremo' end || ' no calendário'] || tx_s; end if;
  if (resp or sup) and fde is null then
    -- sem horário marcado: o horário com mais atrasos
    select (e->>'hora')::int, (e->>'hora')::int + 1 into fde, fate from jsonb_array_elements(d->'horas_ref') e
     where (e->>'pedidos')::numeric >= 5 order by (e->>'atraso_pct')::numeric * (e->>'pedidos')::numeric desc nulls last limit 1;
  end if;
  cabe := fde is not null and fde - 1 < 21;
  insert into public.avisos_calendario (dia, cidade, tipo, de, ate, nivel, precisa_resp, precisa_sup, texto_resp, texto_sup)
  values (p_dia, p_cidade, 'decisao', fde, fate, nivel, resp and cabe, sup and cabe,
          case when fde is not null then format('%s, hoje das %s às %s: horário com mais problema. %s.', nome, public.hora_txt(fde), public.hora_txt(fate),
                                                upper(left(array_to_string(tx_r, '; '), 1)) || substr(array_to_string(tx_r, '; '), 2)) end,
          case when fde is not null and sup then format('%s, hoje das %s às %s: fique de olho. %s.', nome, public.hora_txt(fde), public.hora_txt(fate),
                                                upper(left(array_to_string(tx_s, '; '), 1)) || substr(array_to_string(tx_s, '; '), 2)) end)
  on conflict do nothing;
end $$;

-- chamada pela rotina de 5 min do front (qualquer pessoa da equipe); no máximo uma vez por minuto para todos
create or replace function public.verificar_avisos_calendario()
returns jsonb language plpgsql security definer set search_path = public as $$
declare hoje date := public.hoje_brasilia(); hora int := extract(hour from now() at time zone 'America/Sao_Paulo')::int;
        c text; n int := 0; feitos int := 0; enviados int := 0; r record; pl record;
begin
  if not exists (select 1 from public.membros m where m.user_id = auth.uid() and m.papel_bloqueios is not null) then return jsonb_build_object('pulou', true); end if;
  insert into public.controle_rotinas (nome, valor, em) values ('avisos_calendario', '', now() - interval '1 hour') on conflict (nome) do nothing;
  update public.controle_rotinas set em = now() where nome = 'avisos_calendario' and em < now() - interval '1 minute';
  if not found then return jsonb_build_object('pulou', true); end if;

  -- 1. decide até 2 cidades por chamada (o horário avisado fica gravado; um envio de dados depois não muda)
  if hora >= 6 and hora < 21 then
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
  if hora < 21 then
    create temp table if not exists _cal_env (cidade text, tipo text, texto text) on commit drop;
    truncate _cal_env;
    for r in select a.* from public.avisos_calendario a
              where a.dia = hoje and a.tipo = 'decisao' and (a.precisa_resp or a.precisa_sup) and a.de is not null
                and hora >= a.de - 1 and hora < a.ate and a.de - 1 < 21
                and a.cidade in (select cm_.nome from public.cidades cm_) loop
      if r.precisa_resp and not exists (select 1 from public.planejamentos_dia p where p.cidade = r.cidade and p.dia = hoje) then
        insert into public.avisos_calendario (dia, cidade, tipo, de, ate) values (hoje, r.cidade, 'responsavel', r.de, r.ate) on conflict do nothing;
        if found then insert into _cal_env values (r.cidade, 'responsavel', r.texto_resp); end if;
      end if;
      -- planejamento só com observação não desliga o aviso ao suporte
      if r.precisa_sup and not exists (select 1 from public.planejamentos_dia p where p.cidade = r.cidade and p.dia = hoje
                                          and (p.atencao_de is not null or p.convocacao or p.aviso_atencao))
                       and not exists (select 1 from public.planejamento_combinados k where k.cidade = r.cidade and k.dia = hoje) then
        insert into public.avisos_calendario (dia, cidade, tipo, de, ate) values (hoje, r.cidade, 'suporte', r.de, r.ate) on conflict do nothing;
        if found then insert into _cal_env values (r.cidade, 'suporte', r.texto_sup); end if;
      end if;
    end loop;
    -- um aviso por pessoa por rodada, juntando as cidades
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

  -- 3. avisos gerais do planejamento de hoje: convocação na hora marcada (2 horas) e atenção (até o fim do horário)
  for pl in select p.* from public.planejamentos_dia p
             where p.dia = hoje and p.atencao_de is not null and p.cidade in (select cm_.nome from public.cidades cm_)
               and ((p.convocacao and hora >= coalesce(p.convocacao_hora, p.atencao_de - 2) and hora < p.atencao_ate)
                 or (p.aviso_atencao and hora >= least(p.atencao_de - 1, 9) and hora < p.atencao_ate)) loop
    if pl.convocacao and hora >= coalesce(pl.convocacao_hora, pl.atencao_de - 2) then
      insert into public.avisos_calendario (dia, cidade, tipo, de, ate) values (hoje, pl.cidade, 'convocacao', pl.atencao_de, pl.atencao_ate) on conflict do nothing;
      if found then
        insert into public.avisos_rapidos (tipo, titulo, texto, expira_em, criado_por, criado_por_nome, cidade)
        values ('aviso', 'Aviso geral', format('%s: mandar a mensagem de convocação aos entregadores para hoje, das %s às %s%s.',
                  public.cidade_curta(pl.cidade), public.hora_txt(pl.atencao_de), public.hora_txt(pl.atencao_ate),
                  case when pl.convocacao_qtd > 0 then format(' (convocar %s; %s já combinados)', pl.convocacao_qtd,
                    (select count(*) from public.planejamento_combinados k where k.cidade = pl.cidade and k.dia = hoje)) else '' end),
                now() + interval '2 hours', pl.por, pl.por_nome, pl.cidade);
        enviados := enviados + 1;
      end if;
    end if;
    if pl.aviso_atencao then
      insert into public.avisos_calendario (dia, cidade, tipo, de, ate) values (hoje, pl.cidade, 'atencao', pl.atencao_de, pl.atencao_ate) on conflict do nothing;
      if found then
        insert into public.avisos_rapidos (tipo, titulo, texto, expira_em, criado_por, criado_por_nome, cidade)
        values ('aviso', 'Aviso geral', format('Atenção em %s hoje, das %s às %s: horário com mais atrasos. Fiquem de olho nos atrasos e nos cancelamentos.',
                  public.cidade_curta(pl.cidade), public.hora_txt(pl.atencao_de), public.hora_txt(pl.atencao_ate)),
                (hoje + make_interval(hours => pl.atencao_ate)) at time zone 'America/Sao_Paulo', pl.por, pl.por_nome, pl.cidade);
        enviados := enviados + 1;
      end if;
    end if;
  end loop;
  -- guarda curta das marcas
  delete from public.avisos_calendario where dia < hoje - 70;
  return jsonb_build_object('decididas', feitos, 'enviados', enviados);
end $$;

-- ---------------------------------------------------------------------------
-- Permissões
-- ---------------------------------------------------------------------------
grant execute on function public.salvar_planejamento_dia(text, date, integer, integer, integer, boolean, integer, integer, boolean, boolean, text) to authenticated;
grant execute on function public.combinar_entregador(text, date, text, text, integer, integer, numeric, text) to authenticated;
grant execute on function public.tirar_combinado(uuid) to authenticated;
grant execute on function public.citar_no_planejamento(text, date, text, text, jsonb, boolean) to authenticated;
grant execute on function public.planejamento_do_dia(text, date) to authenticated;
grant execute on function public.semana_cidade(text) to authenticated;
grant execute on function public.lembretes_combinados() to authenticated;
grant execute on function public.concluir_lembrete_combinado(uuid, text) to authenticated;
grant execute on function public.verificar_avisos_calendario() to authenticated;
revoke execute on function public.preparar_planejamento(text, date) from public, anon, authenticated;
revoke execute on function public.planejamento_json(text, date, boolean) from public, anon, authenticated;
revoke execute on function public.decidir_aviso_calendario(text, date) from public, anon, authenticated;
revoke execute on function public.hora_txt(integer) from public, anon, authenticated;
