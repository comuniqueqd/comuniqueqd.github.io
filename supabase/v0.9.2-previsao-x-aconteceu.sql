-- 0.9.2 "Previsão × o que aconteceu" (21/12/2026, prévia aprovada pelo usuário; pode rodar de novo).
-- Num dia que já passou, o Calendário compara a previsão (recalculada pela regra de sempre: o mesmo dia da semana
-- nas 4 semanas antes, que o detalhe_dia_calendario já devolve) com o que aconteceu. Esta função devolve o que
-- aconteceu no dia inteiro; as horas e os turnos vêm do detalhe do dia. Só função nova.

create or replace function public.realizado_dia(p_cidade text, p_dia date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid text := upper(btrim(coalesce(p_cidade, ''))); r jsonb;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if p_dia is null or p_dia >= public.hoje_brasilia() or not (cid in (select cm_.nome from public.cidades cm_)) then return null; end if;
  select jsonb_build_object('cidade', cid, 'dia', p_dia,
           'pedidos', sum(r2.pedidos),
           'atraso_pct', round(sum(r2.atraso) * 100.0 / nullif(sum(r2.pedidos), 0), 1),
           'assoc', round(sum(r2.soma_associar) / nullif(sum(r2.n_associar), 0), 1),
           'entregadores', (select count(distinct e.chave) from public.pedidos_resumo_entregador e where e.cidade = cid and e.dia = p_dia))
    into r from public.pedidos_resumo r2 where r2.cidade = cid and r2.dia = p_dia having sum(r2.pedidos) > 0;
  return r;
end $$;

grant execute on function public.realizado_dia(text, date) to authenticated;

-- Avisos do planejamento (Como foi o planejamento): o gráfico mostra todas as horas do dia que tiveram pedidos
-- (no dia ou no mesmo dia da semana passada), não só as do aviso; 'aviso' marca as horas do aviso (e, na
-- convocação, a hora antes, quando o aviso sai). O veredito continua só com as horas do aviso. Corpo inteiro.
create or replace function public.como_foi_avisos(p_cidade text, p_dia date)
returns jsonb language sql stable security definer set search_path = public as $$
  with f as (select f.tipo, f.hora, f.hora - row_number() over (partition by f.tipo order by f.hora) grp
               from public.planejamento_faixas f where f.cidade = p_cidade and f.dia = p_dia and not f.pulado),
       g as (select tipo, min(hora)::int de, max(hora)::int + 1 ate from f group by tipo, grp),
       lim as (select min(hora)::int h0, max(hora)::int h1 from public.pedidos_resumo_hora
                where cidade = p_cidade and dia in (p_dia, p_dia - 7) and pedidos > 0)
  select coalesce(jsonb_agg(jsonb_build_object('tipo', g.tipo, 'de', g.de, 'ate', g.ate, 'horas', (
           select jsonb_agg(jsonb_build_object('hora', hs.h,
                    'aviso', hs.h >= case when g.tipo = 'convocacao' then greatest(0, g.de - 1) else g.de end and hs.h < g.ate,
                    'ent', (select r.entregadores from public.pedidos_resumo_hora r where r.cidade = p_cidade and r.dia = p_dia and r.hora = hs.h),
                    'ent_antes', (select r.entregadores from public.pedidos_resumo_hora r where r.cidade = p_cidade and r.dia = p_dia - 7 and r.hora = hs.h),
                    'assoc', (select round(r.soma_associar / nullif(r.n_associar, 0), 2) from public.pedidos_resumo_hora r where r.cidade = p_cidade and r.dia = p_dia and r.hora = hs.h),
                    'assoc_antes', (select round(r.soma_associar / nullif(r.n_associar, 0), 2) from public.pedidos_resumo_hora r where r.cidade = p_cidade and r.dia = p_dia - 7 and r.hora = hs.h),
                    'n', (select r.n_associar from public.pedidos_resumo_hora r where r.cidade = p_cidade and r.dia = p_dia and r.hora = hs.h),
                    'n_antes', (select r.n_associar from public.pedidos_resumo_hora r where r.cidade = p_cidade and r.dia = p_dia - 7 and r.hora = hs.h)) order by hs.h)
             from generate_series(least(coalesce(lim.h0, 99), case when g.tipo = 'convocacao' then greatest(0, g.de - 1) else g.de end),
                                  greatest(coalesce(lim.h1, -1), g.ate - 1)) hs(h)))
         order by g.de, g.tipo), '[]'::jsonb)
    from g cross join lim;
$$;
revoke execute on function public.como_foi_avisos(text, date) from public, anon, authenticated;
