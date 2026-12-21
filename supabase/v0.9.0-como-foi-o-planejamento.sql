-- 0.9.0 "Como foi o planejamento" (21/12/2026, prévia aprovada pelo usuário; pode rodar de novo).
-- Para os dias que já passaram e tiveram combinados: se cada entregador combinado rodou e em que horas,
-- pelas entregas por hora (hora do chamado) que o envio do Tableau calcula em pedidos_resumo_entregador_hora.
-- Só função nova. Situação: aguardando (o dia ainda não chegou do Tableau), nao (nenhuma entrega no dia),
-- fora (entregas só fora do horário combinado), ok (entrega em pelo menos metade das horas combinadas), parte (menos).
-- O valor do combinado só vai para monitorador e moderador (como no planejamento do dia).

create or replace function public.como_foi_planejamento(p_cidade text, p_de date, p_ate date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid text := upper(btrim(coalesce(p_cidade, ''))); hoje date := public.hoje_brasilia(); ultimo date; planeja boolean;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if not (cid in (select cm_.nome from public.cidades cm_)) or p_de is null then return jsonb_build_object('dias', '[]'::jsonb); end if;
  ultimo := least(coalesce(p_ate, p_de), hoje - 1, p_de + 40);
  planeja := exists (select 1 from public.membros m where m.user_id = auth.uid() and m.papel_bloqueios in ('moderador', 'monitorador'));
  return jsonb_build_object('cidade', cid, 'de', p_de, 'ate', ultimo, 'dias', coalesce((
    select jsonb_agg(d order by d->>'dia') from (
      select jsonb_build_object('dia', x.dia, 'dados', x.dados, 'combinados', jsonb_agg(x.c order by x.de, x.nome)) d
        from (
          select c.dia, c.de, coalesce(c.nome, '') nome, t.dados,
                 jsonb_build_object('id', c.id, 'id_app', c.id_app, 'nome', coalesce(c.nome, public.nome_do_id(c.id_app)),
                   'de', c.de, 'ate', c.ate,
                   'valor', case when planeja then c.valor end, 'forma', case when planeja then c.forma end,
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
           where c.cidade = cid and c.dia between p_de and ultimo) x
       group by x.dia, x.dados) q), '[]'::jsonb));
end $$;

grant execute on function public.como_foi_planejamento(text, date, date) to authenticated;
