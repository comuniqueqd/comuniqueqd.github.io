-- 0.10.1 "Entregador dedicado" (21/12/2026, prévia aprovada pelo usuário)
-- Um combinado fixo toda semana: dias, horários (turnos) e valor semanal, até alguém encerrar.
-- Aparece sozinho nos calendários (tela inicial, A semana do suporte, Calendário) sem ninguém planejar,
-- e nos dias que já passaram mostra as horas com entrega, as horas livres e os pedidos cancelados sem
-- entregador no horário dele.
-- Pode rodar de novo.

create table if not exists public.entregadores_dedicados (
  id uuid primary key default gen_random_uuid(),
  id_app text not null,
  cidade text not null,
  dias smallint[] not null,                 -- 0 = domingo … 6 = sábado
  turnos jsonb not null,                    -- [{de, ate}] em horas inteiras (ate até 24)
  valor_semanal numeric(10,2),
  desde date not null,
  observacao text,
  criado_por uuid, criado_por_nome text, criado_em timestamptz not null default now(),
  atualizado_por_nome text, atualizado_em timestamptz,
  encerrado_em timestamptz, encerrado_ate date, encerrado_por_nome text, motivo_encerrar text);
create unique index if not exists entregadores_dedicados_um_ativo on public.entregadores_dedicados (id_app) where encerrado_em is null;
create index if not exists entregadores_dedicados_cidade on public.entregadores_dedicados (cidade);
alter table public.entregadores_dedicados enable row level security;

-- ativo num dia: começou até o dia, não foi encerrado antes dele e trabalha nesse dia da semana
create or replace function public.dedicado_no_dia(d public.entregadores_dedicados, p_dia date)
returns boolean language sql immutable as $$
  select d.desde <= p_dia and (d.encerrado_ate is null or p_dia < d.encerrado_ate)
         and extract(dow from p_dia)::smallint = any(d.dias);
$$;

create or replace function public.dedicado_json(d public.entregadores_dedicados, p_valor boolean)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', d.id, 'id_app', d.id_app, 'nome', coalesce(public.nome_do_id(d.id_app), (select max(e.nome) from public.pedidos_resumo_entregador e where e.cidade = d.cidade and lower(e.chave) = d.id_app)), 'cidade', d.cidade,
    'dias', to_jsonb(d.dias), 'turnos', d.turnos, 'desde', d.desde, 'observacao', d.observacao,
    'valor_semanal', case when p_valor then d.valor_semanal end,
    'por_nome', d.criado_por_nome, 'criado_em', d.criado_em, 'atualizado_por_nome', d.atualizado_por_nome, 'atualizado_em', d.atualizado_em);
$$;

create or replace function public.planeja_bloq()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.membros m where m.user_id = auth.uid() and m.papel_bloqueios in ('moderador', 'monitorador'));
$$;

