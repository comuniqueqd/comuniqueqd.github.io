-- 0.9.0 "Como foi o planejamento" (21/12/2026, prévias aprovadas pelo usuário; pode rodar de novo).
-- Para os dias que já passaram e tiveram planejamento:
--  * combinados: se cada entregador combinado rodou e em que horas, pelas entregas por hora (hora do chamado) que o
--    envio do Tableau calcula em pedidos_resumo_entregador_hora. Situação: aguardando (o dia ainda não chegou do
--    Tableau), nao (nenhuma entrega no dia), fora (entregas só fora do horário combinado), ok (entrega em pelo menos
--    metade das horas combinadas), parte (menos). O valor só vai para monitorador e moderador.
--  * avisos: cada convocação ou atenção (horas seguidas do mesmo tipo em planejamento_faixas), com os entregadores na
--    rua e o tempo até associar de cada hora (pedidos_resumo_hora), no dia e no mesmo dia da semana passada.
-- Só função nova.

create or replace function public.como_foi_planejamento(p_cidade text, p_de date, p_ate date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid text := upper(btrim(coalesce(p_cidade, ''))); hoje date := public.hoje_brasilia(); ultimo date; planeja boolean; alvo numeric;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if not (cid in (select cm_.nome from public.cidades cm_)) or p_de is null then return jsonb_build_object('dias', '[]'::jsonb); end if;
  ultimo := least(coalesce(p_ate, p_de), hoje - 1, p_de + 40);
  planeja := exists (select 1 from public.membros m where m.user_id = auth.uid() and m.papel_bloqueios in ('moderador', 'monitorador'));
  select pm.assoc_alvo into alvo from public.parametros_monitor pm where pm.unico;
  return jsonb_build_object('cidade', cid, 'de', p_de, 'ate', ultimo, 'assoc_alvo', coalesce(alvo, 1.5), 'dias', coalesce((
    select jsonb_agg(jsonb_build_object('dia', d.dia,
             'dados', exists (select 1 from public.pedidos_resumo_hora r where r.cidade = cid and r.dia = d.dia),
             'dados_antes', exists (select 1 from public.pedidos_resumo_hora r where r.cidade = cid and r.dia = d.dia - 7),
             'combinados', public.como_foi_combinados(cid, d.dia, planeja),
             'avisos', public.como_foi_avisos(cid, d.dia)) order by d.dia)
      from (select c.dia from public.planejamento_combinados c where c.cidade = cid and c.dia between p_de and ultimo
            union
            select f.dia from public.planejamento_faixas f where f.cidade = cid and not f.pulado and f.dia between p_de and ultimo) d), '[]'::jsonb));
end $$;

create or replace function public.como_foi_combinados(p_cidade text, p_dia date, p_planeja boolean)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x.c order by x.de, x.nome), '[]'::jsonb) from (
    select c.de, coalesce(c.nome, '') nome,
           jsonb_build_object('id', c.id, 'id_app', c.id_app, 'nome', coalesce(c.nome, public.nome_do_id(c.id_app)),
             'de', c.de, 'ate', c.ate,
             'valor', case when p_planeja then c.valor end, 'forma', case when p_planeja then c.forma end,
             'horas', coalesce(h.horas, '{}'::jsonb),
             'dentro', coalesce(h.dentro, 0), 'fora', coalesce(h.fora, 0),
             'cobertas', coalesce(h.cobertas, 0), 'total_horas', c.ate - c.de,
             'situacao', case when not t.dados then 'aguardando'
                              when coalesce(h.dentro, 0) + coalesce(h.fora, 0) = 0 then 'nao'
                              when coalesce(h.dentro, 0) = 0 then 'fora'
                              when coalesce(h.cobertas, 0) * 2 >= c.ate - c.de then 'ok'
                              else 'parte' end) c
      from public.planejamento_combinados c
      cross join lateral (select exists (select 1 from public.pedidos_resumo_hora r where r.cidade = c.cidade and r.dia = c.dia) dados) t
      left join lateral (
        select jsonb_object_agg(z.hora, z.n) horas,
               sum(z.n) filter (where z.hora >= c.de and z.hora < c.ate) dentro,
               sum(z.n) filter (where z.hora < c.de or z.hora >= c.ate) fora,
               count(*) filter (where z.hora >= c.de and z.hora < c.ate) cobertas
          from (select e.hora, sum(e.pedidos)::int n from public.pedidos_resumo_entregador_hora e
                 where e.cidade = c.cidade and e.dia = c.dia and lower(e.chave) = c.id_app and e.pedidos > 0
                 group by e.hora) z) h on true
     where c.cidade = p_cidade and c.dia = p_dia) x;
$$;

-- avisos do dia: horas seguidas do mesmo tipo viram um aviso; a convocação mostra também a hora antes (quando o aviso sai)
create or replace function public.como_foi_avisos(p_cidade text, p_dia date)
returns jsonb language sql stable security definer set search_path = public as $$
  with f as (select f.tipo, f.hora, f.hora - row_number() over (partition by f.tipo order by f.hora) grp
               from public.planejamento_faixas f where f.cidade = p_cidade and f.dia = p_dia and not f.pulado),
       g as (select tipo, min(hora)::int de, max(hora)::int + 1 ate from f group by tipo, grp)
  select coalesce(jsonb_agg(jsonb_build_object('tipo', g.tipo, 'de', g.de, 'ate', g.ate, 'horas', (
           select jsonb_agg(jsonb_build_object('hora', hs.h,
                    'ent', (select r.entregadores from public.pedidos_resumo_hora r where r.cidade = p_cidade and r.dia = p_dia and r.hora = hs.h),
                    'ent_antes', (select r.entregadores from public.pedidos_resumo_hora r where r.cidade = p_cidade and r.dia = p_dia - 7 and r.hora = hs.h),
                    'assoc', (select round(r.soma_associar / nullif(r.n_associar, 0), 2) from public.pedidos_resumo_hora r where r.cidade = p_cidade and r.dia = p_dia and r.hora = hs.h),
                    'assoc_antes', (select round(r.soma_associar / nullif(r.n_associar, 0), 2) from public.pedidos_resumo_hora r where r.cidade = p_cidade and r.dia = p_dia - 7 and r.hora = hs.h),
                    'n', (select r.n_associar from public.pedidos_resumo_hora r where r.cidade = p_cidade and r.dia = p_dia and r.hora = hs.h),
                    'n_antes', (select r.n_associar from public.pedidos_resumo_hora r where r.cidade = p_cidade and r.dia = p_dia - 7 and r.hora = hs.h)) order by hs.h)
             from generate_series(case when g.tipo = 'convocacao' then greatest(0, g.de - 1) else g.de end, g.ate - 1) hs(h)))
         order by g.de, g.tipo), '[]'::jsonb)
    from g;
$$;

grant execute on function public.como_foi_planejamento(text, date, date) to authenticated;
revoke execute on function public.como_foi_combinados(text, date, boolean) from public, anon, authenticated;
revoke execute on function public.como_foi_avisos(text, date) from public, anon, authenticated;