-- dedicar (ou ajustar quem já é dedicado): monitorador e moderador
create or replace function public.dedicar_entregador(p_id_app text, p_cidade text, p_dias int[], p_turnos jsonb,
  p_valor numeric default null, p_desde date default null, p_observacao text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id text := lower(btrim(coalesce(p_id_app, ''))); cid text := upper(btrim(coalesce(p_cidade, '')));
        ds smallint[]; ts jsonb; t jsonb; ant int := -1; r public.entregadores_dedicados; quem text;
begin
  perform public.exigir_bloq('moderador', 'monitorador');
  if v_id = '' then raise exception 'Informe o ID do entregador.'; end if;
  if not exists (select 1 from public.cidades c where c.nome = cid) then raise exception 'Escolha a cidade do entregador.'; end if;
  select array_agg(distinct x order by x)::smallint[] into ds from unnest(coalesce(p_dias, '{}')) x where x between 0 and 6;
  if ds is null then raise exception 'Escolha pelo menos um dia da semana.'; end if;
  if p_turnos is null or jsonb_typeof(p_turnos) <> 'array' or jsonb_array_length(p_turnos) = 0 then
    raise exception 'Informe pelo menos um horário.'; end if;
  if jsonb_array_length(p_turnos) > 3 then raise exception 'No máximo 3 horários por dia.'; end if;
  select jsonb_agg(x order by (x->>'de')::int) into ts from jsonb_array_elements(p_turnos) x;
  for t in select * from jsonb_array_elements(ts) loop
    if (t->>'de') is null or (t->>'ate') is null or (t->>'de')::int < 0 or (t->>'ate')::int > 24 or (t->>'de')::int >= (t->>'ate')::int then
      raise exception 'Horário inválido: o fim precisa ser depois do começo.'; end if;
    if (t->>'de')::int < ant then raise exception 'Os horários não podem se sobrepor.'; end if;
    ant := (t->>'ate')::int;
  end loop;
  ts := (select jsonb_agg(jsonb_build_object('de', (x->>'de')::int, 'ate', (x->>'ate')::int)) from jsonb_array_elements(ts) x);
  if p_valor is not null and p_valor < 0 then raise exception 'O valor semanal não pode ser negativo.'; end if;
  quem := public.nome_de(auth.uid());
  update public.entregadores_dedicados set cidade = cid, dias = ds, turnos = ts, valor_semanal = p_valor,
         desde = coalesce(p_desde, desde), observacao = nullif(btrim(coalesce(p_observacao, '')), ''),
         atualizado_por_nome = quem, atualizado_em = now()
   where id_app = v_id and encerrado_em is null returning * into r;
  if r.id is null then
    insert into public.entregadores_dedicados (id_app, cidade, dias, turnos, valor_semanal, desde, observacao, criado_por, criado_por_nome)
    values (v_id, cid, ds, ts, p_valor, coalesce(p_desde, public.hoje_brasilia()), nullif(btrim(coalesce(p_observacao, '')), ''), auth.uid(), quem)
    returning * into r;
  end if;
  return public.dedicado_json(r, true);
end $$;

create or replace function public.encerrar_dedicado(p_id_app text, p_motivo text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.exigir_bloq('moderador', 'monitorador');
  update public.entregadores_dedicados set encerrado_em = now(), encerrado_ate = public.hoje_brasilia(),
         encerrado_por_nome = public.nome_de(auth.uid()), motivo_encerrar = nullif(btrim(coalesce(p_motivo, '')), '')
   where id_app = lower(btrim(coalesce(p_id_app, ''))) and encerrado_em is null;
  if not found then raise exception 'Este entregador não está dedicado.'; end if;
end $$;

-- ficha: o dedicado ativo do ID (valor só para monitorador e moderador)
create or replace function public.dedicado_do_entregador(p_id_app text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r public.entregadores_dedicados; pl boolean;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  pl := public.planeja_bloq();
  select * into r from public.entregadores_dedicados where id_app = lower(btrim(coalesce(p_id_app, ''))) and encerrado_em is null;
  return jsonb_build_object('pode', pl, 'dedicado', case when r.id is null then null else public.dedicado_json(r, pl) end);
end $$;

-- calendários: quem é dedicado em cada dia do período (sem valor). '*' = cidades da Regras de equipe.
create or replace function public.dedicados_dias(p_cidade text, p_de date, p_ate date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid text := upper(btrim(coalesce(p_cidade, ''))); ate date := least(coalesce(p_ate, p_de), p_de + 40);
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if p_de is null then return jsonb_build_object('dedicados', '[]'::jsonb, 'dias', '[]'::jsonb); end if;
  return jsonb_build_object(
    'dedicados', coalesce((select jsonb_agg(public.dedicado_json(d, false) order by public.nome_do_id(d.id_app))
       from public.entregadores_dedicados d
      where (d.cidade = cid or (cid = '*' and d.cidade in (select c.nome from public.cidades c)))
        and exists (select 1 from generate_series(p_de, ate, interval '1 day') g where public.dedicado_no_dia(d, g::date))), '[]'::jsonb),
    'dias', coalesce((select jsonb_agg(jsonb_build_object('dia', g::date, 'ids',
         coalesce((select jsonb_agg(d.id_app order by d.id_app) from public.entregadores_dedicados d
                    where (d.cidade = cid or (cid = '*' and d.cidade in (select c.nome from public.cidades c)))
                      and public.dedicado_no_dia(d, g::date)), '[]'::jsonb)) order by g)
       from generate_series(p_de, ate, interval '1 day') g), '[]'::jsonb));
end $$;

-- dias que já passaram: cada dedicado do dia, as entregas por hora dele e os cancelados sem entregador na cidade
-- nas horas dele. situacao como no "Como foi o planejamento": ok = entrega em metade ou mais das horas.
create or replace function public.como_foram_dedicados(p_cidade text, p_de date, p_ate date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid text := upper(btrim(coalesce(p_cidade, ''))); ultimo date; pl boolean;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if not (cid in (select c.nome from public.cidades c)) or p_de is null then return jsonb_build_object('dias', '[]'::jsonb); end if;
  ultimo := least(coalesce(p_ate, p_de), public.hoje_brasilia() - 1, p_de + 40);
  pl := public.planeja_bloq();
  return jsonb_build_object('cidade', cid, 'dias', coalesce((
    select jsonb_agg(jsonb_build_object('dia', g.dia, 'dados', g.dados, 'dedicados', g.lista) order by g.dia)
      from (select x::date dia,
                   exists (select 1 from public.pedidos_resumo_hora r where r.cidade = cid and r.dia = x::date) dados,
                   (select jsonb_agg(public.dedicado_foi(d, x::date, pl) order by public.nome_do_id(d.id_app))
                      from public.entregadores_dedicados d where d.cidade = cid and public.dedicado_no_dia(d, x::date)) lista
              from generate_series(p_de, ultimo, interval '1 day') x) g
     where g.lista is not null), '[]'::jsonb));
end $$;

create or replace function public.dedicado_foi(d public.entregadores_dedicados, p_dia date, p_valor boolean)
returns jsonb language sql stable security definer set search_path = public as $$
  with hs as (select h::int hora from jsonb_array_elements(d.turnos) t, generate_series((t->>'de')::int, (t->>'ate')::int - 1) h),
       ent as (select e.hora, sum(e.pedidos)::int n from public.pedidos_resumo_entregador_hora e
                where e.cidade = d.cidade and e.dia = p_dia and lower(e.chave) = d.id_app and e.pedidos > 0 group by e.hora),
       can as (select c.hora, sum(c.n)::int n from public.pedidos_resumo_cancel c
                where c.cidade = d.cidade and c.dia = p_dia and c.etapa = 'sem_entregador' and c.hora in (select hora from hs) group by c.hora),
       dad as (select exists (select 1 from public.pedidos_resumo_hora r where r.cidade = d.cidade and r.dia = p_dia) ok),
       k as (select (select count(*) from hs) total,
                    (select count(*) from hs join ent using (hora)) cobertas,
                    (select coalesce(sum(n), 0) from ent where hora in (select hora from hs)) dentro,
                    (select coalesce(sum(n), 0) from ent where hora not in (select hora from hs)) fora,
                    (select coalesce(sum(n), 0) from can) cancelados)
  select public.dedicado_json(d, p_valor) || jsonb_build_object(
           'horas', coalesce((select jsonb_object_agg(hora, n) from ent), '{}'::jsonb),
           'cancelados_horas', coalesce((select jsonb_object_agg(hora, n) from can), '{}'::jsonb),
           'total_horas', k.total, 'cobertas', k.cobertas, 'livres', k.total - k.cobertas,
           'dentro', k.dentro, 'fora', k.fora, 'cancelados', k.cancelados,
           'situacao', case when not dad.ok then 'aguardando'
                            when k.dentro + k.fora = 0 then 'nao'
                            when k.dentro = 0 then 'fora'
                            when k.cobertas * 2 >= k.total then 'ok' else 'parte' end)
    from k, dad;
$$;

grant execute on function public.dedicar_entregador(text, text, int[], jsonb, numeric, date, text) to authenticated;
grant execute on function public.encerrar_dedicado(text, text) to authenticated;
grant execute on function public.dedicado_do_entregador(text) to authenticated;
grant execute on function public.dedicados_dias(text, date, date) to authenticated;
grant execute on function public.como_foram_dedicados(text, date, date) to authenticated;
revoke execute on function public.dedicado_no_dia(public.entregadores_dedicados, date) from public, anon;
revoke execute on function public.dedicado_json(public.entregadores_dedicados, boolean) from public, anon, authenticated;
revoke execute on function public.dedicado_foi(public.entregadores_dedicados, date, boolean) from public, anon, authenticated;
revoke execute on function public.planeja_bloq() from public, anon, authenticated;
